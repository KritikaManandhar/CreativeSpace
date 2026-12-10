import { NextRequest } from "next/server";
import { PromotionPaymentStatus, PromotionStatus } from "@prisma/client";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { lookupKhaltiPayment } from "@/lib/khalti";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: Promise<{ id: string }>;
}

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
    case "Pending":
    case "Initiated":
    default:
      return PromotionPaymentStatus.Pending;
  }
}

export async function POST(_req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { id } = await params;
    const payment = await prisma.promotionPayment.findUnique({
      where: { id },
      include: {
        promotion: {
          select: { id: true, title: true, status: true },
        },
      },
    });

    if (!payment) {
      return apiError("NOT_FOUND", "Promotion payment record not found", 404);
    }

    if (!payment.pidx) {
      return apiError(
        "MISSING_PIDX",
        "This payment record has no Khalti pidx yet.",
        400
      );
    }

    const lookup = await lookupKhaltiPayment(payment.pidx);
    const mappedStatus = mapKhaltiStatus(lookup.status);
    const amountMatches = lookup.total_amount >= payment.amountPaisa;
    const verifiedStatus =
      mappedStatus === PromotionPaymentStatus.Completed && amountMatches
        ? PromotionPaymentStatus.Completed
        : mappedStatus === PromotionPaymentStatus.Completed && !amountMatches
        ? PromotionPaymentStatus.Failed
        : mappedStatus;

    const updatedPayment = await prisma.promotionPayment.update({
      where: { id: payment.id },
      data: {
        status: verifiedStatus,
        transactionId: lookup.transaction_id ?? payment.transactionId,
        verifiedByAdminId: guard.user.id,
        verifiedAt: new Date(),
        rawResponse: lookup.raw as any,
      },
    });

    // If the promotion was still waiting in Draft after initiation and Khalti confirms Completed, move to Pending review
    if (
      verifiedStatus === PromotionPaymentStatus.Completed &&
      payment.promotion?.status === PromotionStatus.Draft
    ) {
      await prisma.promotion.update({
        where: { id: payment.promotionId },
        data: { status: PromotionStatus.Pending },
      });
    }

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_PAYMENT_VERIFIED",
      targetType: "PromotionPayment",
      targetId: updatedPayment.id,
      summary: `Verified Khalti payment ${payment.purchaseOrderId}: ${lookup.status} (${verifiedStatus})`,
      metadata: {
        pidx: payment.pidx,
        khaltiStatus: lookup.status,
        transactionId: lookup.transaction_id,
        totalAmount: lookup.total_amount,
        expectedPaisa: payment.amountPaisa,
      },
    });

    return apiSuccess({
      payment: updatedPayment,
      lookup,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
