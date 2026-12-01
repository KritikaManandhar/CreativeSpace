import { NextRequest } from "next/server";
import { BookingActor, BookingStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { BOOKING_INCLUDE, serializeBooking } from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/release
 * Creator releases a Selected booking back to PendingReview without declining it.
 */
export async function POST(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.booking.findUnique({
      where: { id: params.id },
    });

    if (!existing) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    if (existing.creatorId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "Only the service provider can release selection",
        403
      );
    }

    if (existing.status !== BookingStatus.Selected) {
      return apiError(
        "INVALID_STATE",
        "Only Selected bookings can be released back to Pending",
        409
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: BookingStatus.PendingReview,
          selectedAt: null,
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: existing.id,
          actorId: user.id,
          actorRole: BookingActor.Creator,
          action: "BOOKING_SELECTION_RELEASED",
          fromStatus: BookingStatus.Selected,
          toStatus: BookingStatus.PendingReview,
          payload: {},
        },
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
