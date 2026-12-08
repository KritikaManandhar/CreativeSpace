import { NextRequest } from "next/server";
import {
  BookingStatus,
  SlotReservationStatus,
  SlotReservationType,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import type { ConfirmedSlotWindow } from "@/lib/service-slots";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

/**
 * GET /api/bookings/availability
 * Returns anonymized confirmed-booked time windows for a creator (by `bookingId`, `serviceId`, or `creatorId`)
 * so both the client booking flow and alternative-time proposal modal can disable confirmed slots
 * and highlight fully-booked days on the calendar.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const bookingId = searchParams.get("bookingId")?.trim();
    const serviceId = searchParams.get("serviceId")?.trim();
    const creatorId = searchParams.get("creatorId")?.trim();

    if (!bookingId && !serviceId && !creatorId) {
      return apiError(
        "VALIDATION_ERROR",
        "One of bookingId, serviceId, or creatorId is required",
        400
      );
    }

    let targetCreatorId: string | null = null;
    let durationMinutes = 60;
    let bufferMinutes = 0;

    if (bookingId) {
      if (!isUuid(bookingId)) {
        return apiError("VALIDATION_ERROR", "Invalid bookingId", 400);
      }
      const user = await getCurrentUser();
      if (!user) {
        return apiError("UNAUTHORIZED", "Authentication required", 401);
      }

      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          creatorId: true,
          clientId: true,
          durationMinutes: true,
          bufferMinutes: true,
        },
      });
      if (!booking) {
        return apiError("NOT_FOUND", "Booking not found", 404);
      }
      if (booking.creatorId !== user.id && booking.clientId !== user.id) {
        return apiError("FORBIDDEN", "Not authorized for this booking", 403);
      }
      targetCreatorId = booking.creatorId;
      durationMinutes = booking.durationMinutes;
      bufferMinutes = booking.bufferMinutes;
    } else if (serviceId) {
      if (!isUuid(serviceId)) {
        return apiError("VALIDATION_ERROR", "Invalid serviceId", 400);
      }
      const user = await getCurrentUser();
      const service = await prisma.creatorService.findUnique({
        where: { id: serviceId },
        select: {
          creatorId: true,
          isActive: true,
          durationMinutes: true,
          bufferMinutes: true,
        },
      });
      if (!service) {
        return apiError("NOT_FOUND", "Service not found", 404);
      }
      const isOwner = Boolean(user && user.id === service.creatorId);
      if (!service.isActive && !isOwner) {
        return apiError("NOT_FOUND", "Service not found", 404);
      }
      targetCreatorId = service.creatorId;
      durationMinutes = service.durationMinutes;
      bufferMinutes = service.bufferMinutes;
    } else if (creatorId) {
      if (!isUuid(creatorId)) {
        return apiError("VALIDATION_ERROR", "Invalid creatorId", 400);
      }
      const creator = await prisma.user.findUnique({
        where: { id: creatorId },
        select: { id: true },
      });
      if (!creator) {
        return apiError("NOT_FOUND", "Creator not found", 404);
      }
      targetCreatorId = creator.id;
    }

    if (!targetCreatorId) {
      return apiError("NOT_FOUND", "Creator not found", 404);
    }

    // Keep confirmed slots from start of UTC yesterday so active calendar days stay accurate
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [confirmedReservations, confirmedBookings] = await Promise.all([
      prisma.bookingSlotReservation.findMany({
        where: {
          creatorId: targetCreatorId,
          slotType: SlotReservationType.ConfirmedSlot,
          status: SlotReservationStatus.Active,
          endsAt: { gt: cutoff },
        },
        select: {
          startsAt: true,
          endsAt: true,
          bufferMinutes: true,
        },
        orderBy: { startsAt: "asc" },
      }),
      prisma.booking.findMany({
        where: {
          creatorId: targetCreatorId,
          status: BookingStatus.Confirmed,
          OR: [
            { confirmedEndsAt: { gt: cutoff } },
            { confirmedEndsAt: null, requestedEndsAt: { gt: cutoff } },
          ],
        },
        select: {
          confirmedStartsAt: true,
          confirmedEndsAt: true,
          requestedStartsAt: true,
          requestedEndsAt: true,
          bufferMinutes: true,
        },
        orderBy: { requestedStartsAt: "asc" },
      }),
    ]);

    const seen = new Set<string>();
    const confirmedSlots: ConfirmedSlotWindow[] = [];

    const addWindow = (startsAt: Date, endsAt: Date, windowBuffer: number) => {
      const startIso = startsAt.toISOString();
      const endIso = endsAt.toISOString();
      const key = `${startIso}|${endIso}|${windowBuffer}`;
      if (seen.has(key)) return;
      seen.add(key);
      confirmedSlots.push({
        startsAt: startIso,
        endsAt: endIso,
        bufferMinutes: windowBuffer,
      });
    };

    for (const res of confirmedReservations) {
      addWindow(res.startsAt, res.endsAt, res.bufferMinutes);
    }

    for (const b of confirmedBookings) {
      const s = b.confirmedStartsAt ?? b.requestedStartsAt;
      const e = b.confirmedEndsAt ?? b.requestedEndsAt;
      if (s && e) {
        addWindow(s, e, b.bufferMinutes);
      }
    }

    confirmedSlots.sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    );

    return apiSuccess({
      confirmedSlots,
      durationMinutes,
      bufferMinutes,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
