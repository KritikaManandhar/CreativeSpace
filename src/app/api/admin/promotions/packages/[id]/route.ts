import { NextRequest } from "next/server";
import { PromotionPlacement, PromotionTargetType } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const UpdatePackageSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  tagline: z.string().max(160).optional().nullable(),
  description: z.string().max(600).optional().nullable(),
  priceNpr: z.number().int().min(10).max(500000).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  priorityWeight: z.number().int().min(1).max(500).optional(),
  defaultPlacement: z.nativeEnum(PromotionPlacement).optional(),
  supportedContentTypes: z.array(z.nativeEnum(PromotionTargetType)).min(1).optional(),
  badgeLabel: z.string().min(2).max(40).optional(),
  features: z.array(z.string().max(140)).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { id } = await params;
    const body = await req.json();
    const data = UpdatePackageSchema.parse(body);

    const existing = await prisma.promotionPackage.findUnique({ where: { id } });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion package not found", 404);
    }

    const updated = await prisma.promotionPackage.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.tagline !== undefined ? { tagline: data.tagline?.trim() || null } : {}),
        ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
        ...(data.priceNpr !== undefined ? { priceNpr: data.priceNpr } : {}),
        ...(data.durationDays !== undefined ? { durationDays: data.durationDays } : {}),
        ...(data.priorityWeight !== undefined ? { priorityWeight: data.priorityWeight } : {}),
        ...(data.defaultPlacement !== undefined ? { defaultPlacement: data.defaultPlacement } : {}),
        ...(data.supportedContentTypes !== undefined
          ? { supportedContentTypes: data.supportedContentTypes }
          : {}),
        ...(data.badgeLabel !== undefined ? { badgeLabel: data.badgeLabel.trim() } : {}),
        ...(data.features !== undefined
          ? { features: data.features.map((f) => f.trim()).filter(Boolean) }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_PACKAGE_UPDATED",
      targetType: "PromotionPackage",
      targetId: updated.id,
      summary: `Updated package "${updated.name}" (NPR ${updated.priceNpr}, ${updated.durationDays}d, priority +${updated.priorityWeight})`,
      metadata: {
        priceNpr: updated.priceNpr,
        durationDays: updated.durationDays,
        priorityWeight: updated.priorityWeight,
        defaultPlacement: updated.defaultPlacement,
        isActive: updated.isActive,
      },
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

    const { id } = await params;
    const existing = await prisma.promotionPackage.findUnique({
      where: { id },
      include: { _count: { select: { promotions: true } } },
    });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion package not found", 404);
    }

    if (existing._count.promotions > 0) {
      const deactivated = await prisma.promotionPackage.update({
        where: { id },
        data: { isActive: false },
      });
      await logAdminActivity({
        adminId: guard.user.id,
        action: "PROMOTION_PACKAGE_DEACTIVATED",
        targetType: "PromotionPackage",
        targetId: id,
        summary: `Deactivated promotion package "${existing.name}" (has existing campaigns)`,
      });
      return apiSuccess({ archived: true, package: deactivated });
    }

    await prisma.promotionPackage.delete({ where: { id } });
    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_PACKAGE_DELETED",
      targetType: "PromotionPackage",
      targetId: id,
      summary: `Deleted promotion package "${existing.name}"`,
    });

    return apiSuccess({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
