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
import { NegotiationActionSchema } from "@/lib/validations/booking";
import {
  BOOKING_INCLUDE,
  TWENTY_FOUR_HOURS_MS,
  createBookingNotification,
  expireSingleBookingProposal,
  formatDateYmd,
  formatTimeWindowLabel,
  isActiveProposalStatus,
  isTerminalBookingStatus,
  resolveSlotWindow,
  serializeBooking,
  validateSlotNoticeAndConflicts,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * POST /api/bookings/[id]/negotiation
 * Handles alternative-time negotiation (propose / counter-propose / accept / decline / expire):
 * - Protects original slot S1 and active proposed slot S2 during negotiation
 * - Counterproposal releases superseded S2 and resets the 24-hour timer
 * - Accepting updates active slot to S2, releases S1, and preserves booking selection state
 * - Declining or expiration releases S2, restores S1, and preserves prior selection state
 */
export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = await req.json();
    const parsed = NegotiationActionSchema.parse(body);

    const existing = await prisma.booking.findUnique({
      where: { id: params.id },
      include: {
        service: true,
        creator: { select: { id: true, displayName: true, username: true } },
        client: { select: { id: true, displayName: true, username: true } },
      },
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
        "Negotiation is closed because this booking is in a terminal state",
        409
      );
    }

    const actorRole = isCreator ? BookingActor.Creator : BookingActor.Client;
    const recipientId = isCreator ? existing.clientId : existing.creatorId;
    const now = new Date();

    // Auto-expire if existing proposal passed its 24h window before handling accept/propose/expire
    if (
      isActiveProposalStatus(existing.proposalStatus) &&
      existing.alternativeProposalExpiresAt &&
      existing.alternativeProposalExpiresAt <= now
    ) {
      await expireSingleBookingProposal(existing.id);
      if (parsed.action === "accept" || parsed.action === "expire") {
        const refreshed = await prisma.booking.findUnique({
          where: { id: existing.id },
          include: BOOKING_INCLUDE,
        });
        if (parsed.action === "accept") {
          return apiError(
            "PROPOSAL_EXPIRED",
            "This alternative-time proposal has expired after 24 hours; the original slot was restored.",
            409,
            { booking: refreshed ? serializeBooking(refreshed, user.id) : null }
          );
        }
        return apiSuccess({ booking: serializeBooking(refreshed!, user.id) });
      }
    }

    if (parsed.action === "propose") {
      const { startsAt: proposedStartsAt, endsAt: proposedEndsAt } = resolveSlotWindow({
        dateStr: parsed.proposedDate!,
        slotLabel: parsed.proposedSlot!,
        durationMinutes: existing.durationMinutes,
        explicitStartsAt: parsed.startsAt,
        explicitEndsAt: parsed.endsAt,
      });

      // Validate notice bounds and verify proposed slot does not conflict with other confirmed/protected slots
      await validateSlotNoticeAndConflicts(prisma, {
        creatorId: existing.creatorId,
        startsAt: proposedStartsAt,
        endsAt: proposedEndsAt,
        minNoticeHours: existing.service.minNoticeHours,
        maxAdvanceDays: existing.service.maxAdvanceDays,
        bufferMinutes: existing.bufferMinutes,
        excludeBookingId: existing.id,
        enforceNoticeWindow: false,
      });

      const expiresAt = new Date(now.getTime() + TWENTY_FOUR_HOURS_MS);
      const isCounter = isActiveProposalStatus(existing.proposalStatus);
      const currentStartsAt =
        existing.status === BookingStatus.Confirmed && existing.confirmedStartsAt
          ? existing.confirmedStartsAt
          : existing.requestedStartsAt;
      const currentEndsAt =
        existing.status === BookingStatus.Confirmed && existing.confirmedEndsAt
          ? existing.confirmedEndsAt
          : existing.requestedEndsAt;

      if (
        !isCounter &&
        proposedStartsAt.getTime() === currentStartsAt.getTime() &&
        proposedEndsAt.getTime() === currentEndsAt.getTime()
      ) {
        return apiError(
          "SAME_SLOT",
          "Please choose a different date or time window from the current booking slot.",
          422
        );
      }
      const nextProposalStatus = isCreator
        ? BookingProposalStatus.ProposedByCreator
        : BookingProposalStatus.ProposedByClient;

      const updated = await prisma.$transaction(async (tx) => {
        const current = await tx.booking.findUnique({
          where: { id: existing.id },
        });
        if (!current) {
          throw new AppError("NOT_FOUND", "Booking not found", 404);
        }

        // 1. Ensure S1 is protected (ConfirmedSlot if Confirmed, PrimaryRequest otherwise)
        if (current.status === BookingStatus.Confirmed) {
          const hasConfirmedSlot = await tx.bookingSlotReservation.findFirst({
            where: {
              bookingId: current.id,
              status: SlotReservationStatus.Active,
              slotType: SlotReservationType.ConfirmedSlot,
            },
          });
          if (!hasConfirmedSlot && current.confirmedStartsAt && current.confirmedEndsAt) {
            await tx.bookingSlotReservation.create({
              data: {
                bookingId: current.id,
                creatorId: current.creatorId,
                slotType: SlotReservationType.ConfirmedSlot,
                status: SlotReservationStatus.Active,
                startsAt: current.confirmedStartsAt,
                endsAt: current.confirmedEndsAt,
                bufferMinutes: current.bufferMinutes,
              },
            });
          }
        } else {
          // Protect original slot S1 during negotiation unless another booking already holds it
          const s1Conflicts = await tx.bookingSlotReservation.findMany({
            where: {
              creatorId: current.creatorId,
              status: SlotReservationStatus.Active,
              bookingId: { not: current.id },
            },
          });
          const s1Blocked = s1Conflicts.some(
            (res) =>
              res.startsAt.getTime() - current.bufferMinutes * 60000 <
                current.requestedEndsAt.getTime() &&
              current.requestedStartsAt.getTime() <
                res.endsAt.getTime() + res.bufferMinutes * 60000
          );

          const hasPrimary = await tx.bookingSlotReservation.findFirst({
            where: {
              bookingId: current.id,
              status: SlotReservationStatus.Active,
              slotType: SlotReservationType.PrimaryRequest,
            },
          });
          if (!s1Blocked && !hasPrimary) {
            await tx.bookingSlotReservation.create({
              data: {
                bookingId: current.id,
                creatorId: current.creatorId,
                slotType: SlotReservationType.PrimaryRequest,
                status: SlotReservationStatus.Active,
                startsAt: current.requestedStartsAt,
                endsAt: current.requestedEndsAt,
                bufferMinutes: current.bufferMinutes,
              },
            });
          }
        }

        // 2. Release any superseded TentativeAlternative reservation from earlier round
        await tx.bookingSlotReservation.updateMany({
          where: {
            bookingId: current.id,
            status: SlotReservationStatus.Active,
            slotType: SlotReservationType.TentativeAlternative,
          },
          data: { status: SlotReservationStatus.Released },
        });

        // 3. Protect new proposed slot S2
        await tx.bookingSlotReservation.create({
          data: {
            bookingId: current.id,
            creatorId: current.creatorId,
            slotType: SlotReservationType.TentativeAlternative,
            status: SlotReservationStatus.Active,
            startsAt: proposedStartsAt,
            endsAt: proposedEndsAt,
            bufferMinutes: current.bufferMinutes,
          },
        });

        const saved = await tx.booking.update({
          where: { id: current.id },
          data: {
            proposalStatus: nextProposalStatus,
            proposalActor: actorRole,
            alternativeStartsAt: proposedStartsAt,
            alternativeEndsAt: proposedEndsAt,
            alternativeDateLabel: parsed.proposedDate!,
            alternativeSlotLabel: parsed.proposedSlot!,
            alternativeProposalExpiresAt: expiresAt,
            proposalCounter: { increment: 1 },
            originalDateLabel:
              current.originalDateLabel ||
              current.scheduledDateLabel ||
              formatDateYmd(current.requestedStartsAt),
            originalSlotLabel:
              current.originalSlotLabel ||
              current.timeSlotLabel ||
              formatTimeWindowLabel(current.requestedStartsAt, current.requestedEndsAt),
            version: { increment: 1 },
          },
          include: BOOKING_INCLUDE,
        });

        await tx.bookingNegotiationEntry.create({
          data: {
            bookingId: current.id,
            actorId: user.id,
            actorRole,
            actorName: user.displayName,
            actorHandle: user.username,
            action: isCounter ? "counter_proposed" : "proposed",
            proposedDate: parsed.proposedDate!,
            proposedSlot: parsed.proposedSlot!,
            startsAt: proposedStartsAt,
            endsAt: proposedEndsAt,
            note: parsed.note || null,
            expiresAt,
          },
        });

        await tx.bookingHistory.create({
          data: {
            bookingId: current.id,
            actorId: user.id,
            actorRole,
            action: isCounter
              ? "ALTERNATIVE_COUNTER_PROPOSED"
              : "ALTERNATIVE_PROPOSED",
            fromStatus: current.status,
            toStatus: current.status,
            payload: {
              proposedDate: parsed.proposedDate!,
              proposedSlot: parsed.proposedSlot!,
              expiresAt: expiresAt.toISOString(),
            },
          },
        });

        await createBookingNotification(tx, {
          userId: recipientId,
          actorId: user.id,
          bookingId: current.id,
          type: isCounter
            ? NotificationType.BookingAlternativeUpdated
            : NotificationType.BookingAlternativeProposed,
          message: `${user.displayName} proposed an alternative time (${parsed.proposedDate} · ${parsed.proposedSlot}) for "${existing.service.title}". Respond within 24 hours.`,
        });

        return saved;
      });

      return apiSuccess({ booking: serializeBooking(updated, user.id) });
    }

    if (parsed.action === "accept") {
      if (
        !isActiveProposalStatus(existing.proposalStatus) ||
        !existing.alternativeStartsAt ||
        !existing.alternativeEndsAt
      ) {
        return apiError(
          "NO_ACTIVE_PROPOSAL",
          "There is no active alternative-time proposal to accept",
          409
        );
      }

      // Only the recipient of the proposal can accept it
      const proposalFromCreator =
        existing.proposalStatus === BookingProposalStatus.ProposedByCreator ||
        existing.proposalActor === BookingActor.Creator;
      const proposalFromClient =
        existing.proposalStatus === BookingProposalStatus.ProposedByClient ||
        existing.proposalActor === BookingActor.Client;

      if ((proposalFromCreator && isCreator) || (proposalFromClient && isClient)) {
        return apiError(
          "FORBIDDEN",
          "Only the recipient of the latest proposal can accept it",
          403
        );
      }

      const acceptedDate =
        existing.alternativeDateLabel || formatDateYmd(existing.alternativeStartsAt);
      const acceptedSlot =
        existing.alternativeSlotLabel ||
        formatTimeWindowLabel(existing.alternativeStartsAt, existing.alternativeEndsAt);

      const updated = await prisma.$transaction(async (tx) => {
        const current = await tx.booking.findUnique({
          where: { id: existing.id },
        });
        if (
          !current ||
          !current.alternativeStartsAt ||
          !current.alternativeEndsAt
        ) {
          throw new AppError("NO_ACTIVE_PROPOSAL", "Proposal no longer active", 409);
        }

        const nextStartsAt = current.alternativeStartsAt;
        const nextEndsAt = current.alternativeEndsAt;

        // Release S1 (PrimaryRequest) and TentativeAlternative reservations
        await tx.bookingSlotReservation.updateMany({
          where: {
            bookingId: current.id,
            status: SlotReservationStatus.Active,
          },
          data: { status: SlotReservationStatus.Released },
        });

        // If booking was already Confirmed, re-create ConfirmedSlot for the newly accepted S2
        const nextStatus =
          current.status === BookingStatus.AlternativeProposed
            ? BookingStatus.PendingReview
            : current.status;

        if (nextStatus === BookingStatus.Confirmed) {
          await tx.bookingSlotReservation.create({
            data: {
              bookingId: current.id,
              creatorId: current.creatorId,
              slotType: SlotReservationType.ConfirmedSlot,
              status: SlotReservationStatus.Active,
              startsAt: nextStartsAt,
              endsAt: nextEndsAt,
              bufferMinutes: current.bufferMinutes,
            },
          });
        }

        const saved = await tx.booking.update({
          where: { id: current.id },
          data: {
            status: nextStatus,
            proposalStatus: BookingProposalStatus.Accepted,
            proposalActor: null,
            requestedStartsAt: nextStartsAt,
            requestedEndsAt: nextEndsAt,
            ...(nextStatus === BookingStatus.Confirmed
              ? { confirmedStartsAt: nextStartsAt, confirmedEndsAt: nextEndsAt }
              : {}),
            scheduledDateLabel: acceptedDate,
            timeSlotLabel: acceptedSlot,
            alternativeStartsAt: null,
            alternativeEndsAt: null,
            alternativeDateLabel: null,
            alternativeSlotLabel: null,
            alternativeProposalExpiresAt: null,
            version: { increment: 1 },
          },
          include: BOOKING_INCLUDE,
        });

        await tx.bookingNegotiationEntry.create({
          data: {
            bookingId: current.id,
            actorId: user.id,
            actorRole,
            actorName: user.displayName,
            actorHandle: user.username,
            action: "accepted",
            proposedDate: acceptedDate,
            proposedSlot: acceptedSlot,
            startsAt: nextStartsAt,
            endsAt: nextEndsAt,
            note: parsed.note || null,
          },
        });

        await tx.bookingHistory.create({
          data: {
            bookingId: current.id,
            actorId: user.id,
            actorRole,
            action: "ALTERNATIVE_ACCEPTED",
            fromStatus: current.status,
            toStatus: nextStatus,
            payload: { acceptedDate, acceptedSlot },
          },
        });

        await createBookingNotification(tx, {
          userId: recipientId,
          actorId: user.id,
          bookingId: current.id,
          type: NotificationType.BookingAlternativeAccepted,
          message: `${user.displayName} accepted the proposed time (${acceptedDate} · ${acceptedSlot}) for "${existing.service.title}".`,
        });

        return saved;
      });

      return apiSuccess({ booking: serializeBooking(updated, user.id) });
    }

    // action === "decline" | "expire"
    if (
      !isActiveProposalStatus(existing.proposalStatus) ||
      !existing.alternativeStartsAt ||
      !existing.alternativeEndsAt
    ) {
      return apiError(
        "NO_ACTIVE_PROPOSAL",
        "There is no active alternative-time proposal to decline or expire",
        409
      );
    }

    const isExpire = parsed.action === "expire";
    const declinedDate =
      existing.alternativeDateLabel || formatDateYmd(existing.alternativeStartsAt);
    const declinedSlot =
      existing.alternativeSlotLabel ||
      formatTimeWindowLabel(existing.alternativeStartsAt, existing.alternativeEndsAt);

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.booking.findUnique({
        where: { id: existing.id },
      });
      if (!current) {
        throw new AppError("NOT_FOUND", "Booking not found", 404);
      }

      // Release TentativeAlternative (S2) and PrimaryRequest (S1) hold (ConfirmedSlot stays if Confirmed)
      await tx.bookingSlotReservation.updateMany({
        where: {
          bookingId: current.id,
          status: SlotReservationStatus.Active,
          slotType: {
            in: [
              SlotReservationType.TentativeAlternative,
              SlotReservationType.PrimaryRequest,
            ],
          },
        },
        data: { status: SlotReservationStatus.Released },
      });

      const restoredDate =
        current.originalDateLabel || formatDateYmd(current.requestedStartsAt);
      const restoredSlot =
        current.originalSlotLabel ||
        formatTimeWindowLabel(current.requestedStartsAt, current.requestedEndsAt);
      const nextStatus =
        current.status === BookingStatus.AlternativeProposed
          ? BookingStatus.PendingReview
          : current.status;

      const saved = await tx.booking.update({
        where: { id: current.id },
        data: {
          status: nextStatus,
          proposalStatus: isExpire
            ? BookingProposalStatus.Expired
            : BookingProposalStatus.Declined,
          proposalActor: null,
          scheduledDateLabel: restoredDate,
          timeSlotLabel: restoredSlot,
          alternativeStartsAt: null,
          alternativeEndsAt: null,
          alternativeDateLabel: null,
          alternativeSlotLabel: null,
          alternativeProposalExpiresAt: null,
          version: { increment: 1 },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingNegotiationEntry.create({
        data: {
          bookingId: current.id,
          actorId: isExpire ? null : user.id,
          actorRole: isExpire ? BookingActor.System : actorRole,
          actorName: isExpire ? "System" : user.displayName,
          actorHandle: isExpire ? "system" : user.username,
          action: isExpire ? "expired" : "declined",
          proposedDate: declinedDate,
          proposedSlot: declinedSlot,
          note:
            parsed.note ||
            (isExpire
              ? "Proposal expired; original slot restored."
              : "Alternative proposal declined; original slot restored."),
        },
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: current.id,
          actorId: isExpire ? null : user.id,
          actorRole: isExpire ? BookingActor.System : actorRole,
          action: isExpire ? "PROPOSAL_EXPIRED" : "ALTERNATIVE_DECLINED",
          fromStatus: current.status,
          toStatus: nextStatus,
          payload: { restoredDate, restoredSlot },
        },
      });

      await createBookingNotification(tx, {
        userId: recipientId,
        actorId: user.id,
        bookingId: current.id,
        type: isExpire
          ? NotificationType.BookingAlternativeExpired
          : NotificationType.BookingAlternativeDeclined,
        message: isExpire
          ? `Alternative proposal for "${existing.service.title}" expired. Original slot (${restoredDate} · ${restoredSlot}) was restored.`
          : `${user.displayName} declined the proposed time (${declinedDate} · ${declinedSlot}) for "${existing.service.title}". Original slot remains active.`,
      });

      return saved;
    });

    return apiSuccess({ booking: serializeBooking(updated, user.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
