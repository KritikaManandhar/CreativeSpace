import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { CreatePostVersionSchema } from "@/lib/validations/post";
import { canViewPost, canModifyPost } from "@/lib/post-auth";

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
      return apiError("FORBIDDEN", access.reason || "Access denied", 403);
    }

    const versions = await prisma.postVersion.findMany({
      where: { postId: params.id },
      orderBy: { versionNumber: "desc" },
      include: {
        media: true,
        _count: {
          select: { comments: true },
        },
      },
    });

    return apiSuccess({ versions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to add version", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: { id: true, creatorId: true },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    if (!canModifyPost(user.id, post)) {
      return apiError("FORBIDDEN", "Only the author can add new versions to this work", 403);
    }

    const body = await req.json();
    const validated = CreatePostVersionSchema.parse(body);

    const version = await prisma.$transaction(async (tx) => {
      // Find highest existing versionNumber
      const highest = await tx.postVersion.findFirst({
        where: { postId: params.id },
        orderBy: { versionNumber: "desc" },
        select: { versionNumber: true },
      });

      const nextVersionNumber = validated.versionNumber ?? (highest ? highest.versionNumber + 1 : 1);

      // If marked as final, unset isFinal on previous versions
      if (validated.isFinal) {
        await tx.postVersion.updateMany({
          where: { postId: params.id },
          data: { isFinal: false },
        });
      }

      const newVersion = await tx.postVersion.create({
        data: {
          postId: params.id,
          versionNumber: nextVersionNumber,
          label: validated.label || `v${nextVersionNumber}`,
          changeNotes: validated.changeNotes ?? null,
          isFinal: validated.isFinal ?? false,
        },
      });

      if (validated.media && validated.media.length > 0) {
        await tx.postMedia.createMany({
          data: validated.media.map((m, idx) => ({
            postId: params.id,
            versionId: newVersion.id,
            storagePath: m.storagePath,
            fileUrl: m.fileUrl,
            fileName: m.fileName,
            mimeType: m.mimeType,
            fileSize: m.fileSize,
            thumbnailUrl: m.thumbnailUrl ?? null,
            caption: m.caption ?? null,
            order: m.order ?? idx,
          })),
        });
      }

      return newVersion;
    }, {
      maxWait: 15000,
      timeout: 30000,
    });

    const fullVersion = await prisma.postVersion.findUnique({
      where: { id: version.id },
      include: { media: true },
    });

    return apiSuccess(fullVersion, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
