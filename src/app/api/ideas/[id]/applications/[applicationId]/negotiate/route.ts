import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RespondCounterOfferSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaApplicationStatus,
  IdeaNegotiationStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; applicationId: string }>;
}

// GET /api/ideas/[id]/applications/[applicationId]/negotiate
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, applicationId } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const application = await prisma.ideaApplication.findUnique({
      where: { id: applicationId },
      include: {
        idea: { select: { id: true, ownerId: true } },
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
          },
        },
        proposals: {
          orderBy: { createdAt: "asc" },
          include: {
            proposer: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    const isOwner = application.idea.ownerId === user.id;
    const isApplicant = application.applicantId === user.id;

    if (!isOwner && !isApplicant) {
      return apiError(
        "FORBIDDEN",
        "Negotiation details are private to the applicant and idea owner",
        403
      );
    }

    return apiSuccess({
      applicationId: application.id,
      status: application.status,
      negotiationStatus: application.negotiationStatus,
      agreedAmount: application.agreedAmount ? Number(application.agreedAmount) : null,
      role: {
        ...application.role,
        compensationAmount: application.role.compensationAmount
          ? Number(application.role.compensationAmount)
          : null,
      },
      applicant: application.applicant,
      isOwner,
      proposals: application.proposals.map((p) => ({
        id: p.id,
        proposerId: p.proposerId,
        proposer: p.proposer,
        amount: Number(p.amount),
        explanation: p.explanation,
        status: p.status,
        createdAt: p.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas/[id]/applications/[applicationId]/negotiate
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, applicationId } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const application = await prisma.ideaApplication.findUnique({
      where: { id: applicationId },
      include: {
        idea: { select: { id: true, ownerId: true } },
        proposals: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    const isOwner = application.idea.ownerId === user.id;
    const isApplicant = application.applicantId === user.id;

    if (!isOwner && !isApplicant) {
      return apiError(
        "FORBIDDEN",
        "Negotiations are strictly private between the applicant and idea owner",
        403
      );
    }

    if (application.status !== IdeaApplicationStatus.Pending) {
      return apiError(
        "INVALID_OPERATION",
        `Cannot negotiate an application that is already ${application.status}`,
        400
      );
    }

    const body = await req.json();
    const validated = RespondCounterOfferSchema.parse(body);

    const latestProposal = application.proposals[0];
    const otherUserId = isOwner ? application.applicantId : application.idea.ownerId;

    if (validated.action === "counter") {
      if (validated.counterAmount == null || validated.counterAmount < 0) {
        return apiError("INVALID_INPUT", "Counter amount is required", 400);
      }

      const counterAmountDecimal = new Prisma.Decimal(validated.counterAmount);
      const nextNegotiationStatus = isOwner
        ? IdeaNegotiationStatus.CounterOffered
        : IdeaNegotiationStatus.Pending;

      const result = await prisma.$transaction(async (tx) => {
        // Mark previous pending proposals as Countered
        await tx.ideaCompensationProposal.updateMany({
          where: { applicationId, status: "Pending" },
          data: { status: "Countered" },
        });

        // Create new proposal
        const newProposal = await tx.ideaCompensationProposal.create({
          data: {
            applicationId,
            proposerId: user.id,
            amount: counterAmountDecimal,
            explanation: validated.counterExplanation || null,
            status: "Pending",
          },
        });

        // Update application
        const updatedApp = await tx.ideaApplication.update({
          where: { id: applicationId },
          data: {
            negotiationStatus: nextNegotiationStatus,
            proposedAmount: counterAmountDecimal,
            proposedExplanation: validated.counterExplanation || null,
          },
        });

        return { newProposal, updatedApp };
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.CounterOfferSent, {
        applicationId,
        amount: validated.counterAmount,
        proposerRole: isOwner ? "Owner" : "Applicant",
      });

      await notifyIdeaUser({
        recipientId: otherUserId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaApplicationReceived,
      });

      return apiSuccess({
        action: "counter",
        proposal: {
          ...result.newProposal,
          amount: Number(result.newProposal.amount),
        },
        application: result.updatedApp,
      });
    }

    if (validated.action === "accept") {
      if (!latestProposal) {
        return apiError("NOT_FOUND", "No proposal found to accept", 400);
      }

      if (latestProposal.proposerId === user.id) {
        return apiError("INVALID_OPERATION", "You cannot accept your own counter-offer", 400);
      }

      const result = await prisma.$transaction(async (tx) => {
        await tx.ideaCompensationProposal.update({
          where: { id: latestProposal.id },
          data: { status: "Accepted" },
        });

        const updatedApp = await tx.ideaApplication.update({
          where: { id: applicationId },
          data: {
            agreedAmount: latestProposal.amount,
            negotiationStatus: IdeaNegotiationStatus.Agreed,
          },
        });

        return { proposal: latestProposal, updatedApp };
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.CounterOfferAccepted, {
        applicationId,
        agreedAmount: Number(latestProposal.amount),
        acceptedBy: isOwner ? "Owner" : "Applicant",
      });

      await notifyIdeaUser({
        recipientId: otherUserId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaApplicationReceived,
      });

      return apiSuccess({
        action: "accept",
        agreedAmount: Number(latestProposal.amount),
        negotiationStatus: "Agreed",
        application: result.updatedApp,
      });
    }

    if (validated.action === "decline") {
      if (!latestProposal) {
        return apiError("NOT_FOUND", "No proposal found to decline", 400);
      }

      if (latestProposal.proposerId === user.id) {
        return apiError("INVALID_OPERATION", "You cannot decline your own counter-offer", 400);
      }

      const result = await prisma.$transaction(async (tx) => {
        await tx.ideaCompensationProposal.update({
          where: { id: latestProposal.id },
          data: { status: "Declined" },
        });

        const updatedApp = await tx.ideaApplication.update({
          where: { id: applicationId },
          data: {
            negotiationStatus: IdeaNegotiationStatus.Declined,
          },
        });

        return { proposal: latestProposal, updatedApp };
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.CounterOfferDeclined, {
        applicationId,
        declinedBy: isOwner ? "Owner" : "Applicant",
      });

      return apiSuccess({
        action: "decline",
        negotiationStatus: "Declined",
        application: result.updatedApp,
      });
    }

    return apiError("INVALID_ACTION", "Invalid negotiation action", 400);
  } catch (err) {
    return handleApiError(err);
  }
}
