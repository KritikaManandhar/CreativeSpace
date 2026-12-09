import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ApplyIdeaSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, notifyIdeaUser } from "@/lib/ideas";
import {
  IdeaActivityAction,
  IdeaApplicationStatus,
  IdeaNegotiationStatus,
  IdeaParticipantStatus,
  IdeaStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id]/applications - List applications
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

    const { searchParams } = new URL(req.url);
    const roleId = searchParams.get("roleId");
    const status = searchParams.get("status") as IdeaApplicationStatus | null;

    const isOwner = idea.ownerId === user.id;

    const where: Prisma.IdeaApplicationWhereInput = {
      ideaId: id,
    };

    if (!isOwner) {
      // Non-owner can only see their own applications
      where.applicantId = user.id;
    } else {
      if (roleId) where.roleId = roleId;
      if (status) where.status = status;
    }

    const applications = await prisma.ideaApplication.findMany({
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
        applicant: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            disciplines: true,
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
      orderBy: { createdAt: "desc" },
    });

    return apiSuccess(
      applications.map((app) => ({
        id: app.id,
        roleId: app.roleId,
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
        proposals: app.proposals.map((p) => ({
          id: p.id,
          amount: Number(p.amount),
          explanation: p.explanation,
          status: p.status,
          createdAt: p.createdAt,
          proposer: p.proposer,
        })),
      }))
    );
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas/[id]/applications - Apply for a role
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to apply", 401);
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

    // Owner cannot apply to their own idea
    if (idea.ownerId === user.id) {
      return apiError("INVALID_OPERATION", "You cannot apply to your own idea", 400);
    }

    // Must be in Recruiting status to accept applications
    if (idea.status !== IdeaStatus.Recruiting) {
      return apiError(
        "INVALID_OPERATION",
        `Applications are only accepted when the idea is Recruiting. Current status: ${idea.status}`,
        400
      );
    }

    const body = await req.json();
    const validated = ApplyIdeaSchema.parse(body);

    // Verify role belongs to this idea
    const targetRole = idea.roles.find((r) => r.id === validated.roleId);
    if (!targetRole) {
      return apiError("NOT_FOUND", "Selected role not found in this idea", 404);
    }

    // Prevent applications when the role has already filled its required capacity
    const activeRoleParticipantsCount = await prisma.ideaParticipant.count({
      where: {
        ideaId: id,
        roleId: targetRole.id,
        status: IdeaParticipantStatus.Active,
      },
    });

    if (activeRoleParticipantsCount >= targetRole.quantityNeeded) {
      return apiError(
        "ROLE_FILLED",
        "This role has already been filled by the required number of accepted applicants",
        400
      );
    }

    // Check if user is already an active participant
    const existingParticipant = await prisma.ideaParticipant.findUnique({
      where: {
        ideaId_userId: {
          ideaId: id,
          userId: user.id,
        },
      },
    });

    if (existingParticipant && existingParticipant.status === IdeaParticipantStatus.Active) {
      return apiError(
        "ALREADY_PARTICIPANT",
        "You are already an accepted participant in this idea",
        400
      );
    }

    // Check for existing pending application for this role
    const existingApp = await prisma.ideaApplication.findFirst({
      where: {
        ideaId: id,
        roleId: validated.roleId,
        applicantId: user.id,
        status: IdeaApplicationStatus.Pending,
      },
    });

    if (existingApp) {
      return apiError(
        "DUPLICATE_APPLICATION",
        "You already have a pending application for this role",
        400
      );
    }

    // Determine initial negotiation state
    let initialNegotiationStatus: IdeaNegotiationStatus = IdeaNegotiationStatus.Pending;
    let initialAgreedAmount: Prisma.Decimal | null = null;
    let hasAlternativeProposal = false;

    if (validated.proposedAmount != null && validated.proposedAmount > 0) {
      // Situation B: Proposes alternative amount
      hasAlternativeProposal = true;
      initialNegotiationStatus = IdeaNegotiationStatus.Pending;
    } else if (validated.agreedToRoleTerms) {
      // Situation A: Agrees with owner's proposed terms
      if (targetRole.compensationType === "Fixed" && targetRole.compensationAmount) {
        initialAgreedAmount = targetRole.compensationAmount;
        initialNegotiationStatus = IdeaNegotiationStatus.Agreed;
      } else if (targetRole.compensationType === "Unpaid") {
        initialAgreedAmount = new Prisma.Decimal(0);
        initialNegotiationStatus = IdeaNegotiationStatus.Agreed;
      }
    }

    // Create application in transaction with proposal if applicable
    const application = await prisma.$transaction(async (tx) => {
      const app = await tx.ideaApplication.create({
        data: {
          ideaId: id,
          roleId: validated.roleId,
          applicantId: user.id,
          message: validated.message,
          skillsAndExperience: validated.skillsAndExperience || null,
          contribution: validated.contribution || null,
          proposedAmount: validated.proposedAmount != null ? new Prisma.Decimal(validated.proposedAmount) : null,
          proposedExplanation: validated.proposedExplanation || null,
          agreedAmount: initialAgreedAmount,
          negotiationStatus: initialNegotiationStatus,
          status: IdeaApplicationStatus.Pending,
        },
        include: {
          role: {
            select: { title: true },
          },
        },
      });

      if (hasAlternativeProposal && validated.proposedAmount != null) {
        await tx.ideaCompensationProposal.create({
          data: {
            applicationId: app.id,
            proposerId: user.id,
            amount: new Prisma.Decimal(validated.proposedAmount),
            explanation: validated.proposedExplanation || "Proposed alternative compensation",
            status: "Pending",
          },
        });
      }

      return app;
    });

    // Log activity
    await logIdeaActivity(id, user.id, IdeaActivityAction.ApplicationSubmitted, {
      applicationId: application.id,
      roleTitle: application.role.title,
      proposedAmount: validated.proposedAmount ?? null,
      negotiationStatus: initialNegotiationStatus,
    });

    // Notify Idea owner
    await notifyIdeaUser({
      recipientId: idea.ownerId,
      actorId: user.id,
      ideaId: id,
      type: NotificationType.IdeaApplicationReceived,
    });

    return apiSuccess(
      {
        ...application,
        proposedAmount: application.proposedAmount ? Number(application.proposedAmount) : null,
        agreedAmount: application.agreedAmount ? Number(application.agreedAmount) : null,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
