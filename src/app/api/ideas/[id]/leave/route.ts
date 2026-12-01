import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaParticipantStatus,
  NotificationType,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// POST /api/ideas/[id]/leave - Collaborator leaves the idea
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const idea = await prisma.idea.findUnique({
      where: { id },
      select: { id: true, ownerId: true, title: true },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (idea.ownerId === user.id) {
      return apiError("FORBIDDEN", "Idea owners cannot leave their own idea. You may archive or update it instead.", 403);
    }

    const participant = await prisma.ideaParticipant.findUnique({
      where: {
        ideaId_userId: {
          ideaId: id,
          userId: user.id,
        },
      },
      include: {
        role: { select: { title: true } },
      },
    });

    if (!participant || participant.status !== IdeaParticipantStatus.Active) {
      return apiError("BAD_REQUEST", "You are not an active collaborator in this idea", 400);
    }

    let reason = "";
    try {
      const body = await req.json();
      if (body && typeof body.reason === "string") {
        reason = body.reason.trim();
      }
    } catch {
      // Body is optional
    }

    const updatedParticipant = await prisma.ideaParticipant.update({
      where: { id: participant.id },
      data: {
        status: IdeaParticipantStatus.Left,
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.ParticipantLeft, {
      roleId: participant.roleId,
      roleTitle: participant.role.title,
      reason: reason || undefined,
    });

    await notifyIdeaUser({
      recipientId: idea.ownerId,
      actorId: user.id,
      ideaId: id,
      type: NotificationType.CollaboratorRemoved,
    });

    return apiSuccess({
      message: "You have left the collaboration",
      participant: updatedParticipant,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
