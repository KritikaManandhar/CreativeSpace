import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RespondInvitationSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaInvitationStatus,
  IdeaJoinSource,
  IdeaParticipantStatus,
  NotificationType,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; invitationId: string }>;
}

// POST /api/ideas/[id]/invitations/[invitationId]/respond - Invitee accepts or declines
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, invitationId } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const invitation = await prisma.ideaInvitation.findUnique({
      where: { id: invitationId },
      include: {
        idea: { select: { id: true, ownerId: true, title: true } },
        role: { select: { id: true, title: true } },
      },
    });

    if (!invitation || invitation.ideaId !== id) {
      return apiError("NOT_FOUND", "Invitation not found", 404);
    }

    // Only invitee can respond (IDEA-003)
    if (invitation.inviteeId !== user.id) {
      return apiError("FORBIDDEN", "Only the invited creator can respond to this invitation", 403);
    }

    if (invitation.status !== IdeaInvitationStatus.Pending) {
      return apiError(
        "INVALID_OPERATION",
        `Cannot respond to an invitation with status: ${invitation.status}`,
        400
      );
    }

    const body = await req.json();
    const validated = RespondInvitationSchema.parse(body);

    if (validated.action === "accept") {
      const result = await prisma.$transaction(async (tx) => {
        const updatedInv = await tx.ideaInvitation.update({
          where: { id: invitationId },
          data: {
            status: IdeaInvitationStatus.Accepted,
            respondedAt: new Date(),
          },
        });

        const participant = await tx.ideaParticipant.upsert({
          where: {
            ideaId_userId: {
              ideaId: id,
              userId: user.id,
            },
          },
          create: {
            ideaId: id,
            roleId: invitation.roleId,
            userId: user.id,
            joinedVia: IdeaJoinSource.Invitation,
            status: IdeaParticipantStatus.Active,
          },
          update: {
            roleId: invitation.roleId,
            joinedVia: IdeaJoinSource.Invitation,
            status: IdeaParticipantStatus.Active,
          },
        });

        return { updatedInv, participant };
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.InvitationAccepted, {
        invitationId,
        roleTitle: invitation.role.title,
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.ParticipantJoined, {
        roleId: invitation.roleId,
        roleTitle: invitation.role.title,
      });

      await notifyIdeaUser({
        recipientId: invitation.inviterId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaInvitationAccepted,
      });

      return apiSuccess({
        invitation: result.updatedInv,
        participant: result.participant,
      });
    } else {
      const updatedInv = await prisma.ideaInvitation.update({
        where: { id: invitationId },
        data: {
          status: IdeaInvitationStatus.Declined,
          respondedAt: new Date(),
        },
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.InvitationDeclined, {
        invitationId,
        roleTitle: invitation.role.title,
      });

      await notifyIdeaUser({
        recipientId: invitation.inviterId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaInvitationDeclined,
      });

      return apiSuccess({ invitation: updatedInv });
    }
  } catch (err) {
    return handleApiError(err);
  }
}
