import { NextRequest } from "next/server";
import { BookingActor } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { CreateBookingMessageSchema } from "@/lib/validations/booking";
import {
  USER_PUBLIC_SELECT,
  canAccessMessaging,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };

/**
 * GET /api/bookings/[id]/messages
 * Scoped private 1-on-1 booking conversation:
 * - Only the service provider (creatorId) and the specific client (clientId) are participants
 * - Messaging is LOCKED (403) while status is PendingReview; competing pending clients NEVER get access
 * - Unlocks at Selected and remains active in Confirmed
 * - Read-only in terminal states (Completed, Declined/Cancelled if previously unlocked)
 */
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const booking = await prisma.booking.findUnique({
      where: { id: params.id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          include: {
            sender: { select: USER_PUBLIC_SELECT },
          },
        },
      },
    });

    if (!booking) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    if (booking.creatorId !== user.id && booking.clientId !== user.id) {
      return apiError(
        "FORBIDDEN",
        "Only the service provider and selected client can access this conversation",
        403
      );
    }

    const access = canAccessMessaging({
      status: booking.status,
      selectedAt: booking.selectedAt,
      confirmedAt: booking.confirmedAt,
      messages: booking.messages,
    });

    if (!access.allowed) {
      return apiError(
        "MESSAGING_LOCKED",
        access.reason || "Private messaging is not unlocked for this booking",
        403
      );
    }

    return apiSuccess({
      bookingId: booking.id,
      isReadOnly: access.readOnly,
      readOnlyReason: access.reason,
      messages: booking.messages.map((msg) => ({
        id: msg.id,
        senderId: msg.senderId,
        senderName: msg.sender.displayName,
        senderHandle: msg.sender.username,
        senderAvatarUrl: msg.sender.avatarUrl ?? null,
        senderRole:
          msg.senderRole === BookingActor.Creator
            ? ("creator" as const)
            : ("client" as const),
        content: msg.content,
        timestamp: msg.createdAt.toISOString(),
        ...(msg.attachmentUrl ? { attachmentUrl: msg.attachmentUrl } : {}),
        ...(msg.attachmentType ? { attachmentType: msg.attachmentType } : {}),
        ...(msg.attachmentCaption
          ? { attachmentCaption: msg.attachmentCaption }
          : {}),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/bookings/[id]/messages
 * Sends a text or ordinary attachment message (e.g. QR code image or external arrangement instructions)
 * within an active Selected or Confirmed booking conversation.
 */
export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const booking = await prisma.booking.findUnique({
      where: { id: params.id },
      include: {
        messages: { select: { id: true }, take: 1 },
      },
    });

    if (!booking) {
      return apiError("NOT_FOUND", "Booking not found", 404);
    }

    const isCreator = booking.creatorId === user.id;
    const isClient = booking.clientId === user.id;
    if (!isCreator && !isClient) {
      return apiError(
        "FORBIDDEN",
        "Only the service provider and selected client can send messages here",
        403
      );
    }

    const access = canAccessMessaging({
      status: booking.status,
      selectedAt: booking.selectedAt,
      confirmedAt: booking.confirmedAt,
      messages: booking.messages,
    });

    if (!access.allowed) {
      return apiError(
        "MESSAGING_LOCKED",
        access.reason || "Private messaging unlocks once the creator selects this booking",
        403
      );
    }

    if (access.readOnly) {
      return apiError(
        "READ_ONLY",
        access.reason || "This conversation is read-only because the booking has reached a terminal state",
        403
      );
    }

    const body = await req.json();
    const parsed = CreateBookingMessageSchema.parse(body);

    const created = await prisma.bookingMessage.create({
      data: {
        bookingId: booking.id,
        senderId: user.id,
        senderRole: isCreator ? BookingActor.Creator : BookingActor.Client,
        content: parsed.content.trim(),
        attachmentUrl: parsed.attachmentUrl?.trim() || null,
        attachmentType: parsed.attachmentUrl
          ? parsed.attachmentType || "image"
          : null,
        attachmentCaption: parsed.attachmentCaption?.trim() || null,
      },
      include: {
        sender: { select: USER_PUBLIC_SELECT },
      },
    });

    return apiSuccess(
      {
        message: {
          id: created.id,
          senderId: created.senderId,
          senderName: created.sender.displayName,
          senderHandle: created.sender.username,
          senderAvatarUrl: created.sender.avatarUrl ?? null,
          senderRole: isCreator ? ("creator" as const) : ("client" as const),
          content: created.content,
          timestamp: created.createdAt.toISOString(),
          ...(created.attachmentUrl
            ? { attachmentUrl: created.attachmentUrl }
            : {}),
          ...(created.attachmentType
            ? { attachmentType: created.attachmentType }
            : {}),
          ...(created.attachmentCaption
            ? { attachmentCaption: created.attachmentCaption }
            : {}),
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
