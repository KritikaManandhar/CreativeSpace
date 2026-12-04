import { z } from "zod";
import { ProjectStatus, Visibility } from "@prisma/client";

export const ProjectGalleryAssetSchema = z.object({
  id: z.string().min(1).max(200).optional(),
  assetId: z.string().uuid().optional().nullable(),
  mediaType: z.enum(["image", "video", "audio", "document"]),
  mediaUrl: z.string().max(2048).optional().nullable(),
  fileName: z.string().min(1).max(255),
  fileSize: z.coerce.number().int().nonnegative().optional(),
  mimeType: z.string().max(120).optional().nullable(),
  posterUrl: z.string().max(2048).optional().nullable(),
  caption: z.string().max(500).optional().nullable(),
  youtubeId: z.string().max(32).optional().nullable(),
  soundCloudUrl: z.string().max(2048).optional().nullable(),
  isCover: z.boolean().optional(),
  order: z.coerce.number().int().nonnegative().optional(),
});

export const ProjectContributorSchema = z.object({
  id: z.string().max(200).optional(),
  name: z.string().trim().min(1, "Contributor name is required").max(120),
  role: z.string().trim().max(120).optional().default("Collaborator"),
  username: z.string().trim().max(80).optional().nullable(),
  url: z.string().trim().max(2048).optional().nullable(),
  urlLabel: z.string().trim().max(80).optional().nullable(),
  avatarUrl: z.string().trim().max(2048).optional().nullable(),
});

const StructuredProjectFields = {
  isPublished: z.boolean().optional(),
  publicationStatus: z.enum(["Draft", "Published"]).optional(),
  fullDescription: z.string().max(20000).optional().nullable(),
  background: z.string().max(10000).optional().nullable(),
  objectives: z.union([z.string().max(10000), z.array(z.string().max(500))]).optional().nullable(),
  creativeApproach: z.union([z.string().max(10000), z.array(z.string().max(500))]).optional().nullable(),
  coverUrl: z.string().max(2048).optional().nullable(),
  coverAlt: z.string().max(255).optional().nullable(),
  coverAssetId: z.string().uuid().optional().nullable(),
  previewAssetId: z.string().uuid().optional().nullable(),
  youtubeUrl: z.string().max(2048).optional().nullable(),
  soundCloudUrl: z.string().max(2048).optional().nullable(),
  deployedUrl: z.string().max(2048).optional().nullable(),
  externalUrl: z.string().max(2048).optional().nullable(),
  externalUrlLabel: z.string().max(120).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  tools: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  projectType: z.enum(["Personal", "Client", "Academic"]).optional().nullable(),
  style: z.string().max(200).optional().nullable(),
  duration: z.string().max(120).optional().nullable(),
  completionDate: z.string().max(120).optional().nullable(),
  canvasDimensions: z.string().max(120).optional().nullable(),
  colorProfile: z.string().max(120).optional().nullable(),
  versionTag: z.string().max(120).optional().nullable(),
  featured: z.boolean().optional(),
  galleryAssets: z.array(ProjectGalleryAssetSchema).max(100).optional(),
  contributors: z.array(ProjectContributorSchema).max(50).optional(),
  showcaseAssetIds: z.array(z.string().uuid()).max(100).optional(),
};

export const CreateProjectSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters").max(120, "Title is too long"),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional().nullable(),
  category: z.string().min(1, "Category is required"),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.Idea),
  visibility: z.nativeEnum(Visibility).optional(),
  metadata: z.record(z.any()).default({}),
  tags: z.array(z.string()).optional(),
  ...StructuredProjectFields,
});

export const UpdateProjectSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters").max(120, "Title is too long").optional(),
  description: z.string().max(2000, "Description cannot exceed 2000 characters").optional().nullable(),
  category: z.string().min(1, "Category is required").optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  visibility: z.nativeEnum(Visibility).optional(),
  metadata: z.record(z.any()).optional(),
  tags: z.array(z.string()).optional(),
  ...StructuredProjectFields,
});
