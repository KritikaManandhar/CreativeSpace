import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  NotificationType,
  SlotReservationStatus,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { DeclineBookingSchema } from "@/lib/validations/booking";
import {
  BOOKING_INCLUDE,
  createBookingNotification,
  isActiveProposalStatus,
  isTerminalBookingStatus,
  serializeBooking,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/decline
 * Creator declines a request (Pending/Selected/Confirmed) OR client withdraws their request.
 * Releases any active slot reservations. Preserves prior conversation read-only if unlocked.
 */
export async function POST(req: NextRequest, { params }: RouteContext) {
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

    const isCreator = existing.creatorId === user.id;
    const isClient = existing.clientId === user.id;

    if (!isCreator && !isClient) {
      return apiError("FORBIDDEN", "Not authorized for this booking", 403);
    }

    if (isTerminalBookingStatus(existing.status)) {
      return apiError(
        "INVALID_STATE",
        "Booking is already in a terminal state",
        409
      );
    }

    let parsedReason: string | undefined;
    try {
      const body = await req.json();
      const parsed = DeclineBookingSchema.parse(body);
      parsedReason = parsed.reason;
    } catch {
      // Allow empty body
    }

    const actorRole = isCreator ? BookingActor.Creator : BookingActor.Client;
    const nextStatus = isCreator
      ? BookingStatus.DeclinedByCreator
      : BookingStatus.CancelledByClient;
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      await tx.bookingSlotReservation.updateMany({
        where: {
          bookingId: existing.id,
          status: SlotReservationStatus.Active,
        },
        data: { status: SlotReservationStatus.Released },
      });

      const saved = await tx.booking.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          proposalStatus: isActiveProposalStatus(existing.proposalStatus)
            ? BookingProposalStatus.Declined
            : existing.proposalStatus,
          proposalActor: null,
          alternativeStartsAt: null,
          alternativeEndsAt: null,
          alternativeDateLabel: null,
          alternativeSlotLabel: null,
          alternativeProposalExpiresAt: null,
          cancelledByActor: actorRole,
          cancelledAt: now,
          cancellationReason:
            parsedReason ||
            (isCreator ? "Declined by creator." : "Withdrawn by client."),
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: existing.id,
          actorId: user.id,
          actorRole,
          action: isCreator ? "BOOKING_DECLINED" : "BOOKING_WITHDRAWN",
          fromStatus: existing.status,
          toStatus: nextStatus,
          payload: parsedReason ? { reason: parsedReason } : {},
        },
      });

      await createBookingNotification(tx, {
        userId: isCreator ? existing.clientId : existing.creatorId,
        actorId: user.id,
        bookingId: existing.id,
        type: isCreator
          ? NotificationType.BookingRejected
          : NotificationType.BookingCancelledByClient,
        message: isCreator
          ? `${user.displayName} declined your request for "${existing.service.title}".`
          : `${user.displayName} withdrew their booking request for "${existing.service.title}".`,
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
