import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { CreatePostCommentSchema } from "@/lib/validations/post";
import { canViewPost } from "@/lib/post-auth";
import { NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function GET(req: NextRequest, { params }: RouteParams) {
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
      return apiError("FORBIDDEN", access.reason || "Cannot view comments on this post", 403);
    }

    const { searchParams } = new URL(req.url);
    const versionId = searchParams.get("versionId");

    const comments = await prisma.postComment.findMany({
      where: {
        postId: params.id,
        parentId: null,
        ...(versionId ? { versionId } : {}),
      },
      orderBy: { createdAt: "asc" },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            disciplines: true,
          },
        },
        version: {
          select: {
            id: true,
            versionNumber: true,
            label: true,
          },
        },
        likes: user ? { where: { userId: user.id } } : false,
        _count: {
          select: {
            likes: true,
            replies: true,
          },
        },
        replies: {
          orderBy: { createdAt: "asc" },
          include: {
            author: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
            likes: user ? { where: { userId: user.id } } : false,
            _count: {
              select: { likes: true },
            },
          },
        },
      },
    });

    const formatted = comments.map((c) => ({
      id: c.id,
      content: c.content,
      isFeedback: c.isFeedback,
      createdAt: c.createdAt.toISOString(),
      versionId: c.versionId,
      version: c.version,
      author: c.author,
      likeCount: c._count.likes,
      isLiked: user ? c.likes && c.likes.length > 0 : false,
      replies: c.replies.map((r) => ({
        id: r.id,
        content: r.content,
        createdAt: r.createdAt.toISOString(),
        author: r.author,
        likeCount: r._count.likes,
        isLiked: user ? r.likes && r.likes.length > 0 : false,
      })),
    }));

    return apiSuccess({ comments: formatted });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to comment", 401);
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
      return apiError("FORBIDDEN", access.reason || "Cannot comment on this post", 403);
    }

    const body = await req.json();
    const validated = CreatePostCommentSchema.parse(body);

    if (validated.versionId) {
      const versionExists = await prisma.postVersion.findFirst({
        where: { id: validated.versionId, postId: params.id },
        select: { id: true },
      });
      if (!versionExists) {
        return apiError("BAD_REQUEST", "Version does not belong to this post", 400);
      }
    }

    let parentComment: { id: string; authorId: string } | null = null;
    if (validated.parentId) {
      parentComment = await prisma.postComment.findFirst({
        where: { id: validated.parentId, postId: params.id },
        select: { id: true, authorId: true },
      });
      if (!parentComment) {
        return apiError("BAD_REQUEST", "Parent comment not found on this post", 400);
      }
    }

    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.postComment.create({
        data: {
          postId: params.id,
          authorId: user.id,
          content: validated.content,
          versionId: validated.versionId ?? null,
          parentId: validated.parentId ?? null,
          isFeedback: validated.isFeedback,
        },
        include: {
          author: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          version: {
            select: {
              id: true,
              versionNumber: true,
              label: true,
            },
          },
        },
      });

      // Handle Notifications
      if (parentComment && parentComment.authorId !== user.id) {
        await tx.notification.create({
          data: {
            userId: parentComment.authorId,
            relatedUserId: user.id,
            relatedPostId: post.id,
            type: NotificationType.PostCommentReply,
          },
        });
      } else if (!parentComment && post.creatorId !== user.id) {
        await tx.notification.create({
          data: {
            userId: post.creatorId,
            relatedUserId: user.id,
            relatedPostId: post.id,
            type: validated.isFeedback
              ? NotificationType.PostFeedback
              : NotificationType.PostComment,
          },
        });
      }

      return created;
    });

    return apiSuccess(
      {
        id: comment.id,
        content: comment.content,
        isFeedback: comment.isFeedback,
        createdAt: comment.createdAt.toISOString(),
        versionId: comment.versionId,
        version: comment.version,
        author: comment.author,
        likeCount: 0,
        isLiked: false,
        replies: [],
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
