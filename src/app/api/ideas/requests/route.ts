import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { IdeaApplicationStatus, IdeaInvitationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

// GET /api/ideas/requests - Retrieve directional requests for dashboard
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const [
      applicationsReceived,
      invitationsSent,
      applicationsSubmitted,
      invitationsReceived,
    ] = await Promise.all([
      // 1. Applications received on my ideas
      prisma.ideaApplication.findMany({
        where: {
          idea: { ownerId: user.id },
        },
        include: {
          idea: {
            select: {
              id: true,
              title: true,
              category: true,
              coverImage: true,
              status: true,
            },
          },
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
          applicant: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              bio: true,
            },
          },
          proposals: {
            orderBy: { createdAt: "desc" },
            include: {
              proposer: {
                select: {
                  id: true,
                  displayName: true,
                  username: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),

      // 2. Invitations sent on my ideas
      prisma.ideaInvitation.findMany({
        where: {
          OR: [
            { inviterId: user.id },
            { idea: { ownerId: user.id } },
          ],
        },
        include: {
          idea: {
            select: {
              id: true,
              title: true,
              category: true,
              coverImage: true,
              status: true,
            },
          },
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
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),

      // 3. Applications submitted by me
      prisma.ideaApplication.findMany({
        where: {
          applicantId: user.id,
        },
        include: {
          idea: {
            select: {
              id: true,
              title: true,
              category: true,
              coverImage: true,
              status: true,
              owner: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          },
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
          proposals: {
            orderBy: { createdAt: "desc" },
            include: {
              proposer: {
                select: {
                  id: true,
                  displayName: true,
                  username: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),

      // 4. Invitations received by me
      prisma.ideaInvitation.findMany({
        where: {
          inviteeId: user.id,
        },
        include: {
          idea: {
            select: {
              id: true,
              title: true,
              category: true,
              coverImage: true,
              status: true,
              owner: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          },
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
      }),
    ]);

    const formatApp = (app: any) => ({
      id: app.id,
      ideaId: app.ideaId,
      idea: app.idea,
      role: {
        ...app.role,
        compensationAmount: app.role.compensationAmount ? Number(app.role.compensationAmount) : null,
      },
      applicant: app.applicant,
      message: app.message,
      skillsAndExperience: app.skillsAndExperience,
      contribution: app.contribution,
      proposedAmount: app.proposedAmount ? Number(app.proposedAmount) : null,
      proposedExplanation: app.proposedExplanation,
      agreedAmount: app.agreedAmount ? Number(app.agreedAmount) : null,
      negotiationStatus: app.negotiationStatus,
      status: app.status,
      createdAt: app.createdAt,
      decidedAt: app.decidedAt,
      proposals: (app.proposals || []).map((p: any) => ({
        id: p.id,
        proposerId: p.proposerId,
        proposer: p.proposer,
        amount: Number(p.amount),
        explanation: p.explanation,
        status: p.status,
        createdAt: p.createdAt,
      })),
    });

    const formatInv = (inv: any) => ({
      id: inv.id,
      ideaId: inv.ideaId,
      idea: inv.idea,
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
    });

    return apiSuccess({
      relatedToMyIdeas: {
        applications: applicationsReceived.map(formatApp),
        invitations: invitationsSent.map(formatInv),
        pendingCount: applicationsReceived.filter((a) => a.status === IdeaApplicationStatus.Pending).length,
      },
      myParticipation: {
        applications: applicationsSubmitted.map(formatApp),
        invitations: invitationsReceived.map(formatInv),
        pendingCount: invitationsReceived.filter((i) => i.status === IdeaInvitationStatus.Pending).length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
