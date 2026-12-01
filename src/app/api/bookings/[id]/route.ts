import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  NotificationType,
  Prisma,
  SlotReservationStatus,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { UpdateBookingSchema } from "@/lib/validations/booking";
import {
  BOOKING_INCLUDE,
  createBookingNotification,
  expireSingleBookingProposal,
  isActiveProposalStatus,
  isTerminalBookingStatus,
  serializeBooking,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * GET /api/bookings/[id]
 * Returns full details of a booking to its creator (provider) or client only.
 */
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.booking.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        creatorId: true,
        clientId: true,
        proposalStatus: true,
        alternativeProposalExpiresAt: true,
      },
    });

    if (!existing) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    if (existing.creatorId !== user.id && existing.clientId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "You do not have access to this booking",
        403
      );
    }

    if (
      isActiveProposalStatus(existing.proposalStatus) &&
      existing.alternativeProposalExpiresAt &&
      existing.alternativeProposalExpiresAt <= new Date()
    ) {
      await expireSingleBookingProposal(existing.id);
    }

    const booking = await prisma.booking.findUnique({
      where: { id: params.id },
      include: BOOKING_INCLUDE,
    });

    if (!booking) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    return apiSuccess({ booking: serializeBooking(booking, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/bookings/[id]
 * Allows the requesting client to update project brief/notes while PendingReview.
 */
export async function PATCH(req: NextRequest, { params }: RouteContext) {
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

    if (existing.clientId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "Only the requesting client can edit booking details",
        403
      );
    }

    if (
      existing.status !== BookingStatus.PendingReview &&
      existing.status !== BookingStatus.Selected
    ) {
      return apiError(
        "INVALID_STATE",
        "Project details can only be updated before confirmation",
        409
      );
    }

    const body = await req.json();
    const parsed = UpdateBookingSchema.parse(body);

    const updated = await prisma.booking.update({
      where: { id: params.id },
      data: {
        ...(parsed.projectTitle !== undefined
          ? { projectTitle: parsed.projectTitle }
          : {}),
        ...(parsed.projectBrief !== undefined
          ? { projectBrief: parsed.projectBrief }
          : {}),
        ...(parsed.requestedDeliverables !== undefined
          ? { requestedDeliverables: parsed.requestedDeliverables }
          : {}),
        ...(parsed.customDeliverableNotes !== undefined
          ? { customDeliverableNotes: parsed.customDeliverableNotes }
          : {}),
        ...(parsed.referenceUrl !== undefined
          ? { referenceUrl: parsed.referenceUrl }
          : {}),
        ...(parsed.targetDeadline !== undefined
          ? { targetDeadline: parsed.targetDeadline }
          : {}),
        ...(parsed.additionalNotes !== undefined
          ? { clientNotes: parsed.additionalNotes }
          : {}),
        version: { increment: 1 },
      },
      include: BOOKING_INCLUDE,
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/bookings/[id]
 * Cancels or withdraws a booking by an authorized participant (client or creator).
 * Releases any active slot reservations.
 */
export async function DELETE(req: NextRequest, { params }: RouteContext) {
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

    let reason: string | undefined;
    try {
      const body = await req.json();
      if (body && typeof body.reason === "string") {
        reason = body.reason.trim().slice(0, 1000);
      }
    } catch {
      // Optional JSON body
    }

    const actorRole = isCreator ? BookingActor.Creator : BookingActor.Client;
    const nextStatus = isCreator
      ? BookingStatus.CancelledByCreator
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
            reason ||
            (isCreator
              ? "Cancelled by service provider."
              : "Withdrawn by client."),
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: existing.id,
          actorId: user.id,
          actorRole,
          action: isCreator ? "CANCELLED_BY_CREATOR" : "CANCELLED_BY_CLIENT",
          fromStatus: existing.status,
          toStatus: nextStatus,
          payload: reason ? { reason } : {},
        },
      });

      const recipientId = isCreator ? existing.clientId : existing.creatorId;
      await createBookingNotification(tx, {
        userId: recipientId,
        actorId: user.id,
        bookingId: existing.id,
        type: isCreator
          ? NotificationType.BookingCancelledByCreator
          : NotificationType.BookingCancelledByClient,
        message: `${user.displayName} ${isCreator ? "cancelled" : "withdrew"} the booking for ${existing.service.title}.`,
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
