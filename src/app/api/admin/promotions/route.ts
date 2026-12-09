import { NextRequest } from "next/server";
import { PromotionStatus, PromotionType } from "@prisma/client";
import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const CreatePromotionSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(120),
  description: z.string().max(500).optional(),
  code: z.string().max(40).optional().nullable(),
  type: z.nativeEnum(PromotionType).default(PromotionType.PlatformBanner),
  status: z.nativeEnum(PromotionStatus).default(PromotionStatus.Active),
  targetScope: z.string().min(2).max(100).default("All Creators"),
  placement: z.string().min(2).max(100).default("Explore & Feed"),
  discountPct: z.number().int().min(0).max(100).optional().nullable(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as PromotionStatus | null;

    const promotions = await prisma.promotion.findMany({
      where: statusParam ? { status: statusParam } : undefined,
      include: {
        createdBy: {
          select: { id: true, username: true, displayName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const activeCount = promotions.filter((p) => p.status === PromotionStatus.Active).length;

    return apiSuccess({
      summary: {
        totalPromotions: promotions.length,
        activePromotions: activeCount,
        totalImpressions: promotions.reduce((sum, p) => sum + p.impressions, 0),
        totalClicks: promotions.reduce((sum, p) => sum + p.clicks, 0),
        totalRedemptions: promotions.reduce((sum, p) => sum + p.redemptions, 0),
      },
      promotions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const body = await req.json();
    const data = CreatePromotionSchema.parse(body);

    const normalizedCode = data.code?.trim() ? data.code.trim().toUpperCase() : null;

    const promotion = await prisma.promotion.create({
      data: {
        title: data.title.trim(),
        description: data.description?.trim() || null,
        code: normalizedCode,
        type: data.type,
        status: data.status,
        targetScope: data.targetScope.trim(),
        placement: data.placement.trim(),
        discountPct: data.discountPct ?? null,
        startsAt: data.startsAt ? new Date(data.startsAt) : new Date(),
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        createdById: guard.user.id,
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_CREATED",
      targetType: "Promotion",
      targetId: promotion.id,
      summary: `Created promotion "${promotion.title}" (${promotion.status})`,
      metadata: { type: promotion.type, status: promotion.status, code: promotion.code },
    });

    return apiSuccess(promotion, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
