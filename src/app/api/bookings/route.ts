import { NextRequest } from "next/server";
import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { CreateBookingSchema } from "@/lib/validations/booking";
import {
  BOOKING_INCLUDE,
  TWENTY_FOUR_HOURS_MS,
  createBookingNotification,
  mapDbStatusToFrontendStatus,
  resolveSlotWindow,
  serializeBooking,
  syncExpiredProposalsForUser,
  validateSlotNoticeAndConflicts,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

const REQUEST_TTL_MS = 72 * 60 * 60 * 1000;

/**
 * GET /api/bookings
 * Unified dashboard endpoint returning both:
 * - incoming: bookings where current user is the service provider (creatorId)
 * - outgoing: bookings where current user is the requesting client (clientId)
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to view bookings", 401);
    }

    await syncExpiredProposalsForUser(user.id);

    const { searchParams } = new URL(req.url);
    const direction = (searchParams.get("direction") || "all").toLowerCase();
    const statusFilter = searchParams.get("status")?.trim();
    const serviceId = searchParams.get("serviceId")?.trim();

    let directionWhere: Prisma.BookingWhereInput;
    if (direction === "incoming") {
      directionWhere = { creatorId: user.id };
    } else if (direction === "outgoing") {
      directionWhere = { clientId: user.id };
    } else {
      directionWhere = {
        OR: [{ creatorId: user.id }, { clientId: user.id }],
      };
    }

    const dbBookings = await prisma.booking.findMany({
      where: {
        ...directionWhere,
        ...(serviceId ? { serviceId } : {}),
      },
      include: BOOKING_INCLUDE,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    });

    const serialized = dbBookings
      .map((b) => serializeBooking(b, user.id))
      .filter((b) => {
        if (!statusFilter || statusFilter === "All") return true;
        return (
          b.status.toLowerCase() === statusFilter.toLowerCase() ||
          b.dbStatus.toLowerCase() === statusFilter.toLowerCase()
        );
      });

    const incoming = serialized.filter((b) => b.creatorId === user.id);
    const outgoing = serialized.filter((b) => b.clientId === user.id);

    const countByFrontendStatus = (list: typeof serialized) => ({
      total: list.length,
      pending: list.filter((b) => b.status === "Pending").length,
      selected: list.filter((b) => b.status === "Selected").length,
      confirmed: list.filter((b) => b.status === "Confirmed").length,
      completed: list.filter((b) => b.status === "Completed").length,
      declined: list.filter((b) => b.status === "Declined").length,
    });

    return apiSuccess({
      bookings: serialized,
      incoming,
      outgoing,
      counts: {
        incoming: countByFrontendStatus(incoming),
        outgoing: countByFrontendStatus(outgoing),
      },
      // Convenience alias to inspect grouped dashboard buckets cleanly
      summary: {
        incomingActiveNegotiations: incoming.filter(
          (b) =>
            b.proposalStatus === "ProposedByCreator" ||
            b.proposalStatus === "ProposedByClient"
        ).length,
        outgoingPendingProposals: outgoing.filter(
          (b) =>
            b.proposalStatus === "ProposedByCreator" ||
            b.proposalStatus === "ProposedByClient"
        ).length,
        incoming48hReminders: incoming.filter((b) => b.has48HourReminder).length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/bookings
 * Submits a booking request for another user's published service.
 * Rules:
 * - Any authenticated user (unified USER account) can book any other user's published service.
 * - Self-booking is rejected.
 * - Submitting a request does NOT reserve or lock the time slot.
 * - Multiple clients can request the same unconfirmed time slot.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to request a booking", 401);
    }

    const body = await req.json();
    const parsed = CreateBookingSchema.parse(body);

    const service = await prisma.creatorService.findUnique({
      where: { id: parsed.serviceId },
      include: {
        creator: {
          select: { id: true, username: true, displayName: true, timezone: true },
        },
      },
    });

    if (!service || !service.isActive) {
      return apiError("NOT_FOUND", "Published service not found", 404);
    }

    if (service.availabilityStatus === "Paused") {
      return apiError(
        "SERVICE_PAUSED",
        "This service is currently paused and not accepting new requests",
        409
      );
    }

    if (service.creatorId === user.id) {
      return apiError(
        "SELF_BOOKING_NOT_ALLOWED",
        "You cannot request a booking for your own service",
        400
      );
    }

    const { startsAt, endsAt } = resolveSlotWindow({
      dateStr: parsed.preferredDate,
      slotLabel: parsed.timeSlot,
      durationMinutes: service.durationMinutes,
      explicitStartsAt: parsed.requestedStartsAt,
      explicitEndsAt: parsed.requestedEndsAt,
    });

    await validateSlotNoticeAndConflicts(prisma, {
      creatorId: service.creatorId,
      startsAt,
      endsAt,
      minNoticeHours: service.minNoticeHours,
      maxAdvanceDays: service.maxAdvanceDays,
      bufferMinutes: service.bufferMinutes,
    });

    const notesText = parsed.additionalNotes || parsed.clientNote || null;
    const requestExpiresAt = new Date(
      Math.max(
        Date.now() + TWENTY_FOUR_HOURS_MS,
        Math.min(startsAt.getTime(), Date.now() + REQUEST_TTL_MS)
      )
    );

    const created = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.create({
        data: {
          serviceId: service.id,
          creatorId: service.creatorId,
          clientId: user.id,
          agreedPriceInMinorUnits: service.priceInMinorUnits,
          currency: service.currency,
          durationMinutes: service.durationMinutes,
          bufferMinutes: service.bufferMinutes,
          status: BookingStatus.PendingReview,
          proposalStatus: BookingProposalStatus.None,
          requestedStartsAt: startsAt,
          requestedEndsAt: endsAt,
          clientTimezone: parsed.clientTimezone,
          creatorTimezone: service.creator.timezone || "UTC",
          requestExpiresAt,
          projectTitle: parsed.projectTitle,
          projectBrief: parsed.projectBrief,
          requestedDeliverables: parsed.requestedDeliverables,
          customDeliverableNotes: parsed.customDeliverableNotes || null,
          referenceUrl: parsed.referenceUrl || null,
          targetDeadline: parsed.targetDeadline || null,
          clientName: parsed.clientName || user.displayName,
          clientEmail: parsed.clientEmail || user.email,
          clientOrganization: parsed.clientOrganization || null,
          scheduledDateLabel: parsed.preferredDate,
          timeSlotLabel: parsed.timeSlot,
          originalDateLabel: parsed.preferredDate,
          originalSlotLabel: parsed.timeSlot,
          clientNotes: notesText,
        },
        include: BOOKING_INCLUDE,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: booking.id,
          actorId: user.id,
          actorRole: BookingActor.Client,
          action: "BOOKING_REQUESTED",
          fromStatus: null,
          toStatus: BookingStatus.PendingReview,
          payload: {
            preferredDate: parsed.preferredDate,
            timeSlot: parsed.timeSlot,
            projectTitle: parsed.projectTitle,
          },
        },
      });

      await createBookingNotification(tx, {
        userId: service.creatorId,
        actorId: user.id,
        bookingId: booking.id,
        type: NotificationType.BookingRequested,
        message: `${user.displayName} requested "${service.title}" for ${parsed.preferredDate} (${parsed.timeSlot}).`,
      });

      return booking;
    });

    const result = serializeBooking(created, user.id);
    return apiSuccess(
      {
        booking: result,
        statusLabel: mapDbStatusToFrontendStatus(created.status),
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
