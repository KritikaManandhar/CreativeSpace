import { NextRequest } from "next/server";
import { getCurrentUser, isAuthoritativeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logAdminActivity } from "@/lib/admin-server";
import { ReportStatus } from "@prisma/client";
import { z } from "zod";

interface RouteParams {
  params: {
    id: string;
  };
}

const UpdateReportSchema = z.object({
  status: z.nativeEnum(ReportStatus),
  resolutionNote: z.string().max(1000).optional(),
});

// PATCH /api/admin/reports/[id] - Resolve or dismiss a moderation report
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user || !isAuthoritativeAdmin(user)) {
      return apiError("FORBIDDEN", "Administrative privileges required", 403);
    }

    const reportId = params.id;
    const body = await req.json();
    const { status, resolutionNote } = UpdateReportSchema.parse(body);

    const report = await prisma.report.findUnique({
      where: { id: reportId },
    });

    if (!report) {
      return apiError("NOT_FOUND", "Report not found", 404);
    }

    const updateData: Record<string, any> = { status };
    if (resolutionNote !== undefined) {
      updateData.resolutionNote = resolutionNote.trim() || null;
    }
    if (status !== ReportStatus.Open) {
      updateData.resolvedById = user.id;
      updateData.resolvedAt = new Date();
    }

    const updated = await prisma.report.update({
      where: { id: reportId },
      data: updateData,
    });

    await logAdminActivity({
      adminId: user.id,
      action: `REPORT_${status.toUpperCase()}`,
      targetType: report.targetType,
      targetId: report.targetId,
      summary: `Marked moderation report (${report.targetType}) as ${status}`,
      metadata: { reportId: report.id, resolutionNote: resolutionNote ?? null },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
