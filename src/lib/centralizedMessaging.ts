"use client";

import type { BookingMessage, UnifiedBookingItem } from "./bookingStore";

export type ConversationSourceType = "booking" | "idea" | "application" | "collaborator_direct" | "invitation";

export interface NormalizedParticipant {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string | null;
  avatarTone?: string;
  avatarAccent?: string;
  role?: string;
}

export interface NormalizedMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  content: string;
  timestamp: string; // Formatted or ISO
  timestampMs: number; // Numeric epoch ms for sorting
  attachmentUrl?: string;
  attachmentType?: "image" | "qr_code" | "file";
  attachmentCaption?: string;
}

export interface CentralizedConversationItem {
  id: string; // e.g., "bkg-101" or "idea-bioluminescence"
  sourceType: ConversationSourceType;
  sourceRecordId: string;
  isIndividual: boolean;
  ideaRelation?: "my_idea" | "joined_idea";
  ideaId?: string;
  ideaStatus?: string;
  ideaCategory?: string;
  bookingId?: string;
  bookingDirection?: "incoming" | "outgoing";
  applicationId?: string;
  applicationIds?: string[];
  title: string; // Service title or Idea title
  subtitle?: string; // Service category or Idea discipline
  otherParty: NormalizedParticipant;
  allParticipants?: NormalizedParticipant[];
  latestMessage: NormalizedMessage | null;
  latestActivityAt: number; // Epoch ms for sorting
  latestActivityDisplay: string;
  unreadCount: number;
  statusBadge: {
    label: string;
    variant: "selected" | "confirmed" | "completed" | "archived" | "in_progress" | "recruiting" | "pending";
  };
  isReadOnly: boolean;
  readOnlyReason?: string;
  detailUrl: string;
}

const READ_STATE_PREFIX = "creativespace_msg_read_state_";

/**
 * Get read state for a specific user: { [conversationId]: lastReadTimestampMs }
 */
export function getConversationReadState(userHandleOrId: string): Record<string, number> {
  if (typeof window === "undefined" || !userHandleOrId) return {};
  try {
    const raw = localStorage.getItem(`${READ_STATE_PREFIX}${userHandleOrId.toLowerCase()}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Save read state for a user and notify listeners
 */
export function saveConversationReadState(
  userHandleOrId: string,
  state: Record<string, number>
) {
  if (typeof window === "undefined" || !userHandleOrId) return;
  try {
    localStorage.setItem(
      `${READ_STATE_PREFIX}${userHandleOrId.toLowerCase()}`,
      JSON.stringify(state)
    );
    window.dispatchEvent(
      new CustomEvent("creativespace_read_state_updated", {
        detail: { userHandleOrId, state },
      })
    );
  } catch {
    // safe fallback
  }
}

/**
 * Mark a single conversation as read up to the current timestamp
 */
export function markConversationAsRead(
  userHandleOrId: string,
  conversationId: string,
  readAtTimestampMs: number = Date.now()
) {
  if (!userHandleOrId || !conversationId) return;
  const current = getConversationReadState(userHandleOrId);
  const previous = current[conversationId] || 0;
  if (previous >= readAtTimestampMs) {
    return;
  }
  current[conversationId] = readAtTimestampMs;
  saveConversationReadState(userHandleOrId, current);
}

/**
 * Parse relative or ISO timestamp into approximate epoch ms
 */
export function parseTimestampToMs(timestampStr?: string): number {
  if (!timestampStr) return 0;
  // If ISO string
  const parsed = Date.parse(timestampStr);
  if (!isNaN(parsed) && timestampStr.includes("-")) {
    return parsed;
  }
  // Relative formats
  const lower = timestampStr.toLowerCase();
  const now = Date.now();
  if (lower.includes("just now")) return now;
  const minsMatch = lower.match(/(\d+)\s*min/);
  if (minsMatch) return now - parseInt(minsMatch[1], 10) * 60 * 1000;
  const hoursMatch = lower.match(/(\d+)\s*hour/);
  if (hoursMatch) return now - parseInt(hoursMatch[1], 10) * 3600 * 1000;
  if (lower.includes("yesterday")) return now - 24 * 3600 * 1000;
  const daysMatch = lower.match(/(\d+)\s*day/);
  if (daysMatch) return now - parseInt(daysMatch[1], 10) * 24 * 3600 * 1000;
  return now - 2 * 24 * 3600 * 1000; // default 2 days ago fallback
}

/**
 * Formats epoch ms into human-friendly relative label
 */
export function formatDisplayTime(timestampMs: number, fallbackStr?: string): string {
  if (!timestampMs) return fallbackStr || "Recently";
  const now = Date.now();
  const diffSec = Math.floor((now - timestampMs) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  const d = new Date(timestampMs);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export interface OpenCentralizedMessengerOptions {
  sourceType?: ConversationSourceType;
  recordId?: string;
  bookingId?: string;
  ideaId?: string;
  applicationId?: string;
  applicantName?: string;
  applicantHandle?: string;
  roleTitle?: string;
  title?: string;
  initialMessage?: string;
}

/**
 * Global dispatcher to open the centralized messenger from anywhere in the app
 */
export function openCentralizedMessenger(options?: OpenCentralizedMessengerOptions) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("creativespace_open_centralized_messenger", {
      detail: options || {},
    })
  );
  window.dispatchEvent(
    new CustomEvent("creativespace_open_messenger", {
      detail: options || {},
    })
  );

  // If not already on /messages, navigate to /messages with parameters
  if (!window.location.pathname.startsWith("/messages")) {
    const params = new URLSearchParams();
    const bookingId = options?.bookingId || (options?.sourceType === "booking" ? options.recordId : undefined);
    const ideaId = options?.ideaId || (options?.sourceType === "idea" && !options?.applicationId ? options.recordId : undefined);
    const applicationId = options?.applicationId || (options?.sourceType === "application" ? options.recordId : undefined);

    if (bookingId) params.set("bookingId", bookingId);
    if (ideaId) params.set("ideaId", ideaId);
    if (applicationId) params.set("applicationId", applicationId);
    if (options?.recordId && !bookingId && !ideaId && !applicationId) {
      params.set("id", options.recordId);
    }
    const query = params.toString();
    window.location.href = query ? `/messages?${query}` : "/messages";
  }
}

/**
 * Convenience helper to open floating messenger on a specific booking
 */
export function openBookingMessenger(bookingId: string) {
  openCentralizedMessenger({ sourceType: "booking", recordId: bookingId, bookingId });
}

/**
 * Convenience helper to open floating messenger on a specific idea team space
 */
export function openIdeaMessenger(ideaId: string, title?: string) {
  openCentralizedMessenger({ sourceType: "idea", recordId: ideaId, ideaId, title });
}

/**
 * Convenience helper to open floating messenger on a 1-on-1 application inquiry
 */
export function openApplicationMessenger(
  ideaId: string,
  applicationId: string,
  applicantName?: string,
  roleTitle?: string,
  initialMessage?: string
) {
  openCentralizedMessenger({
    sourceType: "application",
    recordId: applicationId,
    ideaId,
    applicationId,
    applicantName,
    roleTitle,
    initialMessage,
  });
}

/**
 * Normalizes a UnifiedBookingItem into a CentralizedConversationItem
 */
export function normalizeBookingToConversation(
  booking: UnifiedBookingItem,
  currentUserHandle: string,
  readState: Record<string, number>
): CentralizedConversationItem | null {
  const currentHandleLower = (currentUserHandle || "").toLowerCase();
  const creatorLower = (booking.creatorHandle || "").toLowerCase();
  const clientLower = (booking.clientHandle || "").toLowerCase();

  // Participant authorization check: Current user must be creator or client
  const isCreator = creatorLower === currentHandleLower;
  const isClient = clientLower === currentHandleLower;
  const isAuthorized = isCreator || isClient;
  if (!isAuthorized) return null;

  // Lifecycle check:
  // - Messaging becomes available at Selected status, not only Confirmed.
  // - Confirmed bookings retain active messaging.
  // - Completed and Declined are read-only.
  // - Pending and competing bookings are STRICTLY EXCLUDED!
  const isSelected = booking.status === "Selected";
  const isConfirmed = booking.status === "Confirmed";
  const isCompleted = booking.status === "Completed";
  const isDeclined = booking.status === "Declined";

  if (!isSelected && !isConfirmed && !isCompleted && !isDeclined) {
    return null; // Exclude Pending or competing requests
  }

  const isReadOnly = isCompleted || isDeclined;
  const readOnlyReason = isCompleted
    ? "This booking session is completed and archived. Message history is preserved in read-only mode."
    : isDeclined
    ? "This booking request was declined and closed. Message history is archived."
    : undefined;

  // Determine booking direction:
  // incoming: current user is the creator offering the service (someone booked you)
  // outgoing: current user is the client who booked another creator
  const isIncoming = booking.direction === "incoming" || (isCreator && !isClient);
  const bookingDirection: "incoming" | "outgoing" = isIncoming ? "incoming" : "outgoing";

  const otherName = isIncoming ? booking.clientName : booking.creatorName;
  const otherHandle = isIncoming ? booking.clientHandle : booking.creatorHandle;
  const otherRole = isIncoming
    ? (booking.clientRole ? `Client · ${booking.clientRole}` : "Client")
    : (booking.creatorRole ? `Creator · ${booking.creatorRole}` : "Creator / Service Provider");
  const otherTone = isIncoming ? booking.clientAvatarTone : booking.creatorAvatarTone;
  const otherAccent = isIncoming ? booking.clientAvatarAccent : undefined;
  const otherAvatar = isIncoming ? booking.clientAvatarUrl : booking.creatorAvatarUrl;

  const otherParty: NormalizedParticipant = {
    id: otherHandle,
    name: otherName,
    handle: otherHandle,
    avatarUrl: otherAvatar,
    avatarTone: otherTone || "#203B35",
    avatarAccent: otherAccent,
    role: otherRole,
  };

  const rawMessages = booking.messages || [];
  const normalizedMessages: NormalizedMessage[] = rawMessages.map((m) => {
    const ms = parseTimestampToMs(m.timestamp);
    return {
      id: m.id,
      senderId: m.senderId,
      senderName: m.senderName,
      senderHandle: m.senderHandle,
      content: m.content,
      timestamp: m.timestamp,
      timestampMs: ms,
      attachmentUrl: m.attachmentUrl,
      attachmentType: m.attachmentType,
      attachmentCaption: m.attachmentCaption,
    };
  });

  const latestMsg =
    normalizedMessages.length > 0
      ? normalizedMessages[normalizedMessages.length - 1]
      : null;

  const latestActivityAt = latestMsg
    ? latestMsg.timestampMs
    : parseTimestampToMs(booking.dateRequested);

  const latestActivityDisplay = latestMsg
    ? latestMsg.timestamp
    : booking.dateRequested;

  // Unread calculation:
  // Messages sent by the other party with timestampMs > lastReadTimestamp
  const lastReadMs = readState[booking.id] || 0;
  let unreadCount = 0;

  for (const m of normalizedMessages) {
    const isFromOther = m.senderHandle.toLowerCase() !== currentHandleLower;
    if (isFromOther) {
      if (lastReadMs === 0) {
        // If never opened, recent messages count as unread for the demo
        unreadCount += 1;
      } else if (m.timestampMs > lastReadMs) {
        unreadCount += 1;
      }
    }
  }

  let statusLabel = "Confirmed Session";
  let variant: CentralizedConversationItem["statusBadge"]["variant"] = "confirmed";
  if (isSelected) {
    statusLabel = isIncoming ? "Selected · Awaiting Payment" : "Selected · Payment Due";
    variant = "selected";
  } else if (isConfirmed) {
    statusLabel = isIncoming ? "Confirmed Client Session" : "Confirmed Booked Session";
    variant = "confirmed";
  } else if (isCompleted) {
    statusLabel = "Completed · Archived";
    variant = "completed";
  } else if (isDeclined) {
    statusLabel = "Declined";
    variant = "archived";
  }

  return {
    id: booking.id,
    sourceType: "booking",
    sourceRecordId: booking.id,
    bookingId: booking.id,
    bookingDirection,
    isIndividual: true,
    title: booking.serviceTitle,
    subtitle: isIncoming
      ? `Client Booking · ${booking.serviceCategory || "Service"}`
      : `Booked Service · ${booking.serviceCategory || "Service"}`,
    otherParty,
    latestMessage: latestMsg,
    latestActivityAt,
    latestActivityDisplay,
    unreadCount,
    statusBadge: {
      label: statusLabel,
      variant,
    },
    isReadOnly,
    readOnlyReason,
    detailUrl: `/dashboard?section=bookings`,
  };
}
