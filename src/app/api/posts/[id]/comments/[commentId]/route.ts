import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canDeleteComment } from "@/lib/post-auth";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
    commentId: string;
  };
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: { id: true, creatorId: true },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    const comment = await prisma.postComment.findFirst({
      where: { id: params.commentId, postId: params.id },
      select: { id: true, authorId: true },
    });

    if (!comment) {
      return apiError("NOT_FOUND", "Comment not found on this post", 404);
    }

    if (!canDeleteComment(user.id, comment, post)) {
      return apiError("FORBIDDEN", "You do not have permission to delete this comment", 403);
    }

    await prisma.postComment.delete({
      where: { id: params.commentId },
    });

    return apiSuccess({ deleted: true, commentId: params.commentId });
  } catch (error) {
    return handleApiError(error);
  }
}
