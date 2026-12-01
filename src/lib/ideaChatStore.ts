"use client";

import {
  parseTimestampToMs,
  type CentralizedConversationItem,
  type NormalizedMessage,
  type NormalizedParticipant,
} from "./centralizedMessaging";

export interface IdeaMessageItem {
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

export interface IdeaConversationData {
  id: string;
  ideaId: string;
  title: string;
  discipline: string;
  category: string;
  stage: string;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  role: "Owner" | "Collaborator";
  ownerHandle: string;
  ownerName: string;
  participants: NormalizedParticipant[];
  messages: IdeaMessageItem[];
  isReadOnly: boolean;
  readOnlyReason?: string;
  detailUrl: string;
  updatedAtMs: number;
}

const STORAGE_KEY = "creativespace_idea_chat_store_v2";

export const SEED_IDEA_CONVERSATIONS: IdeaConversationData[] = [];

/** Read all local idea conversations */
export function getStoredIdeaConversations(): IdeaConversationData[] {
  if (typeof window === "undefined") {
    return SEED_IDEA_CONVERSATIONS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_IDEA_CONVERSATIONS));
      return SEED_IDEA_CONVERSATIONS;
    }
    const parsed: IdeaConversationData[] = JSON.parse(raw);
    const existingIds = new Set(parsed.map((i) => i.id));
    let hasNew = false;
    for (const seed of SEED_IDEA_CONVERSATIONS) {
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
    return SEED_IDEA_CONVERSATIONS;
  }
}

/** Save idea conversations to storage and broadcast */
export function saveStoredIdeaConversations(conversations: IdeaConversationData[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    window.dispatchEvent(
      new CustomEvent("creativespace_ideas_updated", { detail: conversations })
    );
  } catch {
    // safe fallback
  }
}

/** Subscribe to idea chat store changes */
export function subscribeToIdeas(
  callback: (conversations: IdeaConversationData[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<IdeaConversationData[]>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getStoredIdeaConversations());
    }
  };
  window.addEventListener("creativespace_ideas_updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("creativespace_ideas_updated", handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Normalizes an IdeaConversationData item into a CentralizedConversationItem
 */
export function normalizeIdeaToConversation(
  ideaConv: IdeaConversationData,
  currentUserHandle: string,
  readState: Record<string, number>
): CentralizedConversationItem | null {
  const currentHandleLower = (currentUserHandle || "").toLowerCase();

  // Participant authorization check:
  // Must be either the owner, or listed in participants
  const isOwner = ideaConv.ownerHandle.toLowerCase() === currentHandleLower;
  const isParticipant = ideaConv.participants.some(
    (p) => p.handle.toLowerCase() === currentHandleLower
  );

  const isAuthorized = isOwner || isParticipant;

  if (!isAuthorized) return null;

  // The primary other party to display in conversation list
  let otherParty: NormalizedParticipant;
  if (isOwner) {
    // If owner, pick first collaborator or generic team
    otherParty = ideaConv.participants[0] || {
      id: "collaborator",
      name: "Collaborator Team",
      handle: "collaborators",
      avatarTone: "#203B35",
      role: "Accepted Collaborators",
    };
  } else {
    // If collaborator, the other party is the Idea Owner
    otherParty = {
      id: ideaConv.ownerHandle,
      name: ideaConv.ownerName,
      handle: ideaConv.ownerHandle,
      avatarTone: "#203B35",
      role: "Idea Owner",
    };
  }

  const normalizedMessages: NormalizedMessage[] = (ideaConv.messages || []).map((m) => ({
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
    : ideaConv.updatedAtMs || Date.now();

  const latestActivityDisplay = latestMsg
    ? latestMsg.timestamp
    : "Recently active";

  // Unread calculation
  const lastReadMs = readState[ideaConv.id] || 0;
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

  const isReadOnly = ideaConv.status === "Completed" || ideaConv.status === "Archived";
  const readOnlyReason = isReadOnly
    ? `This creative collaboration is ${ideaConv.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
    : undefined;

  let variant: CentralizedConversationItem["statusBadge"]["variant"] = "in_progress";
  if (ideaConv.status === "Completed") variant = "completed";
  else if (ideaConv.status === "Archived") variant = "archived";
  else if (ideaConv.status === "Recruiting") variant = "recruiting";

  return {
    id: ideaConv.id,
    sourceType: "idea",
    sourceRecordId: ideaConv.ideaId,
    ideaId: ideaConv.ideaId,
    isIndividual: false,
    ideaRelation: isOwner ? "my_idea" : "joined_idea",
    title: ideaConv.title,
    subtitle: ideaConv.discipline || "Creative Collaboration",
    otherParty,
    allParticipants: ideaConv.participants,
    latestMessage: latestMsg,
    latestActivityAt,
    latestActivityDisplay,
    unreadCount,
    statusBadge: {
      label: ideaConv.status === "InProgress" ? "Active Production" : ideaConv.status,
      variant,
    },
    isReadOnly,
    readOnlyReason,
    detailUrl: ideaConv.detailUrl || `/ideas/${ideaConv.ideaId}`,
  };
}

export interface CollaboratorDirectConversation {
  id: string; // e.g., "conv-collab-bio-rohan"
  ideaId: string;
  ideaTitle: string;
  ownerHandle: string;
  ownerName: string;
  collaboratorHandle: string;
  collaboratorName: string;
  collaboratorRole: string;
  collaboratorAvatarTone?: string;
  collaboratorAvatarUrl?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  messages: IdeaMessageItem[];
  isReadOnly: boolean;
  readOnlyReason?: string;
  updatedAtMs: number;
}

const COLLAB_STORAGE_KEY = "creativespace_collab_direct_store_v1";

export const SEED_COLLABORATOR_DIRECT_CONVERSATIONS: CollaboratorDirectConversation[] = [];

/** Read all stored collaborator direct conversations */
export function getStoredCollaboratorDirectConversations(): CollaboratorDirectConversation[] {
  if (typeof window === "undefined") {
    return SEED_COLLABORATOR_DIRECT_CONVERSATIONS;
  }
  try {
    const raw = localStorage.getItem(COLLAB_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(
        COLLAB_STORAGE_KEY,
        JSON.stringify(SEED_COLLABORATOR_DIRECT_CONVERSATIONS)
      );
      return SEED_COLLABORATOR_DIRECT_CONVERSATIONS;
    }
    const parsed: CollaboratorDirectConversation[] = JSON.parse(raw);
    const existingIds = new Set(parsed.map((c) => c.id));
    let hasNew = false;
    for (const seed of SEED_COLLABORATOR_DIRECT_CONVERSATIONS) {
      if (!existingIds.has(seed.id)) {
        parsed.push(seed);
        hasNew = true;
      }
    }
    if (hasNew) {
      localStorage.setItem(COLLAB_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return SEED_COLLABORATOR_DIRECT_CONVERSATIONS;
  }
}

/** Save collaborator direct conversations to storage */
export function saveStoredCollaboratorDirectConversations(
  conversations: CollaboratorDirectConversation[]
) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COLLAB_STORAGE_KEY, JSON.stringify(conversations));
    window.dispatchEvent(
      new CustomEvent("creativespace_collab_direct_updated", { detail: conversations })
    );
  } catch {
    // fallback
  }
}

/** Subscribe to collaborator direct conversation changes */
export function subscribeToCollaboratorDirect(
  callback: (conversations: CollaboratorDirectConversation[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<CollaboratorDirectConversation[]>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getStoredCollaboratorDirectConversations());
    }
  };
  window.addEventListener("creativespace_collab_direct_updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("creativespace_collab_direct_updated", handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Normalizes a CollaboratorDirectConversation into a CentralizedConversationItem
 * Enforcing that ONLY the idea owner and the specific accepted collaborator can access this.
 * Collaborator ↔ other collaborator 1-on-1 is STRICTLY DISALLOWED.
 */
export function normalizeCollaboratorDirectToConversation(
  collabConv: CollaboratorDirectConversation,
  currentUserHandle: string,
  readState: Record<string, number>
): CentralizedConversationItem | null {
  const currentHandleLower = (currentUserHandle || "").toLowerCase();
  const isOwner = collabConv.ownerHandle.toLowerCase() === currentHandleLower;
  const isCollab = collabConv.collaboratorHandle.toLowerCase() === currentHandleLower;

  // Enforce access control
  const isAuthorized = isOwner || isCollab;

  if (!isAuthorized) {
    return null;
  }

  const otherName = isOwner ? collabConv.collaboratorName : collabConv.ownerName;
  const otherHandle = isOwner ? collabConv.collaboratorHandle : collabConv.ownerHandle;
  const otherRole = isOwner ? collabConv.collaboratorRole : "Idea Owner";
  const otherTone = isOwner ? (collabConv.collaboratorAvatarTone || "#27413B") : "#203B35";
  const otherAvatar = isOwner ? collabConv.collaboratorAvatarUrl : null;

  const otherParty: NormalizedParticipant = {
    id: otherHandle,
    name: otherName,
    handle: otherHandle,
    avatarUrl: otherAvatar,
    avatarTone: otherTone,
    role: otherRole,
  };

  const normalizedMessages: NormalizedMessage[] = (collabConv.messages || []).map((m) => ({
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
    normalizedMessages.length > 0 ? normalizedMessages[normalizedMessages.length - 1] : null;
  const latestActivityAt = latestMsg ? latestMsg.timestampMs : collabConv.updatedAtMs;
  const latestActivityDisplay = latestMsg ? latestMsg.timestamp : "Recently";

  const lastReadMs = readState[collabConv.id] || 0;
  let unreadCount = 0;
  for (const m of normalizedMessages) {
    if (m.senderHandle.toLowerCase() !== currentHandleLower) {
      if (lastReadMs === 0 || m.timestampMs > lastReadMs) {
        unreadCount += 1;
      }
    }
  }

  const isReadOnly = collabConv.status === "Completed" || collabConv.status === "Archived";
  const readOnlyReason = isReadOnly
    ? `This creative collaboration is ${collabConv.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
    : undefined;

  return {
    id: collabConv.id,
    sourceType: "collaborator_direct",
    sourceRecordId: collabConv.ideaId,
    ideaId: collabConv.ideaId,
    isIndividual: true,
    ideaRelation: isOwner ? "my_idea" : "joined_idea",
    title: collabConv.ideaTitle,
    subtitle: `Direct · ${otherName} (${otherRole})`,
    otherParty,
    latestMessage: latestMsg,
    latestActivityAt,
    latestActivityDisplay,
    unreadCount,
    statusBadge: {
      label: isReadOnly ? "Archived · Read Only" : "Direct Collaborator",
      variant: isReadOnly ? "archived" : "in_progress",
    },
    isReadOnly,
    readOnlyReason,
    detailUrl: `/ideas/${collabConv.ideaId}`,
  };
}
