"use client";

import {
  parseTimestampToMs,
  type CentralizedConversationItem,
  type NormalizedMessage,
  type NormalizedParticipant,
} from "./centralizedMessaging";

export interface ApplicationMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderAvatarUrl?: string | null;
  senderTone?: string;
  content: string;
  timestamp: string;
  createdAtMs: number;
  attachmentUrl?: string;
  attachmentType?: "image" | "qr_code" | "file";
  attachmentCaption?: string;
}

export interface ApplicationConversationData {
  id: string;
  applicationId: string;
  ideaId: string;
  ideaTitle: string;
  roleTitle: string;
  applicantId: string;
  applicantName: string;
  applicantHandle: string;
  applicantAvatarUrl?: string | null;
  applicantTone?: string;
  ownerId: string;
  ownerName: string;
  ownerHandle: string;
  status: "Pending" | "Accepted" | "Declined" | "Negotiating";
  proposedAmount?: number | null;
  compensationTerms?: string;
  messages: ApplicationMessageItem[];
  updatedAtMs: number;
}

const STORAGE_KEY = "creativespace_application_chat_store_v1";

export const SEED_APPLICATION_CONVERSATIONS: ApplicationConversationData[] = [];

/** Read all local application conversations */
export function getStoredApplicationConversations(): ApplicationConversationData[] {
  if (typeof window === "undefined") {
    return SEED_APPLICATION_CONVERSATIONS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_APPLICATION_CONVERSATIONS));
      return SEED_APPLICATION_CONVERSATIONS;
    }
    const parsed: ApplicationConversationData[] = JSON.parse(raw);
    const existingIds = new Set(parsed.map((a) => a.id));
    let hasNew = false;
    for (const seed of SEED_APPLICATION_CONVERSATIONS) {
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
    return SEED_APPLICATION_CONVERSATIONS;
  }
}

/** Save application conversations to storage and broadcast */
export function saveStoredApplicationConversations(conversations: ApplicationConversationData[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    window.dispatchEvent(
      new CustomEvent("creativespace_applications_updated", { detail: conversations })
    );
  } catch {
    // safe fallback
  }
}

/** Subscribe to application chat store changes */
export function subscribeToApplications(
  callback: (conversations: ApplicationConversationData[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<ApplicationConversationData[]>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getStoredApplicationConversations());
    }
  };
  window.addEventListener("creativespace_applications_updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("creativespace_applications_updated", handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Ensures an application conversation exists in store or returns an existing one.
 */
export function ensureApplicationConversation(params: {
  applicationId: string;
  ideaId: string;
  ideaTitle?: string;
  roleTitle?: string;
  applicantId?: string;
  applicantName?: string;
  applicantHandle?: string;
  ownerId?: string;
  ownerName?: string;
  ownerHandle?: string;
  initialMessage?: string;
}): ApplicationConversationData {
  const all = getStoredApplicationConversations();
  const existing = all.find(
    (c) => c.applicationId === params.applicationId || c.id === params.applicationId
  );
  if (existing) {
    return existing;
  }

  const newConv: ApplicationConversationData = {
    id: `conv-app-${params.applicationId}`,
    applicationId: params.applicationId,
    ideaId: params.ideaId,
    ideaTitle: params.ideaTitle || "Creative Collaboration",
    roleTitle: params.roleTitle || "Collaborator Role",
    applicantId: params.applicantId || "applicant",
    applicantName: params.applicantName || "Creative Applicant",
    applicantHandle: params.applicantHandle || "applicant",
    applicantTone: "#3B4A44",
    ownerId: params.ownerId || "",
    ownerName: params.ownerName || "Owner",
    ownerHandle: params.ownerHandle || "",
    status: "Pending",
    messages: params.initialMessage
      ? [
          {
            id: `msg-app-init-${Date.now()}`,
            senderId: params.applicantId || "applicant",
            senderName: params.applicantName || "Creative Applicant",
            senderHandle: params.applicantHandle || "applicant",
            senderTone: "#3B4A44",
            content: params.initialMessage,
            timestamp: "Recently",
            createdAtMs: Date.now(),
          },
        ]
      : [],
    updatedAtMs: Date.now(),
  };

  const updated = [newConv, ...all];
  saveStoredApplicationConversations(updated);
  return newConv;
}

/**
 * Normalizes an ApplicationConversationData item into a CentralizedConversationItem
 */
export function normalizeApplicationToConversation(
  appConv: ApplicationConversationData,
  currentUserHandle: string,
  readState: Record<string, number>
): CentralizedConversationItem | null {
  const currentHandleLower = (currentUserHandle || "").toLowerCase();
  const isOwner = appConv.ownerHandle.toLowerCase() === currentHandleLower;
  const isApplicant = appConv.applicantHandle.toLowerCase() === currentHandleLower;

  // Authorization check: User must be either the owner or the applicant
  const isAuthorized = isOwner || isApplicant;

  if (!isAuthorized) return null;

  const otherParty: NormalizedParticipant = isOwner
    ? {
        id: appConv.applicantId,
        name: appConv.applicantName,
        handle: appConv.applicantHandle,
        avatarUrl: appConv.applicantAvatarUrl,
        avatarTone: appConv.applicantTone || "#3B4A44",
        role: `Applicant · ${appConv.roleTitle}`,
      }
    : {
        id: appConv.ownerId,
        name: appConv.ownerName,
        handle: appConv.ownerHandle,
        avatarTone: "#203B35",
        role: "Idea Owner",
      };

  const normalizedMessages: NormalizedMessage[] = (appConv.messages || []).map((m) => ({
    id: m.id,
    senderId: m.senderId,
    senderName: m.senderName,
    senderHandle: m.senderHandle,
    content: m.content,
    timestamp: m.timestamp,
    timestampMs: m.createdAtMs || parseTimestampToMs(m.timestamp),
    attachmentUrl: m.attachmentUrl,
    attachmentType: m.attachmentType,
    attachmentCaption: m.attachmentCaption,
  }));

  const latestMsg =
    normalizedMessages.length > 0
      ? normalizedMessages[normalizedMessages.length - 1]
      : null;

  const latestActivityAt = latestMsg
    ? latestMsg.timestampMs
    : appConv.updatedAtMs || Date.now();

  const latestActivityDisplay = latestMsg
    ? latestMsg.timestamp
    : "Recently active";

  // Unread calculation
  const lastReadMs = readState[appConv.id] || 0;
  let unreadCount = 0;

  for (const m of normalizedMessages) {
    const isFromOther = m.senderHandle.toLowerCase() !== currentHandleLower;
    if (isFromOther) {
      if (lastReadMs === 0) {
        unreadCount += 1;
      } else if (m.timestampMs > lastReadMs) {
        unreadCount += 1;
      }
    }
  }

  let variant: CentralizedConversationItem["statusBadge"]["variant"] = "pending";
  if (appConv.status === "Negotiating") variant = "selected";
  else if (appConv.status === "Accepted") variant = "confirmed";
  else if (appConv.status === "Declined") variant = "archived";

  return {
    id: appConv.id,
    sourceType: "application",
    sourceRecordId: appConv.applicationId,
    ideaId: appConv.ideaId,
    applicationId: appConv.applicationId,
    isIndividual: true,
    ideaRelation: isOwner ? "my_idea" : "joined_idea",
    title: appConv.ideaTitle,
    subtitle: `Role: ${appConv.roleTitle}`,
    otherParty,
    allParticipants: [
      {
        id: appConv.ownerId,
        name: appConv.ownerName,
        handle: appConv.ownerHandle,
        role: "Idea Owner",
      },
      {
        id: appConv.applicantId,
        name: appConv.applicantName,
        handle: appConv.applicantHandle,
        role: `Applicant (${appConv.roleTitle})`,
      },
    ],
    latestMessage: latestMsg,
    latestActivityAt,
    latestActivityDisplay,
    unreadCount,
    statusBadge: {
      label: `Application · ${appConv.status}`,
      variant,
    },
    isReadOnly: appConv.status === "Declined",
    readOnlyReason:
      appConv.status === "Declined"
        ? "This application was declined. Inquiries are closed."
        : undefined,
    detailUrl: `/dashboard?section=ideas&tab=requests`,
  };
}
