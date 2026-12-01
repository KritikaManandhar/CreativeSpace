import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { VotePollSchema } from "@/lib/validations/post";
import { canViewPost } from "@/lib/post-auth";
import { NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to vote in polls", 401);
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
      return apiError("FORBIDDEN", access.reason || "Cannot vote on this post", 403);
    }

    const body = await req.json();
    const validated = VotePollSchema.parse(body);

    const poll = await prisma.postPoll.findUnique({
      where: { postId: params.id },
      include: {
        options: true,
      },
    });

    if (!poll) {
      return apiError("NOT_FOUND", "No active poll on this post", 404);
    }

    if (poll.closedAt && new Date() > poll.closedAt) {
      return apiError("BAD_REQUEST", "This poll has ended", 400);
    }

    const targetOption = poll.options.find((o) => o.id === validated.optionId);
    if (!targetOption) {
      return apiError("BAD_REQUEST", "Option does not belong to this poll", 400);
    }

    // Check existing vote
    const existingVote = await prisma.postPollVote.findUnique({
      where: {
        pollId_userId: {
          pollId: poll.id,
          userId: user.id,
        },
      },
    });

    if (existingVote) {
      return apiError("CONFLICT", "You have already voted in this poll", 409);
    }

    await prisma.$transaction(async (tx) => {
      await tx.postPollVote.create({
        data: {
          pollId: poll.id,
          optionId: validated.optionId,
          userId: user.id,
        },
      });

      if (user.id !== post.creatorId) {
        await tx.notification.create({
          data: {
            userId: post.creatorId,
            relatedUserId: user.id,
            relatedPostId: post.id,
            type: NotificationType.PollVote,
          },
        });
      }
    });

    // Return updated poll results
    const updatedPoll = await prisma.postPoll.findUnique({
      where: { id: poll.id },
      include: {
        options: {
          orderBy: { order: "asc" },
          include: {
            _count: { select: { votes: true } },
          },
        },
      },
    });

    const totalVotes = updatedPoll!.options.reduce((sum, opt) => sum + opt._count.votes, 0);

    return apiSuccess({
      poll: {
        id: updatedPoll!.id,
        question: updatedPoll!.question,
        closedAt: updatedPoll!.closedAt,
        totalVotes,
        userVotedOptionId: validated.optionId,
        options: updatedPoll!.options.map((opt) => ({
          id: opt.id,
          text: opt.text,
          order: opt.order,
          mediaUrl: opt.mediaUrl,
          versionId: opt.versionId,
          voteCount: opt._count.votes,
          percentage: totalVotes > 0 ? Math.round((opt._count.votes / totalVotes) * 100) : 0,
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
