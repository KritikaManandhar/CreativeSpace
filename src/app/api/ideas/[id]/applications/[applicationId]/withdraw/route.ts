import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity } from "@/lib/ideas";
import { IdeaActivityAction, IdeaApplicationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; applicationId: string }>;
}

// POST /api/ideas/[id]/applications/[applicationId]/withdraw - Applicant withdraws pending application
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
        role: { select: { title: true } },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    // Only the applicant can withdraw their own application
    if (application.applicantId !== user.id) {
      return apiError("FORBIDDEN", "You can only withdraw your own application", 403);
    }

    if (application.status !== IdeaApplicationStatus.Pending) {
      return apiError(
        "INVALID_OPERATION",
        `Only pending applications can be withdrawn. Current status: ${application.status}`,
        400
      );
    }

    const updated = await prisma.ideaApplication.update({
      where: { id: applicationId },
      data: {
        status: IdeaApplicationStatus.Withdrawn,
        decidedAt: new Date(),
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.ApplicationWithdrawn, {
      applicationId,
      roleTitle: application.role.title,
    });

    return apiSuccess({ application: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
