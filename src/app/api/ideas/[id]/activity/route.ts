import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canUserViewIdea } from "@/lib/ideas";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id]/activity - View activity history
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    const idea = await prisma.idea.findUnique({
      where: { id },
      select: { ownerId: true, status: true },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (!canUserViewIdea(idea, user?.id)) {
      return apiError("FORBIDDEN", "Draft ideas are private to the creator", 403);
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
