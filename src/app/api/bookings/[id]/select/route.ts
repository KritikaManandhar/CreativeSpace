import { NextRequest } from "next/server";
import { BookingActor, BookingStatus, NotificationType } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import {
  BOOKING_INCLUDE,
  createBookingNotification,
  serializeBooking,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/select
 * Creator selects one Pending request to proceed with:
 * - Transitions booking to `Selected`
 * - Unlocks private 1-on-1 messaging between creator and this selected client
 * - Does NOT reserve the slot yet
 * - Does NOT reject competing Pending requests
 */
export async function POST(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.booking.findUnique({
      where: { id: params.id },
      include: { service: true },
    });

    if (!existing) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    if (existing.creatorId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "Only the service provider can select a booking request",
        403
      );
    }

    if (existing.status === BookingStatus.Selected) {
      const current = await prisma.booking.findUnique({
        where: { id: params.id },
        include: BOOKING_INCLUDE,
      });
      return apiSuccess({ booking: serializeBooking(current!, user.id) });
    }

    if (existing.status !== BookingStatus.PendingReview) {
      return apiError(
        "INVALID_STATE",
        "Only Pending requests can be selected to proceed",
        409
      );
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: BookingStatus.Selected,
          selectedAt: now,
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: existing.id,
          actorId: user.id,
          actorRole: BookingActor.Creator,
          action: "BOOKING_SELECTED",
          fromStatus: existing.status,
          toStatus: BookingStatus.Selected,
          payload: { selectedAt: now.toISOString() },
        },
      });

      await createBookingNotification(tx, {
        userId: existing.clientId,
        actorId: user.id,
        bookingId: existing.id,
        type: NotificationType.BookingSelected,
        message: `${user.displayName} selected your request for "${existing.service.title}" to proceed. Private messaging is now unlocked.`,
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
