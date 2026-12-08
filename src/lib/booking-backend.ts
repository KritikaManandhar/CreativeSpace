import {
  BookingActor,
  BookingProposalStatus,
  BookingStatus,
  NotificationType,
  Prisma,
  SlotReservationStatus,
  SlotReservationType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
export const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

export const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  timezone: true,
  disciplines: true,
} satisfies Prisma.UserSelect;

export const BOOKING_INCLUDE = {
  service: true,
  creator: { select: USER_PUBLIC_SELECT },
  client: { select: USER_PUBLIC_SELECT },
  negotiationEntries: { orderBy: { createdAt: "asc" as const } },
  messages: {
    orderBy: { createdAt: "asc" as const },
    include: {
      sender: { select: USER_PUBLIC_SELECT },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithRelations = Prisma.BookingGetPayload<{
  include: typeof BOOKING_INCLUDE;
}>;

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function clampDurationMinutes(value: number): number {
  if (!Number.isFinite(value)) return 60;
  return Math.max(5, Math.min(1440, Math.round(value)));
}

export function parseDurationFromLabel(
  label?: string | null,
  explicitMinutes?: number
): number {
  if (typeof explicitMinutes === "number" && Number.isFinite(explicitMinutes)) {
    return clampDurationMinutes(explicitMinutes);
  }
  if (!label) return 60;
  const normalized = label.toLowerCase();
  const numMatch = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 60;
  const num = Number(numMatch[1]);
  if (!Number.isFinite(num) || num <= 0) return 60;
  if (normalized.includes("day")) {
    return clampDurationMinutes(num * 480);
  }
  if (normalized.includes("hour") || normalized.includes("hr")) {
    return clampDurationMinutes(num * 60);
  }
  return clampDurationMinutes(num);
}

export function toMinorUnits(
  priceAmount?: number,
  priceInMinorUnits?: number
): bigint {
  if (typeof priceInMinorUnits === "number" && Number.isFinite(priceInMinorUnits)) {
    return BigInt(Math.max(0, Math.round(priceInMinorUnits)));
  }
  if (typeof priceAmount === "number" && Number.isFinite(priceAmount)) {
    return BigInt(Math.max(0, Math.round(priceAmount * 100)));
  }
  return BigInt(0);
}

export function minorUnitsToAmount(minorUnits: bigint): number {
  return Number(minorUnits) / 100;
}

function parseTimeTokenToMinutes(token: string): number | null {
  const cleaned = token.trim().toUpperCase();
  const m12 = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (m12) {
    let hours = parseInt(m12[1], 10);
    const mins = m12[2] ? parseInt(m12[2], 10) : 0;
    const ampm = m12[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (ampm === "AM") {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
    return hours * 60 + mins;
  }

  const m24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const hours = parseInt(m24[1], 10);
    const mins = parseInt(m24[2], 10);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }

  return null;
}

export function resolveSlotWindow(params: {
  dateStr: string;
  slotLabel: string;
  durationMinutes: number;
  explicitStartsAt?: string;
  explicitEndsAt?: string;
}): { startsAt: Date; endsAt: Date } {
  const { dateStr, slotLabel, durationMinutes, explicitStartsAt, explicitEndsAt } = params;

  if (explicitStartsAt && explicitEndsAt) {
    const s = new Date(explicitStartsAt);
    const e = new Date(explicitEndsAt);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && s < e) {
      return { startsAt: s, endsAt: e };
    }
  }

  const dateMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) {
    throw new AppError("VALIDATION_ERROR", "Date must be formatted as YYYY-MM-DD", 422);
  }
  const year = parseInt(dateMatch[1], 10);
  const month = parseInt(dateMatch[2], 10) - 1;
  const day = parseInt(dateMatch[3], 10);

  const normalizedSlot = slotLabel.replace(/[–—]/g, "-");
  const timeTokens =
    normalizedSlot.match(/\b\d{1,2}(?::\d{2})?\s*(?:AM|PM)\b|\b\d{1,2}:\d{2}\b/gi) || [];

  let startMin: number | null = null;
  let endMin: number | null = null;

  if (timeTokens.length >= 2) {
    startMin = parseTimeTokenToMinutes(timeTokens[0] || "");
    endMin = parseTimeTokenToMinutes(timeTokens[1] || "");
  } else if (timeTokens.length === 1) {
    startMin = parseTimeTokenToMinutes(timeTokens[0] || "");
  } else {
    const parts = normalizedSlot.split("-").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      startMin = parseTimeTokenToMinutes(parts[0]);
      endMin = parseTimeTokenToMinutes(parts[1]);
    } else if (parts.length === 1) {
      startMin = parseTimeTokenToMinutes(parts[0]);
    }
  }

  if (startMin === null) {
    const lower = slotLabel.toLowerCase();
    if (lower.includes("morning")) startMin = 9 * 60;
    else if (lower.includes("afternoon")) startMin = 13 * 60;
    else if (lower.includes("evening")) startMin = 17 * 60;
    else startMin = 9 * 60;
  }

  const safeDuration = clampDurationMinutes(durationMinutes || 60);
  const startsAtMs = Date.UTC(year, month, day, 0, startMin, 0, 0);
  let endsAtMs: number;

  if (endMin !== null && endMin > startMin) {
    endsAtMs = Date.UTC(year, month, day, 0, endMin, 0, 0);
  } else {
    endsAtMs = startsAtMs + safeDuration * 60 * 1000;
  }

  if (endsAtMs <= startsAtMs) {
    endsAtMs = startsAtMs + safeDuration * 60 * 1000;
  }

  return {
    startsAt: new Date(startsAtMs),
    endsAt: new Date(endsAtMs),
  };
}

export function windowsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
  bufferMinutes = 0
): boolean {
  const bufMs = Math.max(0, bufferMinutes) * 60 * 1000;
  return aStart.getTime() - bufMs < bEnd.getTime() && bStart.getTime() < aEnd.getTime() + bufMs;
}

export async function validateSlotNoticeAndConflicts(
  db: Prisma.TransactionClient | typeof prisma,
  params: {
    creatorId: string;
    startsAt: Date;
    endsAt: Date;
    minNoticeHours: number;
    maxAdvanceDays: number;
    bufferMinutes: number;
    excludeBookingId?: string;
    enforceNoticeWindow?: boolean;
  }
) {
  const {
    creatorId,
    startsAt,
    endsAt,
    minNoticeHours,
    maxAdvanceDays,
    bufferMinutes,
    excludeBookingId,
    enforceNoticeWindow = true,
  } = params;

  const now = Date.now();
  if (startsAt.getTime() <= now) {
    throw new AppError(
      "INVALID_BOOKING_TIME",
      "Requested booking slot must be in the future",
      422
    );
  }

  if (enforceNoticeWindow) {
    const earliestAllowed = now + Math.max(0, minNoticeHours) * 3600 * 1000;
    if (startsAt.getTime() < earliestAllowed) {
      throw new AppError(
        "MIN_NOTICE_VIOLATION",
        `This service requires at least ${minNoticeHours} hours advance notice`,
        422
      );
    }

    const latestAllowed = now + Math.max(1, maxAdvanceDays) * 24 * 3600 * 1000;
    if (startsAt.getTime() > latestAllowed) {
      throw new AppError(
        "MAX_ADVANCE_VIOLATION",
        `Bookings can be requested up to ${maxAdvanceDays} days in advance`,
        422
      );
    }
  }

  // Only Active reservations in booking_slot_reservations block a slot:
  // ConfirmedSlot (confirmed bookings) + PrimaryRequest/TentativeAlternative (active negotiations).
  // Multiple competing PendingReview or non-negotiating Selected requests do NOT block each other.
  const activeReservations = await db.bookingSlotReservation.findMany({
    where: {
      creatorId,
      status: SlotReservationStatus.Active,
      ...(excludeBookingId ? { bookingId: { not: excludeBookingId } } : {}),
    },
  });

  const conflicting = activeReservations.find((res) =>
    windowsOverlap(
      startsAt,
      endsAt,
      res.startsAt,
      res.endsAt,
      Math.max(bufferMinutes, res.bufferMinutes)
    )
  );

  if (conflicting) {
    const reason =
      conflicting.slotType === SlotReservationType.ConfirmedSlot
        ? "This time slot is already reserved by a confirmed booking"
        : "This time slot is currently protected during an active alternative-time negotiation";
    throw new AppError("SLOT_CONFLICT", reason, 409);
  }
}

export function isActiveProposalStatus(status: BookingProposalStatus): boolean {
  return (
    status === BookingProposalStatus.Proposed ||
    status === BookingProposalStatus.ProposedByCreator ||
    status === BookingProposalStatus.ProposedByClient
  );
}

export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return (
    status === BookingStatus.Completed ||
    status === BookingStatus.DeclinedByCreator ||
    status === BookingStatus.DeclinedAlternativeByClient ||
    status === BookingStatus.Expired_RequestUnanswered ||
    status === BookingStatus.Expired_AlternativeUnanswered ||
    status === BookingStatus.CancelledByClient ||
    status === BookingStatus.CancelledByCreator ||
    status === BookingStatus.Cancelled_MutualAgreement
  );
}

export function isMessagingUnlockedStatus(status: BookingStatus): boolean {
  // PendingReview MUST NEVER grant messaging access.
  // Selected unlocks private 1-on-1 messaging; Confirmed retains active messaging;
  // Terminal states (Completed / Declined / Cancelled) retain read-only history if previously selected/confirmed
  // (we also verify in messages endpoint whether booking reached Selected/Confirmed or has prior messages).
  return (
    status === BookingStatus.Selected ||
    status === BookingStatus.Confirmed ||
    status === BookingStatus.Completed
  );
}

export function canAccessMessaging(booking: {
  status: BookingStatus;
  selectedAt?: Date | null;
  confirmedAt?: Date | null;
  messages?: unknown[];
}): { allowed: boolean; readOnly: boolean; reason?: string } {
  if (
    booking.status === BookingStatus.PendingReview ||
    booking.status === BookingStatus.AlternativeProposed
  ) {
    return {
      allowed: false,
      readOnly: true,
      reason:
        "Private messaging is only unlocked after the creator selects a booking request to proceed with.",
    };
  }

  if (
    booking.status === BookingStatus.Selected ||
    booking.status === BookingStatus.Confirmed
  ) {
    return { allowed: true, readOnly: false };
  }

  // Terminal states: Completed always read-only; Declined/Cancelled read-only only if it had previously unlocked messaging
  const hadUnlockedMessaging =
    booking.status === BookingStatus.Completed ||
    Boolean(booking.selectedAt) ||
    Boolean(booking.confirmedAt) ||
    Boolean(booking.messages && booking.messages.length > 0);

  if (hadUnlockedMessaging) {
    return {
      allowed: true,
      readOnly: true,
      reason: "This booking has reached a terminal state. Messaging is preserved in read-only mode.",
    };
  }

  return {
    allowed: false,
    readOnly: true,
    reason: "Private messaging was never unlocked for this declined or cancelled request.",
  };
}

export function mapDbStatusToFrontendStatus(
  status: BookingStatus
): "Pending" | "Selected" | "Confirmed" | "Completed" | "Declined" {
  switch (status) {
    case BookingStatus.PendingReview:
    case BookingStatus.AlternativeProposed:
      return "Pending";
    case BookingStatus.Selected:
      return "Selected";
    case BookingStatus.Confirmed:
      return "Confirmed";
    case BookingStatus.Completed:
      return "Completed";
    default:
      return "Declined";
  }
}

export function mapDbProposalStatusToFrontend(
  proposalStatus: BookingProposalStatus,
  proposalActor?: BookingActor | null
): "None" | "ProposedByCreator" | "ProposedByClient" | "Accepted" | "Declined" | "Expired" {
  switch (proposalStatus) {
    case BookingProposalStatus.ProposedByCreator:
      return "ProposedByCreator";
    case BookingProposalStatus.ProposedByClient:
      return "ProposedByClient";
    case BookingProposalStatus.Proposed:
      return proposalActor === BookingActor.Client
        ? "ProposedByClient"
        : "ProposedByCreator";
    case BookingProposalStatus.Accepted:
      return "Accepted";
    case BookingProposalStatus.Declined:
      return "Declined";
    case BookingProposalStatus.Expired:
      return "Expired";
    default:
      return "None";
  }
}

export function formatTimeWindowLabel(startsAt: Date, endsAt: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
  return `${fmt(startsAt)} – ${fmt(endsAt)}`;
}

export function formatDateYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Lazily expires any active alternative-time proposal past its 24h deadline.
 * Releases TentativeAlternative (S2) & negotiation PrimaryRequest (S1) guard reservations
 * while preserving the original slot (S1) and prior booking selection state.
 */
export async function syncExpiredProposalsForUser(userId: string) {
  const now = new Date();
  const expiredBookings = await prisma.booking.findMany({
    where: {
      OR: [{ creatorId: userId }, { clientId: userId }],
      proposalStatus: {
        in: [
          BookingProposalStatus.Proposed,
          BookingProposalStatus.ProposedByCreator,
          BookingProposalStatus.ProposedByClient,
        ],
      },
      alternativeProposalExpiresAt: { lte: now },
    },
    include: {
      creator: { select: { id: true, displayName: true, username: true } },
      client: { select: { id: true, displayName: true, username: true } },
    },
  });

  for (const bkg of expiredBookings) {
    await expireSingleBookingProposal(bkg.id);
  }
}

export async function expireSingleBookingProposal(bookingId: string) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const current = await tx.booking.findUnique({
      where: { id: bookingId },
    });

    if (
      !current ||
      !isActiveProposalStatus(current.proposalStatus) ||
      !current.alternativeProposalExpiresAt ||
      current.alternativeProposalExpiresAt > now
    ) {
      return current;
    }

    // Release S2 (TentativeAlternative) and non-confirmed negotiation hold on S1 (PrimaryRequest)
    await tx.bookingSlotReservation.updateMany({
      where: {
        bookingId,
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

    // Preserve prior selection state cleanly (if legacy AlternativeProposed, return to PendingReview)
    const nextStatus =
      current.status === BookingStatus.AlternativeProposed
        ? BookingStatus.PendingReview
        : current.status;

    const restoredDate =
      current.originalDateLabel ||
      current.scheduledDateLabel ||
      formatDateYmd(current.requestedStartsAt);
    const restoredSlot =
      current.originalSlotLabel ||
      current.timeSlotLabel ||
      formatTimeWindowLabel(current.requestedStartsAt, current.requestedEndsAt);

    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: nextStatus,
        proposalStatus: BookingProposalStatus.Expired,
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
    });

    await tx.bookingNegotiationEntry.create({
      data: {
        bookingId,
        actorId: null,
        actorRole: BookingActor.System,
        actorName: "System",
        actorHandle: "system",
        action: "expired",
        proposedDate:
          current.alternativeDateLabel ||
          (current.alternativeStartsAt ? formatDateYmd(current.alternativeStartsAt) : restoredDate),
        proposedSlot:
          current.alternativeSlotLabel ||
          (current.alternativeStartsAt && current.alternativeEndsAt
            ? formatTimeWindowLabel(current.alternativeStartsAt, current.alternativeEndsAt)
            : restoredSlot),
        note: "Alternative-time proposal expired after 24 hours; original slot restored.",
        expiresAt: current.alternativeProposalExpiresAt,
      },
    });

    await tx.bookingHistory.create({
      data: {
        bookingId,
        actorId: null,
        actorRole: BookingActor.System,
        action: "PROPOSAL_EXPIRED",
        fromStatus: current.status,
        toStatus: nextStatus,
        payload: {
          restoredDate,
          restoredSlot,
        },
      },
    });

    return updated;
  });
}

export function normalizeServiceCoverUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const publicBucketMatch = trimmed.match(/\/storage\/v1\/object\/public\/[^/]+\/((?:posts|services)\/[^?#]+)/);
  if (publicBucketMatch && publicBucketMatch[1]) {
    try {
      const decodedPath = decodeURIComponent(publicBucketMatch[1]);
      return `/api/services/cover?path=${encodeURIComponent(decodedPath)}`;
    } catch {
      return `/api/services/cover?path=${encodeURIComponent(publicBucketMatch[1])}`;
    }
  }
  return trimmed;
}
export function serializeService(svc: any) {
  const deliverables = parseStringArray(svc.deliverables);
  const availabilitySlots = parseStringArray(svc.availabilitySlots);
  const priceAmount = minorUnitsToAmount(svc.priceInMinorUnits ?? BigInt(0));

  return {
    id: svc.id,
    creatorId: svc.creatorId,
    creator: svc.creator
      ? {
          id: svc.creator.id,
          username: svc.creator.username,
          displayName: svc.creator.displayName,
          avatarUrl: svc.creator.avatarUrl ?? null,
          bio: svc.creator.bio ?? null,
          timezone: svc.creator.timezone ?? "UTC",
          disciplines: parseStringArray(svc.creator.disciplines),
        }
      : undefined,
    title: svc.title,
    category: svc.category || "General",
    shortDescription: svc.shortDescription || svc.description?.slice(0, 180) || "",
    fullDescription: svc.description,
    description: svc.description,
    coverUrl: normalizeServiceCoverUrl(svc.coverUrl),
    coverAlt: svc.coverAlt ?? null,
    pricingModel: svc.pricingModel || "Fixed price",
    priceAmount,
    priceInMinorUnits: String(svc.priceInMinorUnits ?? 0),
    currency: svc.currency || "USD",
    durationMinutes: svc.durationMinutes,
    estimatedDuration: svc.estimatedDuration || `${svc.durationMinutes} mins`,
    bufferMinutes: svc.bufferMinutes,
    minNoticeHours: svc.minNoticeHours,
    minNotice:
      svc.minNoticeHours === 0
        ? "Same day allowed"
        : `${svc.minNoticeHours} hours notice`,
    maxAdvanceDays: svc.maxAdvanceDays,
    availabilityStatus: svc.availabilityStatus || "Available",
    availabilityDetail: svc.availabilityDetail || "Flexible scheduling",
    sessionFormat: svc.sessionFormat || "Remote / Async",
    revisionsIncluded: svc.revisionsIncluded || "2 revisions included",
    deliverables,
    availabilitySlots,
    isPublished: svc.isActive,
    isActive: svc.isActive,
    createdAt: svc.createdAt instanceof Date ? svc.createdAt.toISOString() : svc.createdAt,
    updatedAt: svc.updatedAt instanceof Date ? svc.updatedAt.toISOString() : svc.updatedAt,
  };
}

export function serializeBooking(booking: BookingWithRelations, viewerUserId?: string) {
  const requestedDeliverables = parseStringArray(booking.requestedDeliverables);
  const serviceDeliverables = parseStringArray(booking.service.deliverables);
  const deliverables =
    requestedDeliverables.length > 0 ? requestedDeliverables : serviceDeliverables;

  const originalDate =
    booking.originalDateLabel || formatDateYmd(booking.requestedStartsAt);
  const originalSlot =
    booking.originalSlotLabel ||
    formatTimeWindowLabel(booking.requestedStartsAt, booking.requestedEndsAt);

  const scheduledDate = booking.scheduledDateLabel || originalDate;
  const timeSlot = booking.timeSlotLabel || originalSlot;

  const nowMs = Date.now();
  const has48HourReminder =
    booking.status === BookingStatus.Selected &&
    booking.selectedAt != null &&
    nowMs - booking.selectedAt.getTime() >= FORTY_EIGHT_HOURS_MS;

  const messagingAccess = canAccessMessaging({
    status: booking.status,
    selectedAt: booking.selectedAt,
    confirmedAt: booking.confirmedAt,
    messages: booking.messages,
  });

  const isParticipant =
    !viewerUserId ||
    viewerUserId === booking.creatorId ||
    viewerUserId === booking.clientId;

  const visibleMessages =
    isParticipant && messagingAccess.allowed
      ? booking.messages.map((msg) => ({
          id: msg.id,
          senderId: msg.senderId,
          senderName: msg.sender.displayName,
          senderHandle: msg.sender.username,
          senderRole:
            msg.senderRole === BookingActor.Creator ? ("creator" as const) : ("client" as const),
          content: msg.content,
          timestamp: msg.createdAt.toISOString(),
          ...(msg.attachmentUrl ? { attachmentUrl: msg.attachmentUrl } : {}),
          ...(msg.attachmentType
            ? { attachmentType: msg.attachmentType as "image" | "qr_code" | "file" }
            : {}),
          ...(msg.attachmentCaption ? { attachmentCaption: msg.attachmentCaption } : {}),
        }))
      : [];

  const displayClientName = booking.clientName || booking.client.displayName;
  const clientInitials =
    displayClientName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "CL";

  return {
    id: booking.id,
    ...(viewerUserId
      ? {
          direction:
            booking.creatorId === viewerUserId
              ? ("incoming" as const)
              : ("outgoing" as const),
        }
      : {}),
    creatorId: booking.creatorId,
    creatorName: booking.creator.displayName,
    creatorHandle: booking.creator.username,
    creatorAvatarUrl: booking.creator.avatarUrl ?? null,
    creatorAvatarTone: "#3B4A44",
    clientId: booking.clientId,
    clientName: displayClientName,
    clientHandle: booking.client.username,
    clientRole: booking.clientOrganization || "Client",
    clientInitials,
    clientAvatarTone: "#203B35",
    clientAvatarAccent: "#C8BDE0",
    clientAvatarUrl: booking.client.avatarUrl ?? null,
    clientEmail: booking.clientEmail ?? undefined,
    clientOrganization: booking.clientOrganization ?? undefined,
    serviceId: booking.serviceId,
    serviceTitle: booking.service.title,
    serviceCategory: booking.service.category,
    serviceAvailabilitySlots: parseStringArray(booking.service.availabilitySlots),
    priceAmount: minorUnitsToAmount(booking.agreedPriceInMinorUnits),
    priceInMinorUnits: String(booking.agreedPriceInMinorUnits),
    currency: booking.currency,
    durationMinutes: booking.durationMinutes,
    deliverables,
    sessionFormat: booking.service.sessionFormat,
    // Dual status metadata (frontend-friendly + canonical DB status)
    status: mapDbStatusToFrontendStatus(booking.status),
    dbStatus: booking.status,
    dateRequested: booking.createdAt.toISOString(),
    requestedStartsAt: booking.requestedStartsAt.toISOString(),
    requestedEndsAt: booking.requestedEndsAt.toISOString(),
    confirmedStartsAt: booking.confirmedStartsAt?.toISOString() ?? null,
    confirmedEndsAt: booking.confirmedEndsAt?.toISOString() ?? null,
    scheduledDate,
    timeSlot,
    originalDate,
    originalSlot,
    clientTimezone: booking.clientTimezone,
    creatorTimezone: booking.creatorTimezone,
    projectTitle: booking.projectTitle || booking.service.title,
    projectBrief: booking.projectBrief || booking.clientNotes || "",
    clientNote: booking.clientNotes || booking.projectBrief || "",
    customDeliverableNotes: booking.customDeliverableNotes ?? undefined,
    referenceUrl: booking.referenceUrl ?? undefined,
    targetDeadline: booking.targetDeadline ?? undefined,
    // Negotiation state
    proposalStatus: mapDbProposalStatusToFrontend(
      booking.proposalStatus,
      booking.proposalActor
    ),
    dbProposalStatus: booking.proposalStatus,
    proposedAlternativeDate: booking.alternativeDateLabel ?? undefined,
    proposedAlternativeSlot: booking.alternativeSlotLabel ?? undefined,
    alternativeStartsAt: booking.alternativeStartsAt?.toISOString() ?? null,
    alternativeEndsAt: booking.alternativeEndsAt?.toISOString() ?? null,
    proposalExpiresAt: booking.alternativeProposalExpiresAt?.toISOString() ?? undefined,
    proposalCounter: booking.proposalCounter,
    negotiationHistory: booking.negotiationEntries.map((entry) => ({
      id: entry.id,
      actor:
        entry.actorRole === BookingActor.Creator
          ? ("creator" as const)
          : entry.actorRole === BookingActor.Client
          ? ("client" as const)
          : ("system" as const),
      actorName: entry.actorName,
      actorHandle: entry.actorHandle,
      action: entry.action,
      proposedDate: entry.proposedDate,
      proposedSlot: entry.proposedSlot,
      note: entry.note ?? undefined,
      timestamp: entry.createdAt.toISOString(),
      expiresAt: entry.expiresAt?.toISOString() ?? undefined,
    })),
    // Selection & Reminders
    selectedAt: booking.selectedAt?.toISOString() ?? undefined,
    confirmedAt: booking.confirmedAt?.toISOString() ?? undefined,
    completedAt: booking.completedAt?.toISOString() ?? undefined,
    cancelledAt: booking.cancelledAt?.toISOString() ?? undefined,
    cancellationReason: booking.cancellationReason ?? undefined,
    has48HourReminder,
    // Scoped Messaging Metadata
    messagingUnlocked: messagingAccess.allowed,
    messagingReadOnly: messagingAccess.readOnly,
    messagingLockReason: messagingAccess.reason,
    messages: visibleMessages,
    version: booking.version,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}

export async function createBookingNotification(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    actorId: string;
    bookingId: string;
    type: NotificationType;
    message?: string;
  }
) {
  await tx.notification.create({
    data: {
      userId: params.userId,
      relatedUserId: params.actorId,
      relatedBookingId: params.bookingId,
      type: params.type,
    },
  });
}
