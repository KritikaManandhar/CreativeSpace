import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UpdateIdeaSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canUserViewIdea, logIdeaActivity, revalidateIdeaPaths } from "@/lib/ideas";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import {
  cleanupUnreferencedUploadcareFiles,
  collectUploadcareUrlsFromValue,
} from "@/lib/uploadcare";
import {
  IdeaActivityAction,
  IdeaApplicationStatus,
  IdeaInvitationStatus,
  IdeaParticipantStatus,
  IdeaStatus,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id] - Fetch detailed Idea
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    const idea = await prisma.idea.findUnique({
      where: { id },
      include: {
        owner: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
          },
        },
        roles: {
          include: {
            participants: {
              where: { status: IdeaParticipantStatus.Active },
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                  },
                },
              },
            },
            _count: {
              select: {
                applications: true,
                invitations: true,
                participants: {
                  where: { status: IdeaParticipantStatus.Active },
                },
              },
            },
          },
        },
        participants: {
          where: { status: IdeaParticipantStatus.Active },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
            role: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (idea.isRemoved && user?.role !== "ADMIN") {
      return apiError("NOT_FOUND", "This idea has been removed for violating platform policies", 404);
    }

    // Draft Ideas must remain private to their owner (IDEA requirement)
    if (!canUserViewIdea(idea, user?.id)) {
      return apiError("FORBIDDEN", "Draft ideas are private to the creator", 403);
    }

    const isOwner = user?.id === idea.ownerId;
    const isParticipant =
      !!user &&
      idea.participants.some((p) => p.userId === user.id && p.status === IdeaParticipantStatus.Active);
    const isCollaborator = isOwner || isParticipant;

    // Fetch user-specific application/invitation states if logged in
    let userApplication: any = null;
    let userInvitation: any = null;

    if (user && !isOwner) {
      [userApplication, userInvitation] = await Promise.all([
        prisma.ideaApplication.findFirst({
          where: {
            ideaId: idea.id,
            applicantId: user.id,
          },
          orderBy: { createdAt: "desc" },
          include: {
            role: {
              select: { id: true, title: true },
            },
          },
        }),
        prisma.ideaInvitation.findFirst({
          where: {
            ideaId: idea.id,
            inviteeId: user.id,
          },
          orderBy: { createdAt: "desc" },
          include: {
            role: {
              select: { id: true, title: true },
            },
            inviter: {
              select: { id: true, username: true, displayName: true },
            },
          },
        }),
      ]);
    }

    // Fetch pending counts for owner
    let pendingApplicationsCount = 0;
    let pendingInvitationsCount = 0;
    if (isOwner) {
      [pendingApplicationsCount, pendingInvitationsCount] = await Promise.all([
        prisma.ideaApplication.count({
          where: { ideaId: idea.id, status: IdeaApplicationStatus.Pending },
        }),
        prisma.ideaInvitation.count({
          where: { ideaId: idea.id, status: IdeaInvitationStatus.Pending },
        }),
      ]);
    }

    // Activity log for collaborators
    let activityLogs: any[] = [];
    if (isCollaborator) {
      activityLogs = await prisma.ideaActivityLog.findMany({
        where: { ideaId: idea.id },
        include: {
          actor: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      });
    }

    const consolidatedRoles = consolidateIdeaRoles(
      idea.roles.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        responsibilities: r.responsibilities,
        skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
        quantityNeeded: r.quantityNeeded,
        compensationType: r.compensationType,
        compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
        compensationCurrency: r.compensationCurrency,
        compensationRateType: r.compensationRateType,
        acceptedCount: r._count.participants,
        participants: r.participants.map((p) => ({
          id: p.id,
          joinedAt: p.joinedAt,
          user: p.user,
        })),
      }))
    );

    return apiSuccess({
      ...idea,
      roles: consolidatedRoles,
      isOwner,
      isParticipant,
      isCollaborator,
      canAccessMessaging: isCollaborator,
      isMessagingReadOnly: idea.status === IdeaStatus.Completed || idea.status === IdeaStatus.Archived,
      userApplication: userApplication
        ? {
            id: userApplication.id,
            roleId: userApplication.roleId,
            roleTitle: userApplication.role.title,
            status: userApplication.status,
            message: userApplication.message,
            proposedAmount: userApplication.proposedAmount ? Number(userApplication.proposedAmount) : null,
            proposedExplanation: userApplication.proposedExplanation,
            createdAt: userApplication.createdAt,
          }
        : null,
      userInvitation: userInvitation
        ? {
            id: userInvitation.id,
            roleId: userInvitation.roleId,
            roleTitle: userInvitation.role.title,
            status: userInvitation.status,
            message: userInvitation.message,
            inviter: userInvitation.inviter,
            createdAt: userInvitation.createdAt,
          }
        : null,
      counts: {
        pendingApplications: pendingApplicationsCount,
        pendingInvitations: pendingInvitationsCount,
        participants: idea.participants.length,
      },
      activityLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// PATCH /api/ideas/[id] - Update Idea concept details (Owner only)
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.idea.findUnique({
      where: { id },
      select: {
        ownerId: true,
        status: true,
        coverImage: true,
        supportingMedia: true,
      },
    });

    if (!existing) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (existing.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can edit concept details", 403);
    }

    const body = await req.json();
    const validated = UpdateIdeaSchema.parse(body);

    const updated = await prisma.idea.update({
      where: { id },
      data: {
        title: validated.title,
        description: validated.description,
        category: validated.category,
        objectives: validated.objectives !== undefined ? validated.objectives : undefined,
        coverImage: validated.coverImage !== undefined ? (validated.coverImage || null) : undefined,
        supportingMedia: validated.supportingMedia !== undefined ? validated.supportingMedia : undefined,
        guidelines: validated.guidelines !== undefined ? validated.guidelines : undefined,
      },
      include: {
        owner: {
          select: { username: true },
        },
        roles: {
          include: {
            _count: {
              select: {
                participants: {
                  where: { status: IdeaParticipantStatus.Active },
                },
              },
            },
          },
        },
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.RoleUpdated, {
      updatedFields: Object.keys(validated),
    });

    if (validated.coverImage !== undefined || validated.supportingMedia !== undefined) {
      await cleanupUnreferencedUploadcareFiles([
        existing.coverImage,
        ...Array.from(collectUploadcareUrlsFromValue(existing.supportingMedia)),
      ]);
    }

    revalidateIdeaPaths(id, updated.owner?.username);

    const consolidatedRoles = consolidateIdeaRoles(
      updated.roles.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        responsibilities: r.responsibilities,
        skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
        quantityNeeded: r.quantityNeeded,
        compensationType: r.compensationType,
        compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
        compensationCurrency: r.compensationCurrency,
        compensationRateType: r.compensationRateType,
        acceptedCount: r._count.participants,
      }))
    );

    return apiSuccess({
      ...updated,
      roles: consolidatedRoles,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// DELETE /api/ideas/[id] - Delete Draft Idea (Owner only, only if Draft)
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.idea.findUnique({
      where: { id },
      select: {
        ownerId: true,
        status: true,
        coverImage: true,
        supportingMedia: true,
      },
    });

    if (!existing) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (existing.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can delete this idea", 403);
    }

    if (existing.status !== IdeaStatus.Draft) {
      return apiError(
        "INVALID_OPERATION",
        "Published ideas cannot be deleted. You can archive them instead.",
        400
      );
    }

    await prisma.idea.delete({ where: { id } });

    await cleanupUnreferencedUploadcareFiles([
      existing.coverImage,
      ...Array.from(collectUploadcareUrlsFromValue(existing.supportingMedia)),
    ]);

    return apiSuccess({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
