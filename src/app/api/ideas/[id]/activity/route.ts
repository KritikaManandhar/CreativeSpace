import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canUserAccessIdeaMessaging } from "@/lib/ideas";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id]/activity - View activity history
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const idea = await prisma.idea.findUnique({
      where: { id },
      select: { ownerId: true, status: true },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    // DEC-018 / IDEA-009: Public Idea pages must never expose internal collaboration activity.
    const { canAccess } = await canUserAccessIdeaMessaging(id, user.id);
    if (!canAccess) {
      return apiError(
        "FORBIDDEN",
        "Internal collaboration activity is accessible only to the Idea owner and accepted collaborators",
        403
      );
    }

    const activityLogs = await prisma.ideaActivityLog.findMany({
      where: { ideaId: id },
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
      take: 50,
    });

    return apiSuccess(activityLogs);
  } catch (err) {
    return handleApiError(err);
  }
}
