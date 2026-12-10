import { NextRequest } from "next/server";
import {
  PromotionPaymentStatus,
  PromotionPlacement,
  PromotionStatus,
  PromotionTargetType,
  PromotionType,
} from "@prisma/client";
import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";
import {
  ensureDefaultPromotionPackages,
  evaluatePromotionEligibility,
  mapTargetTypeToPromotionType,
  syncExpiredPromotions,
} from "@/lib/promotions";

export const dynamic = "force-dynamic";

const CreatePromotionSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(120),
  description: z.string().max(500).optional().nullable(),
  code: z.string().max(40).optional().nullable(),
  type: z.nativeEnum(PromotionType).default(PromotionType.PlatformBanner),
  status: z.nativeEnum(PromotionStatus).default(PromotionStatus.Active),
  targetScope: z.string().min(2).max(100).default("All Creators"),
  placement: z.string().min(2).max(100).default("Home & Explore"),
  placementScope: z.nativeEnum(PromotionPlacement).default(PromotionPlacement.HomeAndExplore),
  discountPct: z.number().int().min(0).max(100).optional().nullable(),
  packageId: z.string().optional().nullable(),
  targetType: z.nativeEnum(PromotionTargetType).optional().nullable(),
  targetId: z.string().optional().nullable(),
  creatorId: z.string().optional().nullable(),
  durationDays: z.number().int().min(1).max(365).optional(),
  priorityScore: z.number().int().min(1).max(500).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional().nullable(),
});

function formatPlacementText(scope: PromotionPlacement): string {
  switch (scope) {
    case PromotionPlacement.Home:
      return "Home Page";
    case PromotionPlacement.Explore:
      return "Explore Page";
    case PromotionPlacement.HomeAndExplore:
      return "Home & Explore";
  }
}

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    await Promise.all([ensureDefaultPromotionPackages(), syncExpiredPromotions()]);

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as PromotionStatus | null;
    const targetTypeParam = searchParams.get("targetType") as PromotionTargetType | null;
    const search = searchParams.get("q")?.trim().toLowerCase() || "";

    const [allPromotions, packages, payments] = await Promise.all([
      prisma.promotion.findMany({
        include: {
          createdBy: {
            select: { id: true, username: true, displayName: true },
          },
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
              avatarUrl: true,
              isSuspended: true,
            },
          },
          reviewedBy: {
            select: { id: true, username: true, displayName: true },
          },
          package: {
            select: {
              id: true,
              slug: true,
              name: true,
              priceNpr: true,
              durationDays: true,
              priorityWeight: true,
              defaultPlacement: true,
              badgeLabel: true,
            },
          },
          payments: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: [{ priorityScore: "desc" }, { createdAt: "desc" }],
      }),
      prisma.promotionPackage.findMany({
        include: {
          _count: {
            select: { promotions: true, payments: true },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { priceNpr: "asc" }],
      }),
      prisma.promotionPayment.findMany({
        include: {
          payer: {
            select: { id: true, username: true, displayName: true, email: true },
          },
          package: {
            select: { id: true, name: true, priceNpr: true, durationDays: true },
          },
          promotion: {
            select: {
              id: true,
              title: true,
              status: true,
              targetType: true,
              targetId: true,
              targetTitle: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const enrichedPromotions = await Promise.all(
      allPromotions.map(async (promo) => {
        const latestPayment = promo.payments[0] ?? null;
        const eligibility = await evaluatePromotionEligibility({
          targetType: promo.targetType,
          targetId: promo.targetId,
          creatorId: promo.creatorId ?? promo.createdById,
          latestPaymentStatus: latestPayment ? latestPayment.status : undefined,
        });

        const nowMs = Date.now();
        const endsAtMs = promo.endsAt ? new Date(promo.endsAt).getTime() : null;
        const remainingMs = endsAtMs ? endsAtMs - nowMs : null;

        return {
          ...promo,
          latestPayment,
          eligibility,
          remainingHours:
            remainingMs !== null ? Math.round(remainingMs / (1000 * 60 * 60)) : null,
          ctr:
            promo.impressions > 0
              ? Number(((promo.clicks / promo.impressions) * 100).toFixed(2))
              : 0,
        };
      })
    );

    const filteredPromotions = enrichedPromotions.filter((promo) => {
      if (statusParam && promo.status !== statusParam) return false;
      if (targetTypeParam && promo.targetType !== targetTypeParam) return false;
      if (search) {
        const haystack = [
          promo.title,
          promo.targetTitle,
          promo.creator?.displayName,
          promo.creator?.username,
          promo.package?.name,
          promo.code,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

    const totalImpressions = allPromotions.reduce((s, p) => s + p.impressions, 0);
    const totalClicks = allPromotions.reduce((s, p) => s + p.clicks, 0);
    const totalRedemptions = allPromotions.reduce((s, p) => s + p.redemptions, 0);
    const completedPayments = payments.filter(
      (p) => p.status === PromotionPaymentStatus.Completed
    );
    const totalRevenueNpr = completedPayments.reduce((s, p) => s + p.amountNpr, 0);

    const contentBreakdown = (
      [PromotionTargetType.Project, PromotionTargetType.Idea, PromotionTargetType.Service] as const
    ).map((typeKey) => {
      const items = allPromotions.filter((p) => p.targetType === typeKey);
      const impressions = items.reduce((s, p) => s + p.impressions, 0);
      const clicks = items.reduce((s, p) => s + p.clicks, 0);
      return {
        targetType: typeKey,
        total: items.length,
        active: items.filter((p) => p.status === PromotionStatus.Active).length,
        pending: items.filter((p) => p.status === PromotionStatus.Pending).length,
        impressions,
        clicks,
        ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
      };
    });

    return apiSuccess({
      summary: {
        totalPromotions: allPromotions.length,
        activePromotions: allPromotions.filter((p) => p.status === PromotionStatus.Active).length,
        pendingPromotions: allPromotions.filter((p) => p.status === PromotionStatus.Pending).length,
        expiredPromotions: allPromotions.filter(
          (p) => p.status === PromotionStatus.Expired || p.status === PromotionStatus.Ended
        ).length,
        rejectedPromotions: allPromotions.filter((p) => p.status === PromotionStatus.Rejected)
          .length,
        totalImpressions,
        totalClicks,
        totalRedemptions,
        averageCtr:
          totalImpressions > 0
            ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
            : 0,
        totalRevenueNpr,
        completedPaymentsCount: completedPayments.length,
        pendingPaymentsCount: payments.filter(
          (p) =>
            p.status === PromotionPaymentStatus.Pending ||
            p.status === PromotionPaymentStatus.Initiated
        ).length,
        contentBreakdown,
      },
      packages,
      promotions: filteredPromotions,
      payments,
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

    const pkg = data.packageId
      ? await prisma.promotionPackage.findUnique({ where: { id: data.packageId } })
      : null;

    const durationDays = data.durationDays ?? pkg?.durationDays ?? 7;
    const priorityScore = data.priorityScore ?? pkg?.priorityWeight ?? 15;
    const placementScope = data.placementScope ?? pkg?.defaultPlacement ?? PromotionPlacement.HomeAndExplore;
    const startsAt = data.startsAt ? new Date(data.startsAt) : new Date();
    const endsAt = data.endsAt
      ? new Date(data.endsAt)
      : new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000);

    let targetTitle: string | null = null;
    let targetHandle: string | null = null;
    if (data.targetType && data.targetId) {
      const check = await evaluatePromotionEligibility({
        targetType: data.targetType,
        targetId: data.targetId,
        creatorId: data.creatorId ?? null,
      });
      targetTitle = check.targetTitle;
      targetHandle = check.targetHandle;
    }

    const normalizedCode = data.code?.trim() ? data.code.trim().toUpperCase() : null;

    const promotion = await prisma.promotion.create({
      data: {
        title: data.title.trim(),
        description: data.description?.trim() || null,
        code: normalizedCode,
        type: data.targetType ? mapTargetTypeToPromotionType(data.targetType) : data.type,
        status: data.status,
        targetScope: data.targetScope.trim(),
        placement: formatPlacementText(placementScope),
        placementScope,
        priorityScore,
        durationDays,
        discountPct: data.discountPct ?? null,
        packageId: pkg?.id ?? null,
        targetType: data.targetType ?? null,
        targetId: data.targetId ?? null,
        targetTitle,
        targetSlugOrHandle: targetHandle,
        creatorId: data.creatorId ?? null,
        startsAt,
        endsAt,
        createdById: guard.user.id,
        reviewedById: guard.user.id,
        reviewedAt: new Date(),
        eligibilityChecked: true,
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_CREATED",
      targetType: "Promotion",
      targetId: promotion.id,
      summary: `Created promotion "${promotion.title}" (${promotion.status})`,
      metadata: {
        type: promotion.type,
        status: promotion.status,
        placementScope: promotion.placementScope,
        priorityScore: promotion.priorityScore,
      },
    });

    return apiSuccess(promotion, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
