import { z } from "zod";
import {
  IdeaStatus,
  IdeaCompensationType,
  IdeaCompensationRateType,
  IdeaApplicationStatus,
  IdeaInvitationStatus,
} from "@prisma/client";

export const CreateIdeaRoleInputSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .min(2, "Role title must be at least 2 characters")
    .max(100, "Role title cannot exceed 100 characters"),
  description: z.string().max(2000, "Role description cannot exceed 2000 characters").optional().nullable(),
  responsibilities: z.string().max(2000, "Responsibilities cannot exceed 2000 characters").optional().nullable(),
  skills: z.array(z.string().min(1).max(50)).default([]),
  quantityNeeded: z.coerce.number().int().min(1, "At least 1 creator is required").default(1),
  compensationType: z.nativeEnum(IdeaCompensationType).default(IdeaCompensationType.Negotiable),
  compensationAmount: z.coerce.number().min(0, "Amount must be 0 or greater").optional().nullable(),
  compensationCurrency: z.string().default("NPR"),
  compensationRateType: z.nativeEnum(IdeaCompensationRateType).default(IdeaCompensationRateType.PerPerson),
});

const isValidCoverImage = (val: string): boolean => {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("data:image/")) {
    return !trimmed.toLowerCase().startsWith("data:image/svg+xml");
  }
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("..") &&
    !/\s/.test(trimmed)
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const coverImageSchema = z
  .string()
  .refine(isValidCoverImage, "Invalid cover image URL")
  .optional()
  .nullable()
  .or(z.literal(""));

export const CreateIdeaSchema = z.object({
  title: z
    .string()
    .min(3, "Title must be at least 3 characters")
    .max(150, "Title cannot exceed 150 characters"),
  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(5000, "Description cannot exceed 5000 characters"),
  category: z.string().min(1, "Category is required"),
  objectives: z.string().max(3000, "Objectives cannot exceed 3000 characters").optional().nullable(),
  coverImage: coverImageSchema,
  supportingMedia: z.array(z.string().url()).optional().default([]),
  guidelines: z.string().max(3000, "Participation guidelines cannot exceed 3000 characters").optional().nullable(),
  status: z.nativeEnum(IdeaStatus).default(IdeaStatus.Draft),
  roles: z.array(CreateIdeaRoleInputSchema).default([]),
});

export const UpdateIdeaSchema = z.object({
  title: z
    .string()
    .min(3, "Title must be at least 3 characters")
    .max(150, "Title cannot exceed 150 characters")
    .optional(),
  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(5000, "Description cannot exceed 5000 characters")
    .optional(),
  category: z.string().min(1, "Category is required").optional(),
  objectives: z.string().max(3000, "Objectives cannot exceed 3000 characters").optional().nullable(),
  coverImage: coverImageSchema,
  supportingMedia: z.array(z.string().url()).optional(),
  guidelines: z.string().max(3000, "Participation guidelines cannot exceed 3000 characters").optional().nullable(),
  status: z.nativeEnum(IdeaStatus).optional(),
  roles: z.array(CreateIdeaRoleInputSchema).optional(),
});

export const ChangeIdeaStatusSchema = z.object({
  status: z.nativeEnum(IdeaStatus),
});

export const ApplyIdeaSchema = z.object({
  roleId: z.string().uuid("Invalid role ID"),
  message: z
    .string()
    .min(10, "Pitch/introduction must be at least 10 characters")
    .max(2000, "Pitch/introduction cannot exceed 2000 characters"),
  skillsAndExperience: z
    .string()
    .max(2000, "Skills & experience description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  contribution: z
    .string()
    .max(2000, "Contribution description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  agreedToRoleTerms: z.boolean().default(true),
  proposedAmount: z.coerce.number().min(0, "Proposed amount cannot be negative").optional().nullable(),
  proposedExplanation: z
    .string()
    .max(1000, "Explanation cannot exceed 1000 characters")
    .optional()
    .nullable(),
});

export const RespondApplicationSchema = z.object({
  action: z.enum(["accept", "reject"]),
  rejectionReason: z.string().max(1000).optional().nullable(),
});

export const SubmitCounterOfferSchema = z.object({
  amount: z.coerce.number().min(0, "Amount must be 0 or greater"),
  explanation: z.string().max(1000, "Explanation cannot exceed 1000 characters").optional().nullable(),
});

export const RespondCounterOfferSchema = z.object({
  action: z.enum(["accept", "counter", "decline"]),
  counterAmount: z.coerce.number().min(0, "Counter amount must be 0 or greater").optional().nullable(),
  counterExplanation: z.string().max(1000, "Explanation cannot exceed 1000 characters").optional().nullable(),
});

export const SendApplicationMessageSchema = z.object({
  content: z
    .string()
    .min(1, "Message content cannot be empty")
    .max(4000, "Message content cannot exceed 4000 characters"),
});

export const InviteCreatorSchema = z.object({
  roleId: z.string().uuid("Invalid role ID"),
  inviteeId: z.string().uuid("Invalid creator ID"),
  message: z.string().max(2000, "Invitation message cannot exceed 2000 characters").optional().nullable(),
});

export const RespondInvitationSchema = z.object({
  action: z.enum(["accept", "decline"]),
});

export const SendIdeaMessageSchema = z.object({
  content: z
    .string()
    .min(1, "Message content cannot be empty")
    .max(4000, "Message content cannot exceed 4000 characters"),
});
