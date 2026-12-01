import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canViewPost } from "@/lib/post-auth";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
    commentId: string;
  };
}

export async function POST(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to like comments", 401);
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
      return apiError("FORBIDDEN", access.reason || "Cannot like comments on this post", 403);
    }

    const comment = await prisma.postComment.findFirst({
      where: { id: params.commentId, postId: params.id },
      select: { id: true },
    });

    if (!comment) {
      return apiError("NOT_FOUND", "Comment not found on this post", 404);
    }

    const existingLike = await prisma.postCommentLike.findUnique({
      where: {
        userId_commentId: {
          userId: user.id,
          commentId: params.commentId,
        },
      },
    });

    let liked = false;
    if (existingLike) {
      await prisma.postCommentLike.delete({
        where: { id: existingLike.id },
      });
      liked = false;
    } else {
      await prisma.postCommentLike.create({
        data: {
          userId: user.id,
          commentId: params.commentId,
        },
      });
      liked = true;
    }

    const likeCount = await prisma.postCommentLike.count({
      where: { commentId: params.commentId },
    });

    return apiSuccess({ liked, likeCount });
  } catch (error) {
    return handleApiError(error);
  }
}
