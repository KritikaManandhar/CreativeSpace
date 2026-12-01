import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canViewPost } from "@/lib/post-auth";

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
      return apiError("UNAUTHORIZED", "Authentication required to bookmark posts", 401);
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
      return apiError("FORBIDDEN", access.reason || "Cannot bookmark this post", 403);
    }

    const existingBookmark = await prisma.postBookmark.findUnique({
      where: {
        userId_postId: {
          userId: user.id,
          postId: params.id,
        },
      },
    });

    let bookmarked = false;
    if (existingBookmark) {
      await prisma.postBookmark.delete({
        where: { id: existingBookmark.id },
      });
      bookmarked = false;
    } else {
      await prisma.postBookmark.create({
        data: {
          userId: user.id,
          postId: params.id,
        },
      });
      bookmarked = true;
    }

    const bookmarkCount = await prisma.postBookmark.count({
      where: { postId: params.id },
    });

    return apiSuccess({ bookmarked, bookmarkCount });
  } catch (error) {
    return handleApiError(error);
  }
}
