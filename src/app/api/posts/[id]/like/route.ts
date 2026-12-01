import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canViewPost } from "@/lib/post-auth";
import { NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function POST(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to like posts", 401);
    }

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

    const access = await canViewPost(user.id, post);
    if (!access.allowed) {
      return apiError("FORBIDDEN", access.reason || "Cannot like this post", 403);
    }

    const existingLike = await prisma.postLike.findUnique({
      where: {
        userId_postId: {
          userId: user.id,
          postId: params.id,
        },
      },
    });

    let liked = false;
    if (existingLike) {
      await prisma.postLike.delete({
        where: { id: existingLike.id },
      });
      liked = false;
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.postLike.create({
          data: {
            userId: user.id,
            postId: params.id,
          },
        });

        if (user.id !== post.creatorId) {
          await tx.notification.create({
            data: {
              userId: post.creatorId,
              relatedUserId: user.id,
              relatedPostId: post.id,
              type: NotificationType.PostLike,
            },
          });
        }
      });
      liked = true;
    }

    const likeCount = await prisma.postLike.count({
      where: { postId: params.id },
    });

    return apiSuccess({ liked, likeCount });
  } catch (error) {
    return handleApiError(error);
  }
}
