import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { UpdatePostSchema } from "@/lib/validations/post";
import { canViewPost, canModifyPost } from "@/lib/post-auth";
import { fetchFullPostDetails } from "@/lib/post-service";
import { cleanupUnreferencedUploadcareFiles } from "@/lib/uploadcare";
import { PostStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        creatorId: true,
        status: true,
        visibility: true,
        projectId: true,
        ideaId: true,
      },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    const access = await canViewPost(user?.id ?? null, post);
    if (!access.allowed) {
      return apiError("FORBIDDEN", access.reason || "Access denied to this post", 403);
    }

    const details = await fetchFullPostDetails(params.id, user?.id ?? null);
    return apiSuccess(details);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to edit post", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        creatorId: true,
        status: true,
        visibility: true,
        publishedAt: true,
      },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    if (!canModifyPost(user.id, post)) {
      return apiError("FORBIDDEN", "Only the author can edit this post", 403);
    }

    const body = await req.json();
    const validated = UpdatePostSchema.parse(body);

    const isPublishingNow =
      post.status === PostStatus.Draft && validated.status === PostStatus.Published;

    await prisma.$transaction(async (tx) => {
      await tx.post.update({
        where: { id: params.id },
        data: {
          title: validated.title,
          description: validated.description,
          type: validated.type,
          status: validated.status,
          visibility: validated.visibility,
          category: validated.category,
          feedbackRequested: validated.feedbackRequested,
          feedbackPrompt: validated.feedbackPrompt,
          projectId: validated.projectId,
          ideaId: validated.ideaId,
          collaborationSkills: validated.collaborationSkills,
          publishedAt: isPublishingNow ? new Date() : undefined,
        },
      });
    });

    if (validated.tags) {
      // Remove existing tags and set new ones
      await prisma.postTag.deleteMany({ where: { postId: params.id } });
      for (const tagName of validated.tags) {
        const clean = tagName.toLowerCase().trim();
        if (!clean) continue;
        const tag = await prisma.tag.upsert({
          where: { name: clean },
          create: { name: clean },
          update: {},
        });
        await prisma.postTag.create({
          data: { postId: params.id, tagId: tag.id },
        });
      }
    }

    const updated = await fetchFullPostDetails(params.id, user.id);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to delete post", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        creatorId: true,
        projectId: true,
        media: { select: { fileUrl: true, storagePath: true, thumbnailUrl: true } },
        poll: { select: { options: { select: { mediaUrl: true } } } },
      },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    if (!canModifyPost(user.id, post)) {
      return apiError("FORBIDDEN", "Only the author can delete this post", 403);
    }

    const mediaCandidates: Array<string | null | undefined> = [];
    for (const m of post.media || []) {
      mediaCandidates.push(m.fileUrl, m.storagePath, m.thumbnailUrl);
    }
    for (const opt of post.poll?.options || []) {
      mediaCandidates.push(opt.mediaUrl);
    }

    // Delete post - leaves any linked Project or Idea intact
    await prisma.post.delete({
      where: { id: params.id },
    });

    if (mediaCandidates.length > 0) {
      await cleanupUnreferencedUploadcareFiles(mediaCandidates);
    }

    return apiSuccess({ deleted: true, id: params.id });
  } catch (error) {
    return handleApiError(error);
  }
}
