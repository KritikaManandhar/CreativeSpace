import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity } from "@/lib/ideas";
import { IdeaActivityAction, IdeaInvitationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; invitationId: string }>;
}

// POST /api/ideas/[id]/invitations/[invitationId]/withdraw - Owner withdraws pending invitation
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
        role: { select: { title: true } },
      },
    });

    if (!invitation || invitation.ideaId !== id) {
      return apiError("NOT_FOUND", "Invitation not found", 404);
    }

    // Only inviter can withdraw their invitation
    if (invitation.inviterId !== user.id) {
      return apiError("FORBIDDEN", "Only the person who sent the invitation can withdraw it", 403);
    }

    if (invitation.status !== IdeaInvitationStatus.Pending) {
      return apiError(
        "INVALID_OPERATION",
        `Only pending invitations can be withdrawn. Current status: ${invitation.status}`,
        400
      );
    }

    const updated = await prisma.ideaInvitation.update({
      where: { id: invitationId },
      data: {
        status: IdeaInvitationStatus.Withdrawn,
        respondedAt: new Date(),
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.InvitationWithdrawn, {
      invitationId,
      roleTitle: invitation.role.title,
    });

    return apiSuccess({ invitation: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
