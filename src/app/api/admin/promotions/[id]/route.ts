import { NextRequest } from "next/server";
import { PromotionPlacement, PromotionStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";
import { evaluatePromotionEligibility } from "@/lib/promotions";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const UpdatePromotionSchema = z.object({
  action: z
    .enum(["approve", "reject", "pause", "resume", "expire", "update"])
    .optional(),
  status: z.nativeEnum(PromotionStatus).optional(),
  title: z.string().min(3).max(120).optional(),
  description: z.string().max(500).optional().nullable(),
  placement: z.string().min(2).max(100).optional(),
  placementScope: z.nativeEnum(PromotionPlacement).optional(),
  priorityScore: z.number().int().min(1).max(500).optional(),
  isFeaturedPlacement: z.boolean().optional(),
  targetScope: z.string().min(2).max(100).optional(),
  endsAt: z.string().optional().nullable(),
  rejectionReason: z.string().max(500).optional().nullable(),
  eligibilityNotes: z.string().max(500).optional().nullable(),
});

function formatPlacementLabel(scope: PromotionPlacement): string {
  switch (scope) {
    case PromotionPlacement.Home:
      return "Home Page";
    case PromotionPlacement.Explore:
      return "Explore Page";
    case PromotionPlacement.HomeAndExplore:
      return "Home & Explore";
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { id } = await params;
    const body = await req.json();
    const parsed = UpdatePromotionSchema.parse(body);

    const existing = await prisma.promotion.findUnique({
      where: { id },
      include: {
        package: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion not found", 404);
    }

    const now = new Date();
    let nextStatus = parsed.status;
    let startsAtUpdate: Date | undefined;
    let endsAtUpdate: Date | null | undefined =
      parsed.endsAt !== undefined ? (parsed.endsAt ? new Date(parsed.endsAt) : null) : undefined;
    let reviewedAtUpdate: Date | undefined;
    let reviewedByIdUpdate: string | undefined;
    let rejectionReasonUpdate: string | null | undefined = parsed.rejectionReason;
    let eligibilityCheckedUpdate: boolean | undefined;

    if (parsed.action === "approve") {
      const eligibility = await evaluatePromotionEligibility({
        targetType: existing.targetType,
        targetId: existing.targetId,
        creatorId: existing.creatorId ?? existing.createdById,
        latestPaymentStatus: existing.payments[0]?.status,
      });

      if (!eligibility.eligible) {
        const failedReasons = eligibility.checks
          .filter((c) => !c.passed)
          .map((c) => c.detail)
          .join("; ");
        return apiError(
          "ELIGIBILITY_FAILED",
          `Promotion failed eligibility checks: ${failedReasons}`,
          400
        );
      }

      const durationDays = existing.durationDays || existing.package?.durationDays || 7;
      nextStatus = PromotionStatus.Active;
      startsAtUpdate = now;
      endsAtUpdate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
      reviewedAtUpdate = now;
      reviewedByIdUpdate = guard.user.id;
      rejectionReasonUpdate = null;
      eligibilityCheckedUpdate = true;
    } else if (parsed.action === "reject") {
      nextStatus = PromotionStatus.Rejected;
      reviewedAtUpdate = now;
      reviewedByIdUpdate = guard.user.id;
      rejectionReasonUpdate =
        parsed.rejectionReason?.trim() || "Rejected during administrative eligibility review.";
      eligibilityCheckedUpdate = true;
    } else if (parsed.action === "pause") {
      nextStatus = PromotionStatus.Paused;
    } else if (parsed.action === "resume") {
      nextStatus = PromotionStatus.Active;
    } else if (parsed.action === "expire") {
      nextStatus = PromotionStatus.Expired;
      endsAtUpdate = now;
    }

    const updated = await prisma.promotion.update({
      where: { id },
      data: {
        ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        ...(parsed.title !== undefined ? { title: parsed.title.trim() } : {}),
        ...(parsed.description !== undefined
          ? { description: parsed.description?.trim() || null }
          : {}),
        ...(parsed.placementScope !== undefined
          ? {
              placementScope: parsed.placementScope,
              placement: formatPlacementLabel(parsed.placementScope),
            }
          : parsed.placement !== undefined
          ? { placement: parsed.placement.trim() }
          : {}),
        ...(parsed.priorityScore !== undefined ? { priorityScore: parsed.priorityScore } : {}),
        ...(parsed.isFeaturedPlacement !== undefined
          ? { isFeaturedPlacement: parsed.isFeaturedPlacement }
          : {}),
        ...(parsed.targetScope !== undefined ? { targetScope: parsed.targetScope.trim() } : {}),
        ...(startsAtUpdate !== undefined ? { startsAt: startsAtUpdate } : {}),
        ...(endsAtUpdate !== undefined ? { endsAt: endsAtUpdate } : {}),
        ...(reviewedAtUpdate !== undefined ? { reviewedAt: reviewedAtUpdate } : {}),
        ...(reviewedByIdUpdate !== undefined ? { reviewedById: reviewedByIdUpdate } : {}),
        ...(rejectionReasonUpdate !== undefined
          ? { rejectionReason: rejectionReasonUpdate?.trim() || null }
          : {}),
        ...(parsed.eligibilityNotes !== undefined
          ? { eligibilityNotes: parsed.eligibilityNotes?.trim() || null }
          : {}),
        ...(eligibilityCheckedUpdate !== undefined
          ? { eligibilityChecked: eligibilityCheckedUpdate }
          : {}),
      },
    });

    const auditAction =
      parsed.action === "approve"
        ? "PROMOTION_APPROVED"
        : parsed.action === "reject"
        ? "PROMOTION_REJECTED"
        : parsed.action === "expire"
        ? "PROMOTION_EXPIRED"
        : nextStatus
        ? "PROMOTION_STATUS_UPDATED"
        : "PROMOTION_UPDATED";

    await logAdminActivity({
      adminId: guard.user.id,
      action: auditAction,
      targetType: "Promotion",
      targetId: updated.id,
      summary: `${auditAction.replace(/_/g, " ")} for "${updated.title}" (${updated.status})`,
      metadata: {
        previousStatus: existing.status,
        nextStatus: updated.status,
        placementScope: updated.placementScope,
        priorityScore: updated.priorityScore,
        rejectionReason: updated.rejectionReason,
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
    const existing = await prisma.promotion.findUnique({ where: { id } });
    if (!existing) {
      return apiError("NOT_FOUND", "Promotion not found", 404);
    }

    await prisma.promotion.delete({ where: { id } });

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
