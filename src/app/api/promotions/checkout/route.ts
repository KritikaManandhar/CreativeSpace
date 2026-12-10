import { NextRequest } from "next/server";
import {
  PromotionPaymentStatus,
  PromotionPlacement,
  PromotionStatus,
  PromotionTargetType,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { initiateKhaltiPayment } from "@/lib/khalti";
import { prisma } from "@/lib/prisma";
import {
  ensureDefaultPromotionPackages,
  evaluatePromotionEligibility,
  mapTargetTypeToPromotionType,
} from "@/lib/promotions";

const CheckoutSchema = z.object({
  packageId: z.string().min(1),
  targetType: z.nativeEnum(PromotionTargetType),
  targetId: z.string().min(1),
  placementScope: z.nativeEnum(PromotionPlacement).optional(),
  note: z.string().max(300).optional(),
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

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user?.id) {
      return apiError("UNAUTHORIZED", "Please sign in to promote your content.", 401);
    }

    await ensureDefaultPromotionPackages();

    const body = await req.json();
    const data = CheckoutSchema.parse(body);

    const pkg = await prisma.promotionPackage.findUnique({
      where: { id: data.packageId },
    });

    if (!pkg || !pkg.isActive) {
      return apiError("NOT_FOUND", "Selected promotion package is unavailable.", 404);
    }

    if (
      pkg.supportedContentTypes.length > 0 &&
      !pkg.supportedContentTypes.includes(data.targetType)
    ) {
      return apiError(
        "INVALID_TARGET_TYPE",
        `${pkg.name} does not support ${data.targetType} promotions.`,
        400
      );
    }

    const eligibility = await evaluatePromotionEligibility({
      targetType: data.targetType,
      targetId: data.targetId,
      creatorId: user.id,
    });

    if (!eligibility.eligible || !eligibility.targetTitle) {
      const reasons = eligibility.checks
        .filter((c) => !c.passed)
        .map((c) => c.detail)
        .join(" • ");
      return apiError(
        "ELIGIBILITY_FAILED",
        reasons || "This item is not eligible for promotion.",
        400
      );
    }

    // Prevent duplicate concurrent active or pending promotion for the exact same content item
    const existingActiveOrPending = await prisma.promotion.findFirst({
      where: {
        creatorId: user.id,
        targetType: data.targetType,
        targetId: data.targetId,
        status: { in: [PromotionStatus.Pending, PromotionStatus.Active] },
      },
      select: { id: true, status: true },
    });

    if (existingActiveOrPending) {
      return apiError(
        "ALREADY_PROMOTED",
        `This ${data.targetType.toLowerCase()} already has a ${existingActiveOrPending.status.toLowerCase()} promotion.`,
        409
      );
    }

    const placementScope = data.placementScope ?? pkg.defaultPlacement;
    const now = new Date();
    const expectedEndsAt = new Date(
      now.getTime() + pkg.durationDays * 24 * 60 * 60 * 1000
    );

    const purchaseOrderId = `CSP-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    const amountPaisa = pkg.priceNpr * 100;

    const promotion = await prisma.promotion.create({
      data: {
        title: `${pkg.name}: ${eligibility.targetTitle}`.slice(0, 118),
        description:
          data.note?.trim() ||
          `Promoted ${data.targetType} (${pkg.durationDays} days · ${formatPlacementText(
            placementScope
          )})`,
        type: mapTargetTypeToPromotionType(data.targetType),
        status: PromotionStatus.Draft,
        targetScope: `${data.targetType} · @${user.username}`,
        placement: formatPlacementText(placementScope),
        placementScope,
        priorityScore: pkg.priorityWeight,
        durationDays: pkg.durationDays,
        startsAt: now,
        endsAt: expectedEndsAt,
        creatorId: user.id,
        createdById: user.id,
        packageId: pkg.id,
        targetType: data.targetType,
        targetId: data.targetId,
        targetTitle: eligibility.targetTitle,
        targetSlugOrHandle: user.username,
        eligibilityChecked: true,
      },
    });

    const payment = await prisma.promotionPayment.create({
      data: {
        promotionId: promotion.id,
        payerId: user.id,
        packageId: pkg.id,
        provider: "Khalti",
        purchaseOrderId,
        amountNpr: pkg.priceNpr,
        amountPaisa,
        status: PromotionPaymentStatus.Pending,
      },
    });

    const origin =
      req.headers.get("origin") ||
      process.env.NEXTAUTH_URL ||
      "http://localhost:3000";
    const returnUrl = `${origin.replace(/\/+$/, "")}/promotions/callback?promotionId=${encodeURIComponent(
      promotion.id
    )}`;

    try {
      const khaltiRes = await initiateKhaltiPayment({
        returnUrl,
        websiteUrl: origin.replace(/\/+$/, ""),
        amountPaisa,
        purchaseOrderId,
        purchaseOrderName: `${pkg.name} (${data.targetType}) — ${eligibility.targetTitle}`,
        customerInfo: {
          name: user.displayName || user.username,
          email: user.email || undefined,
        },
      });

      const updatedPayment = await prisma.promotionPayment.update({
        where: { id: payment.id },
        data: {
          pidx: khaltiRes.pidx,
          paymentUrl: khaltiRes.payment_url,
          status: PromotionPaymentStatus.Initiated,
          rawResponse: khaltiRes.raw as any,
        },
      });

      return apiSuccess(
        {
          promotionId: promotion.id,
          paymentId: updatedPayment.id,
          pidx: khaltiRes.pidx,
          paymentUrl: khaltiRes.payment_url,
          purchaseOrderId,
          amountNpr: pkg.priceNpr,
        },
        201
      );
    } catch (khaltiErr: any) {
      await prisma.promotionPayment.update({
        where: { id: payment.id },
        data: {
          status: PromotionPaymentStatus.Failed,
          rawResponse: { error: khaltiErr?.message || "Khalti initiation error" },
        },
      });

      return apiError(
        "PAYMENT_INITIATION_FAILED",
        khaltiErr?.message || "Failed to initiate Khalti payment.",
        502
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
