import { NextRequest } from "next/server";
import { getCurrentUser, isAuthoritativeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { createModerationReport } from "@/lib/report-service";
import { ReportStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

// GET /api/admin/reports - List moderation reports (Admin only)
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || !isAuthoritativeAdmin(user)) {
      return apiError("FORBIDDEN", "Administrative privileges required", 403);
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as ReportStatus | null;

    const reports = await prisma.report.findMany({
      where: statusParam ? { status: statusParam } : {},
      include: {
        reporter: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return apiSuccess(reports);
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/admin/reports - Submit a report (any authenticated user)
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = await req.json();
    const result = await createModerationReport(user.id, body);
    if ("error" in result && result.error) {
      return result.error;
    }

    return apiSuccess(result.report, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
