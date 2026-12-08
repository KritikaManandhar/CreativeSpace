import { z } from "zod";

export const SERVICE_AVAILABILITY_STATUSES = [
  "Available",
  "Limited Slots",
  "Paused",
] as const;

export const SERVICE_PRICING_MODELS = [
  "Starting at",
  "Fixed price",
] as const;

export const CreateServiceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Service title must be at least 2 characters")
      .max(120, "Service title cannot exceed 120 characters"),
    category: z
      .string()
      .trim()
      .min(1, "Category is required")
      .max(80, "Category cannot exceed 80 characters")
      .default("General"),
    shortDescription: z
      .string()
      .trim()
      .max(300, "Short description cannot exceed 300 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, "Service description must be at least 10 characters")
      .max(4000, "Service description cannot exceed 4000 characters")
      .optional(),
    fullDescription: z
      .string()
      .trim()
      .min(10, "Service description must be at least 10 characters")
      .max(4000, "Service description cannot exceed 4000 characters")
      .optional(),
    coverUrl: z
      .string()
      .trim()
      .max(2048, "Cover URL is too long")
      .optional()
      .nullable(),
    coverAlt: z
      .string()
      .trim()
      .max(240, "Cover alt text cannot exceed 240 characters")
      .optional()
      .nullable(),
    pricingModel: z.enum(SERVICE_PRICING_MODELS).default("Fixed price"),
    priceAmount: z
      .number()
      .min(0, "Price must be non-negative")
      .max(10_000_000, "Price exceeds supported maximum")
      .optional(),
    priceInMinorUnits: z
      .number()
      .int("Minor units must be an integer")
      .min(0, "Price must be non-negative")
      .optional(),
    currency: z
      .string()
      .trim()
      .min(3)
      .max(6)
      .default("USD"),
    durationMinutes: z
      .number()
      .int("Duration must be a whole number of minutes")
      .min(5, "Duration must be at least 5 minutes")
      .max(1440, "Duration cannot exceed 1440 minutes")
      .optional(),
    estimatedDuration: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .optional(),
    bufferMinutes: z
      .number()
      .int()
      .min(0, "Buffer minutes cannot be negative")
      .max(240, "Buffer minutes cannot exceed 240")
      .default(0),
    minNoticeHours: z
      .number()
      .int()
      .min(0, "Minimum notice hours cannot be negative")
      .max(720, "Minimum notice cannot exceed 720 hours")
      .default(24),
    maxAdvanceDays: z
      .number()
      .int()
      .min(1, "Max advance days must be at least 1")
      .max(365, "Max advance days cannot exceed 365")
      .default(60),
    availabilityStatus: z
      .enum(SERVICE_AVAILABILITY_STATUSES)
      .default("Available"),
    availabilityDetail: z
      .string()
      .trim()
      .max(300, "Availability detail cannot exceed 300 characters")
      .optional()
      .nullable(),
    sessionFormat: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .default("Remote / Async"),
    revisionsIncluded: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .default("2 revisions included"),
    deliverables: z
      .array(z.string().trim().min(1).max(200))
      .max(25, "Cannot list more than 25 deliverables")
      .default([]),
    availabilitySlots: z
      .array(z.string().trim().min(1).max(320))
      .max(30, "Cannot list more than 30 availability slots")
      .default([]),
    isPublished: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      Boolean(data.description?.trim()) ||
      Boolean(data.fullDescription?.trim()) ||
      Boolean(data.shortDescription?.trim()),
    {
      message: "A service description is required",
      path: ["description"],
    }
  )
  .refine(
    (data) =>
      typeof data.priceAmount === "number" ||
      typeof data.priceInMinorUnits === "number",
    {
      message: "Price is required",
      path: ["priceAmount"],
    }
  );

export const UpdateServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Service title must be at least 2 characters")
    .max(120, "Service title cannot exceed 120 characters")
    .optional(),
  category: z.string().trim().min(1).max(80).optional(),
  shortDescription: z.string().trim().max(300).optional().nullable(),
  description: z.string().trim().min(10).max(4000).optional(),
  fullDescription: z.string().trim().min(10).max(4000).optional(),
  coverUrl: z.string().trim().max(2048).optional().nullable(),
  coverAlt: z.string().trim().max(240).optional().nullable(),
  pricingModel: z.enum(SERVICE_PRICING_MODELS).optional(),
  priceAmount: z.number().min(0).max(10_000_000).optional(),
  priceInMinorUnits: z.number().int().min(0).optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  durationMinutes: z.number().int().min(5).max(1440).optional(),
  estimatedDuration: z.string().trim().min(1).max(120).optional(),
  bufferMinutes: z.number().int().min(0).max(240).optional(),
  minNoticeHours: z.number().int().min(0).max(720).optional(),
  maxAdvanceDays: z.number().int().min(1).max(365).optional(),
  availabilityStatus: z.enum(SERVICE_AVAILABILITY_STATUSES).optional(),
  availabilityDetail: z.string().trim().max(300).optional().nullable(),
  sessionFormat: z.string().trim().min(1).max(120).optional(),
  revisionsIncluded: z.string().trim().min(1).max(120).optional(),
  deliverables: z.array(z.string().trim().min(1).max(200)).max(25).optional(),
  availabilitySlots: z.array(z.string().trim().min(1).max(320)).max(30).optional(),
  isPublished: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
