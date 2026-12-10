import { NextRequest } from "next/server";
import { SlotReservationStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { cleanupUnreferencedUploadcareFiles } from "@/lib/uploadcare";
import { UpdateServiceSchema } from "@/lib/validations/service";
import {
  USER_PUBLIC_SELECT,
  parseDurationFromLabel,
  serializeService,
  toMinorUnits,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * GET /api/services/[id]
 * Returns full details of a published service (or creator's own draft/paused service)
 * plus protected/confirmed slot windows for client scheduling UI.
 */
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    const service = await prisma.creatorService.findUnique({
      where: { id: params.id },
      include: {
        creator: { select: USER_PUBLIC_SELECT },
      },
    });

    if (!service) {
      return apiError("NOT_FOUND", "Service not found", 404);
    }

    if (service.isRemoved && user?.role !== "ADMIN") {
      return apiError("NOT_FOUND", "This service has been removed for violating platform policies", 404);
    }

    const isOwner = Boolean(user && user.id === service.creatorId);
    if (!service.isActive && !isOwner && user?.role !== "ADMIN") {
      return apiError("NOT_FOUND", "Service not found", 404);
    }

    // Active ConfirmedSlot + active negotiation reservations prevent double-booking confirmed/protected times,
    // while non-negotiating PendingReview requests do NOT appear here so multiple clients can request open slots.
    const activeReservations = await prisma.bookingSlotReservation.findMany({
      where: {
        creatorId: service.creatorId,
        status: SlotReservationStatus.Active,
        endsAt: { gt: new Date() },
      },
      select: {
        id: true,
        slotType: true,
        startsAt: true,
        endsAt: true,
        bufferMinutes: true,
      },
      orderBy: { startsAt: "asc" },
    });

    return apiSuccess({
      service: serializeService(service),
      protectedSlots: activeReservations.map((r) => ({
        id: r.id,
        slotType: r.slotType,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        bufferMinutes: r.bufferMinutes,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * PATCH /api/services/[id]
 * Creator-only update for a service.
 */
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.creatorService.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return apiError("NOT_FOUND", "Service not found", 404);
    }

    if (existing.creatorId !== user.id) {
      return apiError("FORBIDDEN", "Only the service creator can modify this service", 403);
    }

    const body = await req.json();
    const parsed = UpdateServiceSchema.parse(body);

    const nextDescription =
      parsed.fullDescription ?? parsed.description ?? undefined;

    const nextDurationMinutes =
      parsed.durationMinutes !== undefined || parsed.estimatedDuration !== undefined
        ? parseDurationFromLabel(
            parsed.estimatedDuration ?? existing.estimatedDuration,
            parsed.durationMinutes
          )
        : undefined;

    const nextPriceMinor =
      parsed.priceAmount !== undefined || parsed.priceInMinorUnits !== undefined
        ? toMinorUnits(parsed.priceAmount, parsed.priceInMinorUnits)
        : undefined;

    const nextIsActive =
      parsed.isPublished !== undefined
        ? parsed.isPublished
        : parsed.isActive !== undefined
        ? parsed.isActive
        : undefined;

    const updated = await prisma.creatorService.update({
      where: { id: params.id },
      data: {
        ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        ...(parsed.category !== undefined ? { category: parsed.category } : {}),
        ...(parsed.shortDescription !== undefined
          ? { shortDescription: parsed.shortDescription }
          : {}),
        ...(nextDescription !== undefined ? { description: nextDescription } : {}),
        ...(parsed.coverUrl !== undefined ? { coverUrl: parsed.coverUrl } : {}),
        ...(parsed.coverAlt !== undefined ? { coverAlt: parsed.coverAlt } : {}),
        ...(parsed.pricingModel !== undefined
          ? { pricingModel: parsed.pricingModel }
          : {}),
        ...(nextDurationMinutes !== undefined
          ? { durationMinutes: nextDurationMinutes }
          : {}),
        ...(parsed.estimatedDuration !== undefined
          ? { estimatedDuration: parsed.estimatedDuration }
          : {}),
        ...(nextPriceMinor !== undefined
          ? { priceInMinorUnits: nextPriceMinor }
          : {}),
        ...(parsed.currency !== undefined
          ? { currency: parsed.currency.toUpperCase() }
          : {}),
        ...(parsed.bufferMinutes !== undefined
          ? { bufferMinutes: parsed.bufferMinutes }
          : {}),
        ...(parsed.minNoticeHours !== undefined
          ? { minNoticeHours: parsed.minNoticeHours }
          : {}),
        ...(parsed.maxAdvanceDays !== undefined
          ? { maxAdvanceDays: parsed.maxAdvanceDays }
          : {}),
        ...(parsed.availabilityStatus !== undefined
          ? { availabilityStatus: parsed.availabilityStatus }
          : {}),
        ...(parsed.availabilityDetail !== undefined
          ? { availabilityDetail: parsed.availabilityDetail }
          : {}),
        ...(parsed.sessionFormat !== undefined
          ? { sessionFormat: parsed.sessionFormat }
          : {}),
        ...(parsed.revisionsIncluded !== undefined
          ? { revisionsIncluded: parsed.revisionsIncluded }
          : {}),
        ...(parsed.deliverables !== undefined
          ? { deliverables: parsed.deliverables }
          : {}),
        ...(parsed.availabilitySlots !== undefined
          ? { availabilitySlots: parsed.availabilitySlots }
          : {}),
        ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
      },
      include: {
        creator: { select: USER_PUBLIC_SELECT },
      },
    });

    if (parsed.coverUrl !== undefined && existing.coverUrl && existing.coverUrl !== updated.coverUrl) {
      await cleanupUnreferencedUploadcareFiles([existing.coverUrl]);
    }

    return apiSuccess({ service: serializeService(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * DELETE /api/services/[id]
 * Creator-only delete. Archives if historical bookings reference this service.
 */
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const existing = await prisma.creatorService.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return apiError("NOT_FOUND", "Service not found", 404);
    }

    if (existing.creatorId !== user.id) {
      return apiError("FORBIDDEN", "Only the service creator can delete this service", 403);
    }

    const bookingsCount = await prisma.booking.count({
      where: { serviceId: params.id },
    });

    if (bookingsCount > 0) {
      const archived = await prisma.creatorService.update({
        where: { id: params.id },
        data: {
          isActive: false,
          availabilityStatus: "Paused",
        },
        include: {
          creator: { select: USER_PUBLIC_SELECT },
        },
      });
      return apiSuccess({
        deleted: false,
        archived: true,
        service: serializeService(archived),
      });
    }

    await prisma.creatorService.delete({
      where: { id: params.id },
    });

    if (existing.coverUrl) {
      await cleanupUnreferencedUploadcareFiles([existing.coverUrl]);
    }

    return apiSuccess({
      deleted: true,
      archived: false,
      id: params.id,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
