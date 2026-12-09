import { NextRequest } from "next/server";
import { PromotionStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: { id: string };
}

const UpdatePromotionSchema = z.object({
  status: z.nativeEnum(PromotionStatus).optional(),
  title: z.string().min(3).max(120).optional(),
  description: z.string().max(500).optional().nullable(),
  placement: z.string().min(2).max(100).optional(),
  targetScope: z.string().min(2).max(100).optional(),
});

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const body = await req.json();
    const parsed = UpdatePromotionSchema.parse(body);

    const existing = await prisma.promotion.findUnique({ where: { id: params.id } });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion not found", 404);
    }

    const updated = await prisma.promotion.update({
      where: { id: params.id },
      data: {
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.title !== undefined ? { title: parsed.title.trim() } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description?.trim() || null } : {}),
        ...(parsed.placement !== undefined ? { placement: parsed.placement.trim() } : {}),
        ...(parsed.targetScope !== undefined ? { targetScope: parsed.targetScope.trim() } : {}),
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: parsed.status ? "PROMOTION_STATUS_UPDATED" : "PROMOTION_UPDATED",
      targetType: "Promotion",
      targetId: updated.id,
      summary: `Updated promotion "${updated.title}" (${updated.status})`,
      metadata: { previousStatus: existing.status, nextStatus: updated.status },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const existing = await prisma.promotion.findUnique({ where: { id: params.id } });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion not found", 404);
    }

    await prisma.promotion.delete({ where: { id: params.id } });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_DELETED",
      targetType: "Promotion",
      targetId: existing.id,
      summary: `Removed promotion "${existing.title}"`,
    });

    return apiSuccess({ deleted: true, id: existing.id });
  } catch (error) {
    return handleApiError(error);
  }
}
