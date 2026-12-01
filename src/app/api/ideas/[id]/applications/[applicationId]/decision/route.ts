import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RespondApplicationSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaApplicationStatus,
  IdeaJoinSource,
  IdeaParticipantStatus,
  NotificationType,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; applicationId: string }>;
}

// POST /api/ideas/[id]/applications/[applicationId]/decision - Owner accepts or rejects
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, applicationId } = await params;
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

    if (idea.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can decide on applications", 403);
    }

    const application = await prisma.ideaApplication.findUnique({
      where: { id: applicationId },
      include: {
        role: { select: { title: true, compensationAmount: true } },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    if (application.status !== IdeaApplicationStatus.Pending) {
      return apiError(
        "INVALID_OPERATION",
        `Cannot decide on an application with status: ${application.status}`,
        400
      );
    }

    const body = await req.json();
    const validated = RespondApplicationSchema.parse(body);

    if (validated.action === "accept") {
      // Acceptance requires mutual agreement or finalization on accept
      let finalAgreedAmount = application.agreedAmount;
      if (!finalAgreedAmount) {
        if (application.proposedAmount) {
          finalAgreedAmount = application.proposedAmount;
        } else if (application.role.compensationAmount) {
          finalAgreedAmount = application.role.compensationAmount;
        }
      }

      // Transaction to update application, resolve proposals, and create participant
      const result = await prisma.$transaction(async (tx) => {
        // Update all pending proposals to Accepted
        await tx.ideaCompensationProposal.updateMany({
          where: { applicationId, status: "Pending" },
          data: { status: "Accepted" },
        });

        const updatedApp = await tx.ideaApplication.update({
          where: { id: applicationId },
          data: {
            status: IdeaApplicationStatus.Accepted,
            negotiationStatus: "Agreed",
            agreedAmount: finalAgreedAmount,
            decidedAt: new Date(),
          },
        });

        // Add or update participant
        const participant = await tx.ideaParticipant.upsert({
          where: {
            ideaId_userId: {
              ideaId: id,
              userId: application.applicantId,
            },
          },
          create: {
            ideaId: id,
            roleId: application.roleId,
            userId: application.applicantId,
            joinedVia: IdeaJoinSource.Application,
            status: IdeaParticipantStatus.Active,
          },
          update: {
            roleId: application.roleId,
            joinedVia: IdeaJoinSource.Application,
            status: IdeaParticipantStatus.Active,
          },
        });

        return { updatedApp, participant };
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.ApplicationAccepted, {
        applicationId,
        applicantId: application.applicantId,
        roleTitle: application.role.title,
      });

      await logIdeaActivity(id, application.applicantId, IdeaActivityAction.ParticipantJoined, {
        roleId: application.roleId,
        roleTitle: application.role.title,
      });

      await notifyIdeaUser({
        recipientId: application.applicantId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaApplicationAccepted,
      });

      return apiSuccess({
        application: result.updatedApp,
        participant: result.participant,
      });
    } else {
      // Reject application
      const updatedApp = await prisma.ideaApplication.update({
        where: { id: applicationId },
        data: {
          status: IdeaApplicationStatus.Rejected,
          decidedAt: new Date(),
        },
      });

      await logIdeaActivity(id, user.id, IdeaActivityAction.ApplicationRejected, {
        applicationId,
        applicantId: application.applicantId,
        roleTitle: application.role.title,
      });

      await notifyIdeaUser({
        recipientId: application.applicantId,
        actorId: user.id,
        ideaId: id,
        type: NotificationType.IdeaApplicationRejected,
      });

      return apiSuccess({ application: updatedApp });
    }
  } catch (err) {
    return handleApiError(err);
  }
}
