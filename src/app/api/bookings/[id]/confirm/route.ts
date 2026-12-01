import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  NotificationType,
  SlotReservationStatus,
  SlotReservationType,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, AppError, handleApiError } from "@/lib/api-response";
import {
  BOOKING_INCLUDE,
  createBookingNotification,
  expireSingleBookingProposal,
  isActiveProposalStatus,
  serializeBooking,
  windowsOverlap,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/confirm
 * Manual creator confirmation after external arrangement:
 * 1. Booking must be in `Selected` status (no unresolved active alternative proposal pending)
 * 2. Transitions booking to `Confirmed`
 * 3. Reserves the agreed time slot via active `ConfirmedSlot` reservation
 * 4. Closes competing unconfirmed requests for the occupied slot to `DeclinedByCreator`
 * 5. Preserves the booking conversation
 */
export async function POST(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const precheck = await prisma.booking.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        creatorId: true,
        proposalStatus: true,
        alternativeProposalExpiresAt: true,
      },
    });

    if (!precheck) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    if (precheck.creatorId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "Only the service provider can confirm a booking",
        403
      );
    }

    if (
      isActiveProposalStatus(precheck.proposalStatus) &&
      precheck.alternativeProposalExpiresAt &&
      precheck.alternativeProposalExpiresAt <= new Date()
    ) {
      await expireSingleBookingProposal(precheck.id);
    }

    const now = new Date();
    const { confirmedBooking, closedCompetingIds } = await prisma.$transaction(
      async (tx) => {
        const current = await tx.booking.findUnique({
          where: { id: params.id },
          include: { service: true },
        });

        if (!current) {
          throw new AppError("NOT_FOUND", "Booking not found", 404);
        }

        if (current.status === BookingStatus.Confirmed) {
          const full = await tx.booking.findUnique({
            where: { id: current.id },
            include: BOOKING_INCLUDE,
          });
          return { confirmedBooking: full!, closedCompetingIds: [] as string[] };
        }

        if (current.status !== BookingStatus.Selected) {
          throw new AppError(
            "INVALID_STATE",
            "Only a Selected booking can be confirmed. Select the request first.",
            409
          );
        }

        if (isActiveProposalStatus(current.proposalStatus)) {
          throw new AppError(
            "ACTIVE_PROPOSAL_PENDING",
            "Resolve or cancel the active alternative-time proposal before confirming",
            409
          );
        }

        const agreedStartsAt = current.requestedStartsAt;
        const agreedEndsAt = current.requestedEndsAt;

        // Release any leftover negotiation holds on this booking before creating ConfirmedSlot
        await tx.bookingSlotReservation.updateMany({
          where: {
            bookingId: current.id,
            status: SlotReservationStatus.Active,
          },
          data: { status: SlotReservationStatus.Released },
        });

        // Verify no other booking holds an Active reservation overlapping this slot
        const otherActiveReservations = await tx.bookingSlotReservation.findMany({
          where: {
            creatorId: current.creatorId,
            status: SlotReservationStatus.Active,
            bookingId: { not: current.id },
          },
        });

        const conflict = otherActiveReservations.find((res) =>
          windowsOverlap(
            agreedStartsAt,
            agreedEndsAt,
            res.startsAt,
            res.endsAt,
            Math.max(current.bufferMinutes, res.bufferMinutes)
          )
        );

        if (conflict) {
          throw new AppError(
            "SLOT_CONFLICT",
            "This time slot is already occupied or held in negotiation by another booking",
            409
          );
        }

        await tx.bookingSlotReservation.create({
          data: {
            bookingId: current.id,
            creatorId: current.creatorId,
            slotType: SlotReservationType.ConfirmedSlot,
            status: SlotReservationStatus.Active,
            startsAt: agreedStartsAt,
            endsAt: agreedEndsAt,
            bufferMinutes: current.bufferMinutes,
          },
        });

        // Close competing unconfirmed bookings overlapping the confirmed slot
        const candidateCompeting = await tx.booking.findMany({
          where: {
            creatorId: current.creatorId,
            id: { not: current.id },
            status: {
              in: [
                BookingStatus.PendingReview,
                BookingStatus.Selected,
                BookingStatus.AlternativeProposed,
              ],
            },
          },
          include: { service: true },
        });

        const closedIds: string[] = [];
        for (const other of candidateCompeting) {
          const overlapsPrimary = windowsOverlap(
            agreedStartsAt,
            agreedEndsAt,
            other.requestedStartsAt,
            other.requestedEndsAt,
            Math.max(current.bufferMinutes, other.bufferMinutes)
          );
          const overlapsAlt =
            other.alternativeStartsAt &&
            other.alternativeEndsAt &&
            windowsOverlap(
              agreedStartsAt,
              agreedEndsAt,
              other.alternativeStartsAt,
              other.alternativeEndsAt,
              Math.max(current.bufferMinutes, other.bufferMinutes)
            );

          if (!overlapsPrimary && !overlapsAlt) {
            continue;
          }

          await tx.bookingSlotReservation.updateMany({
            where: {
              bookingId: other.id,
              status: SlotReservationStatus.Active,
            },
            data: { status: SlotReservationStatus.Released },
          });

          await tx.booking.update({
            where: { id: other.id },
            data: {
              status: BookingStatus.DeclinedByCreator,
              proposalStatus: isActiveProposalStatus(other.proposalStatus)
                ? BookingProposalStatus.Declined
                : other.proposalStatus,
              proposalActor: null,
              alternativeStartsAt: null,
              alternativeEndsAt: null,
              alternativeDateLabel: null,
              alternativeSlotLabel: null,
              alternativeProposalExpiresAt: null,
              cancelledByActor: BookingActor.System,
              cancelledAt: now,
              cancellationReason:
                "The requested time slot was confirmed with another client.",
              version: { increment: 1 },
            },
          });

          await tx.bookingHistory.create({
            data: {
              bookingId: other.id,
              actorId: user.id,
              actorRole: BookingActor.System,
              action: "CLOSED_COMPETING_SLOT_CONFIRMED",
              fromStatus: other.status,
              toStatus: BookingStatus.DeclinedByCreator,
              payload: { confirmedBookingId: current.id },
            },
          });

          await createBookingNotification(tx, {
            userId: other.clientId,
            actorId: user.id,
            bookingId: other.id,
            type: NotificationType.BookingRejected,
            message: `Your request for "${other.service.title}" was closed because the creator confirmed that time slot with another client.`,
          });

          closedIds.push(other.id);
        }

        const updated = await tx.booking.update({
          where: { id: current.id },
          data: {
            status: BookingStatus.Confirmed,
            confirmedStartsAt: agreedStartsAt,
            confirmedEndsAt: agreedEndsAt,
            confirmedAt: now,
            version: { increment: 1 },
          },
          include: BOOKING_INCLUDE,
        });

        await tx.bookingHistory.create({
          data: {
            bookingId: current.id,
            actorId: user.id,
            actorRole: BookingActor.Creator,
            action: "BOOKING_CONFIRMED",
            fromStatus: current.status,
            toStatus: BookingStatus.Confirmed,
            payload: {
              confirmedStartsAt: agreedStartsAt.toISOString(),
              confirmedEndsAt: agreedEndsAt.toISOString(),
              closedCompetingCount: closedIds.length,
            },
          },
        });

        await createBookingNotification(tx, {
          userId: current.clientId,
          actorId: user.id,
          bookingId: current.id,
          type: NotificationType.BookingConfirmed,
          message: `${user.displayName} confirmed your booking for "${current.service.title}". Your time slot is now reserved.`,
        });

        return { confirmedBooking: updated, closedCompetingIds: closedIds };
      }
    );

    return apiSuccess({
      booking: serializeBooking(confirmedBooking, user.id),
      closedCompetingBookingIds: closedCompetingIds,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
