import { z } from "zod";

const DateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export const CreateBookingSchema = z.object({
  serviceId: z.string().uuid("Valid serviceId is required"),
  preferredDate: z
    .string()
    .trim()
    .regex(DateOnlyRegex, "preferredDate must be formatted as YYYY-MM-DD"),
  timeSlot: z
    .string()
    .trim()
    .min(2, "Preferred time slot is required")
    .max(120, "Time slot label is too long"),
  requestedStartsAt: z.string().datetime().optional(),
  requestedEndsAt: z.string().datetime().optional(),
  clientTimezone: z.string().trim().min(1).max(80).default("UTC"),
  clientName: z.string().trim().max(120).optional(),
  clientEmail: z.string().trim().email("Invalid email address").optional(),
  clientOrganization: z.string().trim().max(160).optional(),
  projectTitle: z
    .string()
    .trim()
    .min(2, "Project title must be at least 2 characters")
    .max(160, "Project title cannot exceed 160 characters"),
  projectBrief: z
    .string()
    .trim()
    .min(10, "Project brief must be at least 10 characters")
    .max(5000, "Project brief cannot exceed 5000 characters"),
  requestedDeliverables: z
    .array(z.string().trim().min(1).max(200))
    .max(25)
    .default([]),
  customDeliverableNotes: z.string().trim().max(2000).optional(),
  referenceUrl: z
    .string()
    .trim()
    .max(2048)
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Reference URL must be a valid http or https link" }
    )
    .optional(),
  targetDeadline: z.string().trim().max(60).optional(),
  additionalNotes: z.string().trim().max(2000).optional(),
  clientNote: z.string().trim().max(2000).optional(),
});

export const UpdateBookingSchema = z.object({
  projectTitle: z.string().trim().min(2).max(160).optional(),
  projectBrief: z.string().trim().min(10).max(5000).optional(),
  requestedDeliverables: z.array(z.string().trim().min(1).max(200)).max(25).optional(),
  customDeliverableNotes: z.string().trim().max(2000).optional().nullable(),
  referenceUrl: z.string().trim().max(2048).optional().nullable(),
  targetDeadline: z.string().trim().max(60).optional().nullable(),
  additionalNotes: z.string().trim().max(2000).optional().nullable(),
});

export const DeclineBookingSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

export const NegotiationActionSchema = z
  .object({
    action: z.enum(["propose", "accept", "decline", "expire"]),
    proposedDate: z
      .string()
      .trim()
      .regex(DateOnlyRegex, "proposedDate must be YYYY-MM-DD")
      .optional(),
    proposedSlot: z.string().trim().min(2).max(120).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "propose") {
      if (!data.proposedDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["proposedDate"],
          message: "proposedDate is required when proposing an alternative time",
        });
      }
      if (!data.proposedSlot) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["proposedSlot"],
          message: "proposedSlot is required when proposing an alternative time",
        });
      }
    }
  });

export const CreateBookingMessageSchema = z
  .object({
    content: z.string().trim().max(4000, "Message cannot exceed 4000 characters").default(""),
    attachmentUrl: z
      .string()
      .trim()
      .max(2_000_000, "Attachment exceeds maximum allowed size")
      .refine(
        (val) => {
          if (!val) return true;
          if (val.startsWith("data:image/")) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Attachment must be an http/https URL or image data URL" }
      )
      .optional(),
    attachmentType: z.enum(["image", "qr_code", "file"]).optional(),
    attachmentCaption: z.string().trim().max(240).optional(),
  })
  .refine(
    (data) => Boolean(data.content.trim()) || Boolean(data.attachmentUrl?.trim()),
    {
      message: "Message text or attachment is required",
      path: ["content"],
    }
  );
