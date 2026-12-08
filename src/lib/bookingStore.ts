"use client";

export type BookingStatus =
  | "Pending"
  | "Selected"
  | "Confirmed"
  | "Completed"
  | "Declined";

export type BookingProposalStatus =
  | "None"
  | "ProposedByCreator"
  | "ProposedByClient"
  | "Accepted"
  | "Declined"
  | "Expired";

export interface BookingNegotiationEntry {
  id: string;
  actor: "creator" | "client";
  actorName: string;
  actorHandle: string;
  action: "proposed" | "counter_proposed" | "accepted" | "declined" | "expired";
  proposedDate: string;
  proposedSlot: string;
  note?: string;
  timestamp: string;
  expiresAt: string; // ISO string 24h
}

export interface BookingMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderRole: "creator" | "client";
  content: string;
  timestamp: string;
  attachmentUrl?: string;
  attachmentType?: "image" | "qr_code" | "file";
  attachmentCaption?: string;
}

export interface UnifiedBookingItem {
  id: string;
  direction: "incoming" | "outgoing";
  // Provider / Creator Info
  creatorName: string;
  creatorHandle: string;
  creatorRole?: string;
  creatorAvatarUrl?: string | null;
  creatorAvatarTone?: string;
  // Client Info
  clientName: string;
  clientHandle: string;
  clientRole: string;
  clientInitials: string;
  clientAvatarTone: string;
  clientAvatarAccent: string;
  clientAvatarUrl?: string | null;
  clientEmail?: string;
  // Service Info
  serviceId: string;
  serviceTitle: string;
  serviceCategory: string;
  serviceAvailabilitySlots?: string[];
  priceAmount: number;
  currency: string;
  deliverables: string[];
  sessionFormat: string;
  // Canonical Booking Status & Scheduled Slots
  status: BookingStatus;
  dateRequested: string;
  scheduledDate: string; // Active slot date (S1 or accepted S2)
  timeSlot: string; // Active slot time window
  originalDate: string; // Original S1 date
  originalSlot: string; // Original S1 slot
  clientNote: string;
  referenceUrl?: string;
  targetDeadline?: string;
  customDeliverableNotes?: string;
  // Alternative-Time Negotiation
  proposalStatus: BookingProposalStatus;
  proposedAlternativeDate?: string; // Active S2 date
  proposedAlternativeSlot?: string; // Active S2 slot
  proposalExpiresAt?: string; // ISO timestamp
  negotiationHistory: BookingNegotiationEntry[];
  // Single 48-Hour Informational Reminder
  selectedAt?: string;
  has48HourReminder?: boolean;
  // Scoped Contextual Messaging
  messages: BookingMessage[];
}

const STORAGE_KEY = "creativespace_unified_bookings_v3";

export const SEED_UNIFIED_BOOKINGS: UnifiedBookingItem[] = [];

/** Read all unified bookings from storage or memory seed */
export function getStoredBookings(): UnifiedBookingItem[] {
  if (typeof window === "undefined") {
    return SEED_UNIFIED_BOOKINGS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_UNIFIED_BOOKINGS));
      return SEED_UNIFIED_BOOKINGS;
    }
    const parsed: UnifiedBookingItem[] = JSON.parse(raw);
    const existingIds = new Set(parsed.map((b) => b.id));
    let hasNew = false;
    for (const seed of SEED_UNIFIED_BOOKINGS) {
      if (!existingIds.has(seed.id)) {
        parsed.push(seed);
        hasNew = true;
      }
    }
    if (hasNew) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return SEED_UNIFIED_BOOKINGS;
  }
}

/** Save unified bookings to storage and notify listeners */
export function saveStoredBookings(bookings: UnifiedBookingItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    window.dispatchEvent(
      new CustomEvent("creativespace_bookings_updated", { detail: bookings })
    );
  } catch {
    // safe fallback
  }
}

/** Subscribe to unified bookings changes across components and storage */
export function subscribeToBookings(
  callback: (bookings: UnifiedBookingItem[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<UnifiedBookingItem[]>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getStoredBookings());
    }
  };
  window.addEventListener("creativespace_bookings_updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("creativespace_bookings_updated", handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Confirm a selected booking manually:
 * - Updates the target booking to Confirmed.
 * - Reserves the agreed time slot.
 * - Closes competing pending requests for that slot.
 * - Preserves the booking conversation history.
 */
export function confirmBookingAndCloseCompeting(
  bookings: UnifiedBookingItem[],
  bookingId: string
): { updatedBookings: UnifiedBookingItem[]; closedCount: number } {
  const target = bookings.find((b) => b.id === bookingId);
  if (!target) return { updatedBookings: bookings, closedCount: 0 };

  let closedCount = 0;
  const targetDate = target.scheduledDate;
  const targetSlotPrefix = target.timeSlot.split(":")[0].trim().toLowerCase();

  const updatedBookings = bookings.map((b) => {
    // 1. Target booking becomes Confirmed
    if (b.id === bookingId) {
      return {
        ...b,
        status: "Confirmed" as BookingStatus,
        has48HourReminder: false,
      };
    }

    // 2. Competing pending requests for the same date & slot are closed
    const isSameDate = b.scheduledDate === targetDate;
    const isSameSlot =
      b.timeSlot.toLowerCase().includes(targetSlotPrefix) ||
      targetSlotPrefix.includes(b.timeSlot.split(":")[0].trim().toLowerCase());

    if (
      b.direction === target.direction &&
      b.status === "Pending" &&
      isSameDate &&
      isSameSlot
    ) {
      closedCount += 1;
      return {
        ...b,
        status: "Declined" as BookingStatus,
        clientNote: `${b.clientNote} [Slot confirmed with another client]`,
      };
    }

    return b;
  });

  return { updatedBookings, closedCount };
}

/** Check if a specific slot on a date is involved in an active negotiation hold */
export function isSlotHeldInNegotiation(
  bookings: UnifiedBookingItem[],
  date: string,
  timeSlotKeyword: string
): boolean {
  return bookings.some((b) => {
    if (b.proposalStatus !== "ProposedByCreator" && b.proposalStatus !== "ProposedByClient") {
      return false;
    }
    // Check original S1 hold
    const isOriginalHeld =
      b.originalDate === date &&
      (b.originalSlot.toLowerCase().includes(timeSlotKeyword.toLowerCase()) ||
        timeSlotKeyword.toLowerCase().includes(b.originalSlot.toLowerCase()));

    // Check proposed alternative S2 hold
    const isAlternativeHeld =
      b.proposedAlternativeDate === date &&
      Boolean(
        b.proposedAlternativeSlot &&
          (b.proposedAlternativeSlot.toLowerCase().includes(timeSlotKeyword.toLowerCase()) ||
            timeSlotKeyword.toLowerCase().includes(b.proposedAlternativeSlot.toLowerCase()))
      );

    return isOriginalHeld || isAlternativeHeld;
  });
}
