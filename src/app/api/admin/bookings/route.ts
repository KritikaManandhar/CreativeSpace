import { NextRequest } from "next/server";
import { BookingStatus } from "@prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import {
  ACTIVE_BOOKING_STATUSES,
  CANCELLED_OR_EXPIRED_BOOKING_STATUSES,
  requireAdminApi,
} from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const statusFilter = (searchParams.get("status") || "all").toLowerCase();

    const where: any = {};
    if (statusFilter === "active") {
      where.status = { in: ACTIVE_BOOKING_STATUSES };
    } else if (statusFilter === "completed") {
      where.status = BookingStatus.Completed;
    } else if (statusFilter === "closed") {
      where.status = { in: CANCELLED_OR_EXPIRED_BOOKING_STATUSES };
    }

    const [bookings, totalBookings, activeBookings, completedBookings, closedBookings] =
      await Promise.all([
        prisma.booking.findMany({
          where,
          select: {
            id: true,
            status: true,
            projectTitle: true,
            agreedPriceInMinorUnits: true,
            currency: true,
            durationMinutes: true,
            scheduledDateLabel: true,
            timeSlotLabel: true,
            requestedStartsAt: true,
            confirmedAt: true,
            completedAt: true,
            createdAt: true,
            service: { select: { id: true, title: true, category: true } },
            creator: { select: { id: true, username: true, displayName: true } },
            client: { select: { id: true, username: true, displayName: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.booking.count(),
        prisma.booking.count({ where: { status: { in: ACTIVE_BOOKING_STATUSES } } }),
        prisma.booking.count({ where: { status: BookingStatus.Completed } }),
        prisma.booking.count({ where: { status: { in: CANCELLED_OR_EXPIRED_BOOKING_STATUSES } } }),
      ]);

    return apiSuccess({
      summary: {
        totalBookings,
        activeBookings,
        completedBookings,
        closedBookings,
      },
      bookings: bookings.map((b) => ({
        ...b,
        agreedPriceInMinorUnits: Number(b.agreedPriceInMinorUnits),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
