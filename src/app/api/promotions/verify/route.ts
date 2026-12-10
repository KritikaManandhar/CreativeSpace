import { NextRequest } from "next/server";
import { PromotionPaymentStatus, PromotionStatus } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { lookupKhaltiPayment } from "@/lib/khalti";
import { prisma } from "@/lib/prisma";

const VerifySchema = z.object({
  pidx: z.string().min(4),
});

function mapKhaltiStatus(status: string): PromotionPaymentStatus {
  switch (status) {
    case "Completed":
      return PromotionPaymentStatus.Completed;
    case "Expired":
      return PromotionPaymentStatus.Expired;
    case "Refunded":
    case "Partially Refunded":
      return PromotionPaymentStatus.Refunded;
    case "User canceled":
      return PromotionPaymentStatus.Failed;
    default:
      return PromotionPaymentStatus.Pending;
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user?.id) {
      return apiError("UNAUTHORIZED", "Sign in required to verify payment.", 401);
    }

    const body = await req.json();
    const { pidx } = VerifySchema.parse(body);

    const payment = await prisma.promotionPayment.findUnique({
      where: { pidx },
      include: {
        promotion: {
          include: {
            package: true,
          },
        },
      },
    });

    if (!payment) {
      return apiError("NOT_FOUND", "Payment transaction not found.", 404);
    }

    if (payment.payerId && payment.payerId !== user.id && !user.isAdmin) {
      return apiError("FORBIDDEN", "Not authorized to verify this payment.", 403);
    }

    const lookup = await lookupKhaltiPayment(pidx);
    const mapped = mapKhaltiStatus(lookup.status);
    const validAmount = lookup.total_amount >= payment.amountPaisa;
    const nextPaymentStatus =
      mapped === PromotionPaymentStatus.Completed && validAmount
        ? PromotionPaymentStatus.Completed
        : mapped === PromotionPaymentStatus.Completed && !validAmount
        ? PromotionPaymentStatus.Failed
        : mapped;

    const updatedPayment = await prisma.promotionPayment.update({
      where: { id: payment.id },
      data: {
        status: nextPaymentStatus,
        transactionId: lookup.transaction_id ?? payment.transactionId,
        verifiedAt: new Date(),
        rawResponse: lookup.raw as any,
      },
    });

    let updatedPromotion = payment.promotion;
    if (
      nextPaymentStatus === PromotionPaymentStatus.Completed &&
      (payment.promotion.status === PromotionStatus.Draft ||
        payment.promotion.status === PromotionStatus.Pending)
    ) {
      const now = new Date();
      const durationDays =
        payment.promotion.durationDays ||
        payment.promotion.package?.durationDays ||
        7;
      const endsAt = new Date(
        now.getTime() + durationDays * 24 * 60 * 60 * 1000
      );

      updatedPromotion = await prisma.promotion.update({
        where: { id: payment.promotionId },
        data: {
          status: PromotionStatus.Active,
          startsAt: now,
          endsAt,
          eligibilityChecked: true,
        },
        include: { package: true },
      });
    }

    return apiSuccess({
      payment: updatedPayment,
      promotion: updatedPromotion,
      khaltiStatus: lookup.status,
      completed: nextPaymentStatus === PromotionPaymentStatus.Completed,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
