import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ChangeIdeaStatusSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { isAllowedStatusTransition, logIdeaActivity, notifyIdeaUser, revalidateIdeaPaths } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaParticipantStatus,
  IdeaStatus,
  NotificationType,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// PATCH /api/ideas/[id]/status - Update lifecycle status (Owner only)
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const idea = await prisma.idea.findUnique({
      where: { id },
      include: {
        roles: true,
        participants: {
          where: { status: IdeaParticipantStatus.Active },
          select: { userId: true },
        },
      },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    // IDEA-005: Only the Idea owner can change the Idea lifecycle status
    if (idea.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can change the lifecycle status", 403);
    }

    const body = await req.json();
    const validated = ChangeIdeaStatusSchema.parse(body);
    const nextStatus = validated.status;

    // Check transition rules
    if (!isAllowedStatusTransition(idea.status, nextStatus)) {
      return apiError(
        "INVALID_TRANSITION",
        `Cannot change idea status from ${idea.status} to ${nextStatus}`,
        400
      );
    }

    // Transitioning from Draft to Recruiting requires at least 1 role
    if (idea.status === IdeaStatus.Draft && nextStatus === IdeaStatus.Recruiting) {
      if (idea.roles.length === 0) {
        return apiError(
          "INVALID_OPERATION",
          "You must define at least one creative role before publishing to Recruiting",
          400
        );
      }
    }

    const updated = await prisma.idea.update({
      where: { id },
      data: { status: nextStatus },
      include: { owner: { select: { username: true } } },
    });

    // Milestone logging
    const actionType =
      idea.status === IdeaStatus.Draft && nextStatus === IdeaStatus.Recruiting
        ? IdeaActivityAction.IdeaPublished
        : IdeaActivityAction.IdeaStatusChanged;

    await logIdeaActivity(id, user.id, actionType, {
      fromStatus: idea.status,
      toStatus: nextStatus,
    });

    // Notify active collaborators about the status transition
    for (const participant of idea.participants) {
      if (participant.userId !== user.id) {
        await notifyIdeaUser({
          recipientId: participant.userId,
          actorId: user.id,
          ideaId: id,
          type: NotificationType.IdeaStatusChanged,
        });
      }
    }

    revalidateIdeaPaths(id, updated.owner?.username);

    return apiSuccess({
      id: updated.id,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
