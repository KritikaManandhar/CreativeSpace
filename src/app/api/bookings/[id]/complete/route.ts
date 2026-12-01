import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  SlotReservationStatus,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import {
  BOOKING_INCLUDE,
  isActiveProposalStatus,
  serializeBooking,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/complete
 * Marks a Confirmed booking as Completed. Releases slot reservation and preserves messaging read-only.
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
        "Only the service provider can mark a booking as completed",
        403
      );
    }

    if (existing.status === BookingStatus.Completed) {
      const current = await prisma.booking.findUnique({
        where: { id: params.id },
        include: BOOKING_INCLUDE,
      });
      return apiSuccess({ booking: serializeBooking(current!, user.id) });
    }

    if (existing.status !== BookingStatus.Confirmed) {
      return apiError(
        "INVALID_STATE",
        "Only Confirmed bookings can be marked as Completed",
        409
      );
    }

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
          status: BookingStatus.Completed,
          proposalStatus: isActiveProposalStatus(existing.proposalStatus)
            ? BookingProposalStatus.Superseded
            : existing.proposalStatus,
          proposalActor: null,
          alternativeStartsAt: null,
          alternativeEndsAt: null,
          alternativeDateLabel: null,
          alternativeSlotLabel: null,
          alternativeProposalExpiresAt: null,
          completedAt: now,
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: existing.id,
          actorId: user.id,
          actorRole: BookingActor.Creator,
          action: "BOOKING_COMPLETED",
          fromStatus: BookingStatus.Confirmed,
          toStatus: BookingStatus.Completed,
          payload: { completedAt: now.toISOString() },
        },
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
