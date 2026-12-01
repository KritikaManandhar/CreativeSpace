import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { InviteCreatorSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaInvitationStatus,
  IdeaParticipantStatus,
  IdeaStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id]/invitations - List invitations
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const idea = await prisma.idea.findUnique({
      where: { id },
      select: { ownerId: true },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    const isOwner = idea.ownerId === user.id;

    const where: Prisma.IdeaInvitationWhereInput = {
      ideaId: id,
    };

    if (!isOwner) {
      // Non-owner can only see invitations directed to them
      where.inviteeId = user.id;
    }

    const invitations = await prisma.ideaInvitation.findMany({
      where,
      include: {
        role: {
          select: {
            id: true,
            title: true,
            compensationType: true,
            compensationAmount: true,
            compensationCurrency: true,
            compensationRateType: true,
          },
        },
        invitee: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            disciplines: true,
          },
        },
        inviter: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return apiSuccess(
      invitations.map((inv) => ({
        id: inv.id,
        roleId: inv.roleId,
        role: {
          ...inv.role,
          compensationAmount: inv.role.compensationAmount ? Number(inv.role.compensationAmount) : null,
        },
        invitee: inv.invitee,
        inviter: inv.inviter,
        message: inv.message,
        status: inv.status,
        createdAt: inv.createdAt,
        respondedAt: inv.respondedAt,
      }))
    );
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas/[id]/invitations - Send direct invitation (Owner only)
export async function POST(req: NextRequest, { params }: RouteParams) {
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
      },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    // Only owner can invite (IDEA-001)
    if (idea.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can send invitations", 403);
    }

    if (idea.status === IdeaStatus.Draft) {
      return apiError("INVALID_OPERATION", "Cannot send invitations for draft ideas. Please publish first.", 400);
    }

    const body = await req.json();
    const validated = InviteCreatorSchema.parse(body);

    if (validated.inviteeId === user.id) {
      return apiError("INVALID_OPERATION", "You cannot invite yourself", 400);
    }

    // Verify role belongs to this idea
    const targetRole = idea.roles.find((r) => r.id === validated.roleId);
    if (!targetRole) {
      return apiError("NOT_FOUND", "Selected role not found in this idea", 404);
    }

    // Check if invitee is already an active participant
    const existingParticipant = await prisma.ideaParticipant.findUnique({
      where: {
        ideaId_userId: {
          ideaId: id,
          userId: validated.inviteeId,
        },
      },
    });

    if (existingParticipant && existingParticipant.status === IdeaParticipantStatus.Active) {
      return apiError(
        "ALREADY_PARTICIPANT",
        "This creator is already an active collaborator in this idea",
        400
      );
    }

    // Check for existing pending invitation for this role
    const existingInv = await prisma.ideaInvitation.findFirst({
      where: {
        ideaId: id,
        roleId: validated.roleId,
        inviteeId: validated.inviteeId,
        status: IdeaInvitationStatus.Pending,
      },
    });

    if (existingInv) {
      return apiError(
        "DUPLICATE_INVITATION",
        "A pending invitation has already been sent to this creator for this role",
        400
      );
    }

    // Verify invitee exists
    const invitee = await prisma.user.findUnique({
      where: { id: validated.inviteeId },
      select: { id: true, displayName: true, username: true },
    });

    if (!invitee) {
      return apiError("NOT_FOUND", "Creator not found", 404);
    }

    // Create invitation (IDEA-003: does not automatically make them a collaborator)
    const invitation = await prisma.ideaInvitation.create({
      data: {
        ideaId: id,
        roleId: validated.roleId,
        inviterId: user.id,
        inviteeId: validated.inviteeId,
        message: validated.message ?? null,
        status: IdeaInvitationStatus.Pending,
      },
      include: {
        role: {
          select: { title: true },
        },
        invitee: {
          select: { id: true, username: true, displayName: true, avatarUrl: true },
        },
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.InvitationSent, {
      invitationId: invitation.id,
      inviteeId: invitee.id,
      inviteeName: invitee.displayName || invitee.username,
      roleTitle: invitation.role.title,
    });

    // Notify invitee
    await notifyIdeaUser({
      recipientId: validated.inviteeId,
      actorId: user.id,
      ideaId: id,
      type: NotificationType.IdeaInvitationReceived,
    });

    return apiSuccess(invitation, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
