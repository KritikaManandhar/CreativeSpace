import { z } from "zod";

export const PostTypeEnum = z.enum([
  "WorkInProgress",
  "WorkShowcase",
  "BehindTheScenes",
  "ProjectUpdate",
  "CollaborationCall",
  "CreativeDiscussion",
]);

export const PostStatusEnum = z.enum(["Draft", "Published", "Archived"]);

export const PostVisibilityEnum = z.enum([
  "Public",
  "FollowersOnly",
  "CollaboratorsOnly",
  "Private",
]);

export const PostMediaItemSchema = z.object({
  fileUrl: z.string().min(1, "fileUrl is required"),
  storagePath: z.string().min(1, "storagePath is required"),
  fileName: z.string().min(1, "fileName is required"),
  mimeType: z.string().min(1, "mimeType is required"),
  fileSize: z.number().int().nonnegative().default(0),
  thumbnailUrl: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  order: z.number().int().nonnegative().default(0),
  versionNumber: z.number().int().positive().optional(),
});

export const PostPollOptionInputSchema = z.union([
  z.string().min(1, "Option text cannot be empty"),
  z.object({
    text: z.string().min(1, "Option text cannot be empty"),
    mediaUrl: z.string().nullable().optional(),
    versionId: z.string().nullable().optional(),
    order: z.number().int().nonnegative().optional(),
  }),
]);

export const PostPollInputSchema = z.object({
  question: z.string().min(1, "Poll question cannot be empty").max(300),
  options: z.array(PostPollOptionInputSchema).min(2, "Poll must have at least 2 options").max(10),
  closedAt: z.string().datetime().nullable().optional(),
});

export const CreatePostSchema = z.object({
  title: z.string().min(1, "Title is required").max(300),
  description: z.string().max(20000).optional().nullable(),
  type: PostTypeEnum.default("WorkInProgress"),
  status: PostStatusEnum.default("Published"),
  visibility: PostVisibilityEnum.default("Public"),
  category: z.string().max(100).optional().nullable(),
  tags: z.array(z.string().trim().max(50)).default([]),
  feedbackRequested: z.boolean().default(false),
  feedbackPrompt: z.string().max(2000).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  ideaId: z.string().uuid().optional().nullable(),
  collaborationSkills: z.array(z.string().trim().max(50)).default([]),
  media: z.array(PostMediaItemSchema).optional().default([]),
  initialVersion: z
    .object({
      label: z.string().max(100).optional().nullable(),
      changeNotes: z.string().max(5000).optional().nullable(),
      isFinal: z.boolean().default(false),
    })
    .optional()
    .nullable(),
  poll: PostPollInputSchema.optional().nullable(),
});

export const UpdatePostSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  description: z.string().max(20000).optional().nullable(),
  type: PostTypeEnum.optional(),
  status: PostStatusEnum.optional(),
  visibility: PostVisibilityEnum.optional(),
  category: z.string().max(100).optional().nullable(),
  tags: z.array(z.string().trim().max(50)).optional(),
  feedbackRequested: z.boolean().optional(),
  feedbackPrompt: z.string().max(2000).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  ideaId: z.string().uuid().optional().nullable(),
  collaborationSkills: z.array(z.string().trim().max(50)).optional(),
});

export const CreatePostVersionSchema = z.object({
  versionNumber: z.number().int().positive().optional(),
  label: z.string().max(100).optional().nullable(),
  changeNotes: z.string().max(5000).optional().nullable(),
  isFinal: z.boolean().default(false),
  media: z.array(PostMediaItemSchema).optional().default([]),
});

export const UpdatePostVersionSchema = z.object({
  label: z.string().max(100).optional().nullable(),
  changeNotes: z.string().max(5000).optional().nullable(),
  isFinal: z.boolean().optional(),
});

export const VotePollSchema = z.object({
  optionId: z.string().uuid("Invalid option ID"),
});

export const CreatePostCommentSchema = z.object({
  content: z.string().min(1, "Comment content cannot be empty").max(10000),
  versionId: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  isFeedback: z.boolean().default(false),
});

export const ConvertPostToProjectSchema = z.object({
  action: z.enum(["new_project", "link_existing"]),
  title: z.string().max(200).optional(),
  category: z.string().max(100).optional(),
  existingProjectId: z.string().uuid().optional(),
});

export const ListPostsQuerySchema = z.object({
  stream: z.enum(["for-you", "following", "explore", "latest", "saved"]).default("for-you"),
  discipline: z.string().optional(),
  category: z.string().optional(),
  tag: z.string().optional(),
  type: PostTypeEnum.optional(),
  creatorId: z.string().uuid().optional(),
  creatorUsername: z.string().optional(),
  status: PostStatusEnum.optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
});

export type CreatePostInput = z.infer<typeof CreatePostSchema>;
export type UpdatePostInput = z.infer<typeof UpdatePostSchema>;
export type CreatePostVersionInput = z.infer<typeof CreatePostVersionSchema>;
export type UpdatePostVersionInput = z.infer<typeof UpdatePostVersionSchema>;
export type VotePollInput = z.infer<typeof VotePollSchema>;
export type CreatePostCommentInput = z.infer<typeof CreatePostCommentSchema>;
export type ConvertPostToProjectInput = z.infer<typeof ConvertPostToProjectSchema>;
export type ListPostsQuery = z.infer<typeof ListPostsQuerySchema>;
