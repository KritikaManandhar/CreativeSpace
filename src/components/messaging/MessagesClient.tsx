"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "@/components/providers/AuthProvider";
import {
  Archive,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Filter,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Link as LinkIcon,
  Lock,
  MessageSquare,
  Paperclip,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import {
  getConversationReadState,
  markConversationAsRead,
  normalizeBookingToConversation,
  type CentralizedConversationItem,
  type NormalizedMessage,
  type NormalizedParticipant,
  type OpenCentralizedMessengerOptions,
} from "@/lib/centralizedMessaging";
import {
  getStoredBookings,
  saveStoredBookings,
  subscribeToBookings,
  type BookingMessage,
  type UnifiedBookingItem,
} from "@/lib/bookingStore";
import {
  getStoredIdeaConversations,
  normalizeIdeaToConversation,
  saveStoredIdeaConversations,
  subscribeToIdeas,
  getStoredCollaboratorDirectConversations,
  saveStoredCollaboratorDirectConversations,
  subscribeToCollaboratorDirect,
  normalizeCollaboratorDirectToConversation,
  type IdeaConversationData,
  type CollaboratorDirectConversation,
  type IdeaMessageItem,
} from "@/lib/ideaChatStore";
import {
  getStoredApplicationConversations,
  normalizeApplicationToConversation,
  saveStoredApplicationConversations,
  subscribeToApplications,
  type ApplicationConversationData,
} from "@/lib/applicationChatStore";

export type MessagesFilterTab = "all" | "individual" | "ideas" | "bookings" | "unread";
export type BookingSubFilter = "all" | "incoming" | "outgoing";

interface IdeaGroupSummary {
  ideaId: string;
  title: string;
  discipline: string;
  relation: "my_idea" | "joined_idea";
  status: string;
  isReadOnly: boolean;
  groupConv: CentralizedConversationItem | null;
  directConvs: CentralizedConversationItem[];
  applicationConvs: CentralizedConversationItem[];
}

export function MessagesClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  // Current authenticated user identity
  const currentUserHandle = (
    session?.user?.username ||
    session?.user?.name?.toLowerCase().replace(/\s+/g, "_") ||
    ""
  ).toLowerCase();
  const currentUserName = session?.user?.name || "Creator";
  const currentUserId = session?.user?.id || "";

  // URL query parameter deep linking
  const paramFilter = searchParams.get("filter") as MessagesFilterTab | null;
  const paramId = searchParams.get("id") || searchParams.get("conversationId");
  const paramBookingId = searchParams.get("bookingId");
  const paramIdeaId = searchParams.get("ideaId");
  const paramAppId = searchParams.get("applicationId");

  const [activeTab, setActiveTab] = useState<MessagesFilterTab>(
    paramFilter || (paramBookingId ? "bookings" : paramIdeaId ? "ideas" : "all")
  );
  const [bookingSubFilter, setBookingSubFilter] = useState<BookingSubFilter>("all");
  const [selectedIdeaIdForDrilldown, setSelectedIdeaIdForDrilldown] = useState<string | null>(
    paramIdeaId || null
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Raw data collections
  const [bookings, setBookings] = useState<UnifiedBookingItem[]>(() => getStoredBookings());
  const [ideas, setIdeas] = useState<IdeaConversationData[]>(() => getStoredIdeaConversations());
  const [collabDirects, setCollabDirects] = useState<CollaboratorDirectConversation[]>(() =>
    getStoredCollaboratorDirectConversations()
  );
  const [applications, setApplications] = useState<ApplicationConversationData[]>(() =>
    getStoredApplicationConversations()
  );
  const [dbConversations, setDbConversations] = useState<CentralizedConversationItem[]>([]);
  const [dbMessagesByConvId, setDbMessagesByConvId] = useState<Record<string, NormalizedMessage[]>>({});
  const [readState, setReadState] = useState<Record<string, number>>(() =>
    getConversationReadState(currentUserHandle)
  );

  // Composer state
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachment, setAttachment] = useState<{
    url: string;
    type: "image" | "qr_code" | "file";
    caption?: string;
  } | null>(null);

  // Dedicated container reference for internal scrolling without triggering window viewport scroll
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Subscriptions to live data stores
  useEffect(() => {
    return subscribeToBookings((updated) => setBookings(updated));
  }, []);

  useEffect(() => {
    return subscribeToIdeas((updated) => setIdeas(updated));
  }, []);

  useEffect(() => {
    return subscribeToCollaboratorDirect((updated) => setCollabDirects(updated));
  }, []);

  useEffect(() => {
    return subscribeToApplications((updated) => setApplications(updated));
  }, []);

  // Listen to read-state updates
  useEffect(() => {
    const handleReadUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ userHandleOrId: string; state: Record<string, number> }>;
      if (custom.detail?.userHandleOrId?.toLowerCase() === currentUserHandle.toLowerCase()) {
        setReadState(custom.detail.state);
      }
    };
    window.addEventListener("creativespace_read_state_updated", handleReadUpdate);
    return () => window.removeEventListener("creativespace_read_state_updated", handleReadUpdate);
  }, [currentUserHandle]);

  // Sync with remote DB unified API
  useEffect(() => {
    let isMounted = true;
    async function fetchDb() {
      try {
        const [convRes, bkgRes] = await Promise.all([
          fetch("/api/messages/conversations"),
          fetch("/api/bookings"),
        ]);
        if (bkgRes.ok) {
          const bkgJson = await bkgRes.json();
          const dbBookings: UnifiedBookingItem[] = bkgJson?.data?.bookings || [];
          if (isMounted && Array.isArray(dbBookings) && dbBookings.length > 0) {
            setBookings((prev) => {
              const dbIds = new Set(dbBookings.map((b) => b.id));
              const nonDup = prev.filter((p) => !dbIds.has(p.id));
              const merged = [...dbBookings, ...nonDup];
              saveStoredBookings(merged);
              return merged;
            });
          }
        }
        if (convRes.ok) {
          const convJson = await convRes.json().catch(() => null);
          const fetchedConvs: CentralizedConversationItem[] =
            convJson?.data?.conversations || [];
          if (isMounted && Array.isArray(fetchedConvs)) {
            setDbConversations(fetchedConvs);
          }
        }
      } catch {
        // Safe offline fallback
      }
    }
    fetchDb();
    return () => {
      isMounted = false;
    };
  }, [currentUserHandle]);

  // Load full thread message history from backend whenever a conversation is opened
  useEffect(() => {
    setSendError(null);
    if (!activeConversationId) return;
    let isMounted = true;

    async function fetchConversationMessages(convId: string) {
      try {
        const res = await fetch(`/api/messages/conversations/${encodeURIComponent(convId)}`);
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        const data = json?.data;
        if (!isMounted || !data?.sourceType || !Array.isArray(data.messages)) return;

        const fetchedMsgs: NormalizedMessage[] = data.messages;
        setDbMessagesByConvId((prev) => ({
          ...prev,
          [convId]: fetchedMsgs,
        }));

        if (typeof data.isReadOnly === "boolean") {
          setDbConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, isReadOnly: data.isReadOnly } : c))
          );
        }
      } catch {
        // Keep local fallback when offline or unauthenticated
      }
    }

    fetchConversationMessages(activeConversationId);
    return () => {
      isMounted = false;
    };
  }, [activeConversationId]);

  // Normalize all conversations: Idea Group, Unified Idea 1-on-1 (Direct & Application), and Bookings
  // All authorized group or individual messages are assembled here for the "All" tab
  const allConversations: CentralizedConversationItem[] = useMemo(() => {
    const getDedupeKey = (c: CentralizedConversationItem) => {
      if (c.sourceType === "idea") return `idea:${c.ideaId || c.sourceRecordId}`;
      if (c.sourceType === "collaborator_direct" || c.sourceType === "application") {
        const ideaKey = (c.ideaId || c.sourceRecordId || "").toLowerCase();
        const otherHandle = (c.otherParty?.handle || "").toLowerCase();
        const otherId = (c.otherParty?.id || "").toLowerCase();
        const otherKey =
          otherHandle && otherHandle !== "applicant"
            ? otherHandle
            : otherId && otherId !== "applicant"
            ? otherId
            : (c.applicationId || c.id).toLowerCase();
        return `idea_1on1:${ideaKey}:${otherKey}`;
      }
      if (c.sourceType === "booking") return `booking:${c.bookingId || c.sourceRecordId}`;
      return `collab_direct:${c.id}`;
    };

    const byKey = new Map<string, CentralizedConversationItem>();
    const seenAppIds = new Set<string>();

    // Bookings from local state are already hydrated from /api/bookings and updated synchronously on send
    const localNonBookings: CentralizedConversationItem[] = [];
    for (const item of bookings) {
      const conv = normalizeBookingToConversation(item, currentUserHandle, readState);
      if (conv) byKey.set(getDedupeKey(conv), conv);
    }

    for (const item of ideas) {
      const conv = normalizeIdeaToConversation(item, currentUserHandle, readState);
      if (conv) localNonBookings.push(conv);
    }
    for (const item of collabDirects) {
      const conv = normalizeCollaboratorDirectToConversation(item, currentUserHandle, readState);
      if (conv) localNonBookings.push(conv);
    }
    for (const item of applications) {
      const conv = normalizeApplicationToConversation(item, currentUserHandle, readState);
      if (conv) localNonBookings.push(conv);
    }

    // DB Idea / CollabDirect / Application conversations are authoritative; bookings fill any gaps
    const userHandleLower = currentUserHandle.toLowerCase();
    for (const dbConv of dbConversations) {
      const key = getDedupeKey(dbConv);
      if (dbConv.applicationId) seenAppIds.add(dbConv.applicationId.toLowerCase());
      for (const appId of dbConv.applicationIds || []) {
        seenAppIds.add(appId.toLowerCase());
      }
      if (dbConv.sourceType === "booking" && byKey.has(key)) {
        continue;
      }

      const loadedMsgs = dbMessagesByConvId[dbConv.id];
      const latestLoaded =
        loadedMsgs && loadedMsgs.length > 0 ? loadedMsgs[loadedMsgs.length - 1] : null;
      const effectiveLatest = latestLoaded || dbConv.latestMessage;
      const effectiveLatestAt = latestLoaded
        ? Math.max(latestLoaded.timestampMs || 0, dbConv.latestActivityAt || 0)
        : dbConv.latestActivityAt || 0;
      const lastRead = readState[dbConv.id] || 0;

      let computedUnread = dbConv.unreadCount || 0;
      if (loadedMsgs) {
        computedUnread = loadedMsgs.filter(
          (m) =>
            (m.timestampMs || 0) > lastRead &&
            m.senderHandle.toLowerCase() !== userHandleLower
        ).length;
      } else if (
        effectiveLatest &&
        (effectiveLatest.timestampMs || effectiveLatestAt) > lastRead &&
        effectiveLatest.senderHandle.toLowerCase() !== userHandleLower
      ) {
        computedUnread = Math.max(computedUnread, 1);
      } else if (lastRead >= effectiveLatestAt && lastRead > 0) {
        computedUnread = 0;
      }

      byKey.set(key, {
        ...dbConv,
        latestMessage: effectiveLatest,
        latestActivityAt: effectiveLatestAt,
        latestActivityDisplay: latestLoaded?.timestamp
          ? "Recently"
          : dbConv.latestActivityDisplay,
        unreadCount: computedUnread,
      });
    }

    for (const localConv of localNonBookings) {
      const key = getDedupeKey(localConv);
      const localAppId = (localConv.applicationId || "").toLowerCase();
      if (localAppId && seenAppIds.has(localAppId)) continue;
      if (!byKey.has(key)) {
        byKey.set(key, localConv);
      }
    }

    // Sort by latest activity timestamp descending
    return Array.from(byKey.values()).sort((a, b) => b.latestActivityAt - a.latestActivityAt);
  }, [
    ideas,
    collabDirects,
    applications,
    bookings,
    dbConversations,
    dbMessagesByConvId,
    currentUserHandle,
    readState,
  ]);

  // Aggregate Ideas into Structured Group for the "Ideas" filter tab
  // Includes My Ideas, Joined Ideas, Collaborator Directs, and Applicant threads (even without groupConv)
  const ideaSummaries: IdeaGroupSummary[] = useMemo(() => {
    const ideaMap = new Map<string, IdeaGroupSummary>();

    for (const conv of allConversations) {
      if (
        conv.sourceType !== "idea" &&
        conv.sourceType !== "collaborator_direct" &&
        conv.sourceType !== "application"
      ) {
        continue;
      }

      const ideaKey = conv.ideaId || conv.sourceRecordId;
      if (!ideaKey) continue;

      let entry = ideaMap.get(ideaKey);
      if (!entry) {
        const localIdea = ideas.find((i) => i.ideaId === ideaKey);
        entry = {
          ideaId: ideaKey,
          title: conv.title,
          discipline:
            conv.ideaCategory ||
            localIdea?.discipline ||
            localIdea?.category ||
            (conv.sourceType === "idea" ? conv.subtitle : "") ||
            "Creative Collaboration",
          relation: conv.ideaRelation || "joined_idea",
          status: conv.ideaStatus || localIdea?.status || (conv.isReadOnly ? "Archived" : "Active"),
          isReadOnly: conv.isReadOnly,
          groupConv: null,
          directConvs: [],
          applicationConvs: [],
        };
        ideaMap.set(ideaKey, entry);
      }

      if (conv.sourceType === "idea") {
        entry.groupConv = conv;
        entry.isReadOnly = conv.isReadOnly;
        if (conv.ideaStatus) entry.status = conv.ideaStatus;
        if (conv.ideaRelation) entry.relation = conv.ideaRelation;
      } else if (conv.sourceType === "collaborator_direct") {
        const handleKey = (conv.otherParty?.handle || conv.otherParty?.id || conv.id).toLowerCase();
        if (
          !entry.directConvs.some(
            (d) => (d.otherParty?.handle || d.otherParty?.id || d.id).toLowerCase() === handleKey
          )
        ) {
          entry.directConvs.push(conv);
        }
        entry.applicationConvs = entry.applicationConvs.filter(
          (a) => (a.otherParty?.handle || a.otherParty?.id || a.id).toLowerCase() !== handleKey
        );
        if (conv.ideaRelation === "my_idea") entry.relation = "my_idea";
      } else if (conv.sourceType === "application") {
        const handleKey = (conv.otherParty?.handle || conv.otherParty?.id || conv.id).toLowerCase();
        const alreadyPresent =
          entry.directConvs.some(
            (d) => (d.otherParty?.handle || d.otherParty?.id || d.id).toLowerCase() === handleKey
          ) ||
          entry.applicationConvs.some(
            (a) => (a.otherParty?.handle || a.otherParty?.id || a.id).toLowerCase() === handleKey
          );
        if (!alreadyPresent) {
          entry.applicationConvs.push(conv);
        }
        if (conv.ideaRelation === "my_idea") entry.relation = "my_idea";
      }
    }

    return Array.from(ideaMap.values()).sort((a, b) => {
      const latestA = Math.max(
        a.groupConv?.latestActivityAt || 0,
        ...a.directConvs.map((c) => c.latestActivityAt || 0),
        ...a.applicationConvs.map((c) => c.latestActivityAt || 0)
      );
      const latestB = Math.max(
        b.groupConv?.latestActivityAt || 0,
        ...b.directConvs.map((c) => c.latestActivityAt || 0),
        ...b.applicationConvs.map((c) => c.latestActivityAt || 0)
      );
      return latestB - latestA;
    });
  }, [allConversations, ideas]);

  // Helper to find conversation based on multiple resolution criteria
  const findMatchingConversation = useCallback(
    (targetParams: {
      bookingId?: string | null;
      ideaId?: string | null;
      applicationId?: string | null;
      id?: string | null;
    }) => {
      const { bookingId, ideaId, applicationId, id } = targetParams;

      // 1. Direct booking match
      if (bookingId) {
        const cleanBookingId = bookingId.trim().toLowerCase();
        const match = allConversations.find((c) => {
          if (c.sourceType !== "booking") return false;
          const cId = c.id.toLowerCase();
          const bId = (c.bookingId || "").toLowerCase();
          const sId = (c.sourceRecordId || "").toLowerCase();
          return (
            cId === cleanBookingId ||
            bId === cleanBookingId ||
            sId === cleanBookingId ||
            cId.includes(cleanBookingId) ||
            cleanBookingId.includes(cId)
          );
        });
        if (match) return match;
      }

      // 2. Specific application within an idea (matches unified collaborator_direct too)
      if (applicationId) {
        const cleanAppId = applicationId.trim().toLowerCase();
        const cleanIdeaId = (ideaId || "").trim().toLowerCase();
        const match = allConversations.find((c) => {
          if (c.sourceType !== "application" && c.sourceType !== "collaborator_direct") {
            return false;
          }
          const cId = c.id.toLowerCase();
          const aId = (c.applicationId || "").toLowerCase();
          const sId = (c.sourceRecordId || "").toLowerCase();
          const iId = (c.ideaId || "").toLowerCase();
          const inAppIds = (c.applicationIds || []).some(
            (appId) => appId.toLowerCase() === cleanAppId
          );
          const matchesApp =
            cId === cleanAppId ||
            aId === cleanAppId ||
            inAppIds ||
            sId === cleanAppId ||
            cId.includes(cleanAppId);
          return matchesApp && (!cleanIdeaId || iId === cleanIdeaId);
        });
        if (match) return match;
      }

      // 3. Idea group or related idea conversation
      if (ideaId) {
        const cleanIdeaId = ideaId.trim().toLowerCase();
        const groupMatch = allConversations.find((c) => {
          if (c.sourceType !== "idea") return false;
          const cId = c.id.toLowerCase();
          const iId = (c.ideaId || "").toLowerCase();
          const sId = (c.sourceRecordId || "").toLowerCase();
          return (
            cId === cleanIdeaId ||
            iId === cleanIdeaId ||
            sId === cleanIdeaId ||
            cId.includes(cleanIdeaId) ||
            cleanIdeaId.includes(cId)
          );
        });
        if (groupMatch) return groupMatch;

        const anyIdeaMatch = allConversations.find((c) => {
          const iId = (c.ideaId || "").toLowerCase();
          const sId = (c.sourceRecordId || "").toLowerCase();
          return iId === cleanIdeaId || sId === cleanIdeaId;
        });
        if (anyIdeaMatch) return anyIdeaMatch;
      }

      // 4. Generic ID / participant match
      if (id) {
        const cleanId = id.trim().toLowerCase();
        const match = allConversations.find((c) => {
          const cId = c.id.toLowerCase();
          const sId = (c.sourceRecordId || "").toLowerCase();
          const bId = (c.bookingId || "").toLowerCase();
          const iId = (c.ideaId || "").toLowerCase();
          const aId = (c.applicationId || "").toLowerCase();
          const otherId = (c.otherParty?.id || "").toLowerCase();
          const otherHandle = (c.otherParty?.handle || "").toLowerCase();
          const inParticipants = c.allParticipants?.some(
            (p) => p.id.toLowerCase() === cleanId || p.handle.toLowerCase() === cleanId
          );
          return (
            cId === cleanId ||
            sId === cleanId ||
            bId === cleanId ||
            iId === cleanId ||
            aId === cleanId ||
            otherId === cleanId ||
            otherHandle === cleanId ||
            inParticipants ||
            cId.includes(cleanId) ||
            cleanId.includes(cId)
          );
        });
        if (match) return match;
      }

      return null;
    },
    [allConversations]
  );

  // Handle deep-link targeting from URL query params
  useEffect(() => {
    if (allConversations.length === 0) return;

    const matched = findMatchingConversation({
      bookingId: paramBookingId,
      ideaId: paramIdeaId,
      applicationId: paramAppId,
      id: paramId,
    });

    if (matched) {
      setActiveConversationId(matched.id);
      if (matched.sourceType === "booking" && !paramFilter) {
        setActiveTab("bookings");
      } else if (
        (matched.sourceType === "idea" ||
          matched.sourceType === "collaborator_direct" ||
          matched.sourceType === "application") &&
        !paramFilter
      ) {
        setActiveTab("ideas");
        if (matched.ideaId) {
          setSelectedIdeaIdForDrilldown(matched.ideaId);
        }
      }
      return;
    }

    // Default selection: keep previous active if still valid, otherwise select first available
    setActiveConversationId((prev) => {
      if (prev && allConversations.some((c) => c.id === prev)) {
        return prev;
      }
      return allConversations[0].id;
    });
  }, [
    paramBookingId,
    paramIdeaId,
    paramAppId,
    paramId,
    paramFilter,
    findMatchingConversation,
    allConversations,
  ]);

  // Listen for centralized messaging custom events dispatched from other components/dashboard
  useEffect(() => {
    const handleOpenMessenger = (e: Event) => {
      const detail = (e as CustomEvent<OpenCentralizedMessengerOptions>).detail;
      if (!detail) return;
      const matched = findMatchingConversation({
        bookingId: detail.bookingId,
        ideaId: detail.ideaId,
        applicationId: detail.applicationId,
        id: detail.recordId,
      });
      if (matched) {
        setActiveConversationId(matched.id);
        if (matched.sourceType === "booking") {
          setActiveTab("bookings");
        } else if (
          matched.sourceType === "idea" ||
          matched.sourceType === "collaborator_direct" ||
          matched.sourceType === "application"
        ) {
          setActiveTab("ideas");
          if (matched.ideaId) {
            setSelectedIdeaIdForDrilldown(matched.ideaId);
          }
        }
      }
    };

    window.addEventListener(
      "creativespace_open_centralized_messenger",
      handleOpenMessenger
    );
    window.addEventListener(
      "creativespace_open_messenger",
      handleOpenMessenger
    );
    return () => {
      window.removeEventListener(
        "creativespace_open_centralized_messenger",
        handleOpenMessenger
      );
      window.removeEventListener(
        "creativespace_open_messenger",
        handleOpenMessenger
      );
    };
  }, [findMatchingConversation]);

  // Active conversation item lookup
  const activeConversation: CentralizedConversationItem | null = useMemo(() => {
    if (!activeConversationId) return null;
    return allConversations.find((c) => c.id === activeConversationId) || null;
  }, [activeConversationId, allConversations]);

  // Mark conversation as read whenever activeConversation changes and has unread items
  useEffect(() => {
    if (activeConversationId && activeConversation && activeConversation.unreadCount > 0) {
      markConversationAsRead(
        currentUserHandle,
        activeConversationId,
        activeConversation.latestActivityAt || Date.now()
      );
    }
  }, [activeConversationId, activeConversation, currentUserHandle]);

  // Get full message list for active conversation from backend history or local store fallback
  const activeMessages: NormalizedMessage[] = useMemo(() => {
    if (!activeConversation) return [];

    if (activeConversation.sourceType === "booking") {
      const bkg = bookings.find(
        (b) => b.id === activeConversation.sourceRecordId || b.id === activeConversation.id
      );
      if (bkg?.messages) {
        return bkg.messages.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          senderHandle: m.senderHandle,
          content: m.content,
          timestamp: m.timestamp,
          timestampMs: Date.parse(m.timestamp) || Date.now(),
          attachmentUrl: m.attachmentUrl,
          attachmentType: m.attachmentType,
          attachmentCaption: m.attachmentCaption,
        }));
      }
      if (dbMessagesByConvId[activeConversation.id]) {
        return dbMessagesByConvId[activeConversation.id];
      }
      return [];
    }

    if (dbMessagesByConvId[activeConversation.id]) {
      return dbMessagesByConvId[activeConversation.id];
    }

    if (activeConversation.sourceType === "idea") {
      const idea = ideas.find(
        (i) => i.id === activeConversation.id || i.ideaId === activeConversation.sourceRecordId
      );
      if (idea?.messages) {
        return idea.messages.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          senderHandle: m.senderHandle,
          content: m.content,
          timestamp: m.timestamp,
          timestampMs: m.createdAtMs,
          attachmentUrl: m.attachmentUrl,
          attachmentType: m.attachmentType,
          attachmentCaption: m.attachmentCaption,
        }));
      }
      return activeConversation.latestMessage ? [activeConversation.latestMessage] : [];
    }

    if (activeConversation.sourceType === "collaborator_direct") {
      const collab = collabDirects.find((c) => c.id === activeConversation.id);
      if (collab?.messages) {
        return collab.messages.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          senderHandle: m.senderHandle,
          content: m.content,
          timestamp: m.timestamp,
          timestampMs: m.createdAtMs,
          attachmentUrl: m.attachmentUrl,
          attachmentType: m.attachmentType,
          attachmentCaption: m.attachmentCaption,
        }));
      }
      return activeConversation.latestMessage ? [activeConversation.latestMessage] : [];
    }

    if (activeConversation.sourceType === "application") {
      const app = applications.find(
        (a) =>
          a.id === activeConversation.id || a.applicationId === activeConversation.sourceRecordId
      );
      if (app?.messages) {
        return app.messages.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          senderHandle: m.senderHandle,
          content: m.content,
          timestamp: m.timestamp,
          timestampMs: m.createdAtMs,
          attachmentUrl: m.attachmentUrl,
          attachmentType: m.attachmentType,
          attachmentCaption: m.attachmentCaption,
        }));
      }
      return activeConversation.latestMessage ? [activeConversation.latestMessage] : [];
    }

    return [];
  }, [activeConversation, bookings, ideas, collabDirects, applications, dbMessagesByConvId]);

  // Scroll to bottom of message thread *internally within container only*, avoiding page window jump
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [activeConversationId, activeMessages.length, activeConversation?.latestActivityAt]);

  // Booking counts for direction sub-filters
  const bookingCounts = useMemo(() => {
    const allBkgs = allConversations.filter((c) => c.sourceType === "booking");
    const incoming = allBkgs.filter((c) => c.bookingDirection === "incoming");
    const outgoing = allBkgs.filter((c) => c.bookingDirection === "outgoing");
    return {
      total: allBkgs.length,
      incoming: incoming.length,
      outgoing: outgoing.length,
    };
  }, [allConversations]);

  // Filter conversations for sidebar list according to activeTab, subFilter, and search
  const visibleConversations: CentralizedConversationItem[] = useMemo(() => {
    let result = allConversations;

    if (activeTab === "individual") {
      // All authorized 1-on-1s from Ideas and Bookings
      result = result.filter((c) => c.isIndividual === true);
    } else if (activeTab === "bookings") {
      result = result.filter((c) => c.sourceType === "booking");
      if (bookingSubFilter === "incoming") {
        result = result.filter((c) => c.bookingDirection === "incoming");
      } else if (bookingSubFilter === "outgoing") {
        result = result.filter((c) => c.bookingDirection === "outgoing");
      }
    } else if (activeTab === "unread") {
      result = result.filter((c) => c.unreadCount > 0);
    }
    // Note: when activeTab === "all", all conversations (ideas group, direct, app, bookings) are included

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((c) => {
        const titleMatch = c.title.toLowerCase().includes(query);
        const nameMatch = c.otherParty.name.toLowerCase().includes(query);
        const handleMatch = c.otherParty.handle.toLowerCase().includes(query);
        const subMatch = (c.subtitle || "").toLowerCase().includes(query);
        const msgMatch = (c.latestMessage?.content || "").toLowerCase().includes(query);
        return titleMatch || nameMatch || handleMatch || subMatch || msgMatch;
      });
    }

    return result;
  }, [allConversations, activeTab, bookingSubFilter, searchQuery]);

  // Filter Ideas tab summaries by searchQuery
  const filteredIdeaSummaries: IdeaGroupSummary[] = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return ideaSummaries;

    return ideaSummaries.filter((summary) => {
      const relationText = summary.relation === "my_idea" ? "my idea" : "joined idea";
      if (
        summary.title.toLowerCase().includes(query) ||
        summary.discipline.toLowerCase().includes(query) ||
        summary.status.toLowerCase().includes(query) ||
        relationText.includes(query)
      ) {
        return true;
      }

      const nested = [
        ...(summary.groupConv ? [summary.groupConv] : []),
        ...summary.directConvs,
        ...summary.applicationConvs,
      ];
      return nested.some(
        (c) =>
          c.otherParty.name.toLowerCase().includes(query) ||
          c.otherParty.handle.toLowerCase().includes(query) ||
          (c.subtitle || "").toLowerCase().includes(query) ||
          (c.latestMessage?.content || "").toLowerCase().includes(query)
      );
    });
  }, [ideaSummaries, searchQuery]);

  // Selected Idea drilled-down summary
  const currentDrilledIdea = useMemo(() => {
    if (!selectedIdeaIdForDrilldown) return null;
    return ideaSummaries.find((s) => s.ideaId === selectedIdeaIdForDrilldown) || null;
  }, [selectedIdeaIdForDrilldown, ideaSummaries]);

  // Send message handler with strict permission enforcement
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() && !attachment) return;
    if (!activeConversation || activeConversation.isReadOnly) return;

    setSending(true);
    setSendError(null);
    const content = draft.trim();
    const currentAttachment = attachment;
    const fallbackText =
      content ||
      (currentAttachment?.caption ? `[Attachment: ${currentAttachment.caption}]` : "[Attachment]");

    const dispatchIdeaChannelPost = async (): Promise<{
      ok: boolean;
      errorMessage?: string;
      normalized?: NormalizedMessage;
    }> => {
      try {
        const res = await fetch(
          `/api/messages/conversations/${encodeURIComponent(activeConversation.id)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content,
              ...(currentAttachment
                ? {
                    attachment: currentAttachment,
                    attachmentUrl: currentAttachment.url,
                    attachmentType: currentAttachment.type,
                    attachmentCaption: currentAttachment.caption,
                  }
                : {}),
            }),
          }
        );

        const json = await res.json().catch(() => null);
        if (!res.ok) {
          return {
            ok: false,
            errorMessage: json?.error?.message || "Unable to send message.",
          };
        }

        const serverMsg = json?.data;
        const tsMs =
          typeof serverMsg?.timestampMs === "number" ? serverMsg.timestampMs : Date.now();
        const normalized: NormalizedMessage = {
          id: serverMsg?.id || `msg-${tsMs}`,
          senderId: serverMsg?.senderId || currentUserId,
          senderName: serverMsg?.senderName || currentUserName,
          senderHandle: serverMsg?.senderHandle || currentUserHandle,
          content: serverMsg?.content || fallbackText,
          timestamp: serverMsg?.timestamp || "Just now",
          timestampMs: tsMs,
          attachmentUrl: serverMsg?.attachmentUrl ?? currentAttachment?.url,
          attachmentType: serverMsg?.attachmentType ?? currentAttachment?.type,
          attachmentCaption: serverMsg?.attachmentCaption ?? currentAttachment?.caption,
        };

        setDbMessagesByConvId((prev) => {
          const existing = prev[activeConversation.id] || [];
          const next = existing.some((m) => m.id === normalized.id)
            ? existing
            : [...existing, normalized];
          return { ...prev, [activeConversation.id]: next };
        });

        setDbConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? {
                  ...c,
                  latestMessage: normalized,
                  latestActivityAt: tsMs,
                  latestActivityDisplay: "Just now",
                }
              : c
          )
        );

        markConversationAsRead(currentUserHandle, activeConversation.id, tsMs);
        return { ok: true, normalized };
      } catch {
        return { ok: true };
      }
    };

    try {
      // 1. Booking message dispatch (both incoming client bookings and outgoing creator bookings)
      if (activeConversation.sourceType === "booking") {
        const targetBookingId = activeConversation.sourceRecordId || activeConversation.id;
        const isDbBooking =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            targetBookingId
          );

        let persistedMsg: BookingMessage | null = null;
        if (isDbBooking) {
          try {
            const res = await fetch(`/api/bookings/${targetBookingId}/messages`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                content:
                  content ||
                  (currentAttachment?.caption
                    ? `[Attachment: ${currentAttachment.caption}]`
                    : "[Attachment]"),
                ...(currentAttachment
                  ? {
                      attachmentUrl: currentAttachment.url,
                      attachmentType: currentAttachment.type,
                      attachmentCaption: currentAttachment.caption,
                    }
                  : {}),
              }),
            });
            if (res.ok) {
              const json = await res.json();
              persistedMsg = json?.data?.message || null;
            }
          } catch {
            // fallback
          }
        }

        const newMsg: BookingMessage = persistedMsg || {
          id: `msg-${Date.now()}`,
          senderId: currentUserId,
          senderName: currentUserName,
          senderHandle: currentUserHandle,
          senderRole: activeConversation.bookingDirection === "outgoing" ? "client" : "creator",
          content: content || (currentAttachment?.caption ? `[Attachment: ${currentAttachment.caption}]` : "[Attachment]"),
          timestamp: "Just now",
          attachmentUrl: currentAttachment?.url,
          attachmentType: currentAttachment?.type,
          attachmentCaption: currentAttachment?.caption,
        };

        const updated = bookings.map((b) => {
          if (b.id === activeConversation.sourceRecordId || b.id === activeConversation.id) {
            return {
              ...b,
              messages: [...(b.messages || []), newMsg],
            };
          }
          return b;
        });
        saveStoredBookings(updated);
        setBookings(updated);
      }

      // 2. Idea Group message dispatch
      else if (activeConversation.sourceType === "idea") {
        const result = await dispatchIdeaChannelPost();
        if (!result.ok) {
          setSendError(result.errorMessage || "Unable to send message.");
          return;
        }

        const msgRecord = result.normalized;
        const newMsg: IdeaMessageItem = {
          id: msgRecord?.id || `msg-idea-${Date.now()}`,
          senderId: msgRecord?.senderId || currentUserId,
          senderName: msgRecord?.senderName || currentUserName,
          senderHandle: msgRecord?.senderHandle || currentUserHandle,
          senderTone: "#203B35",
          content: msgRecord?.content || fallbackText,
          timestamp: msgRecord?.timestamp || "Just now",
          createdAtMs: msgRecord?.timestampMs || Date.now(),
          attachmentUrl: msgRecord?.attachmentUrl ?? currentAttachment?.url,
          attachmentType: msgRecord?.attachmentType ?? currentAttachment?.type,
          attachmentCaption: msgRecord?.attachmentCaption ?? currentAttachment?.caption,
        };

        const hasLocal = ideas.some(
          (i) => i.id === activeConversation.id || i.ideaId === activeConversation.sourceRecordId
        );
        if (hasLocal) {
          const updated = ideas.map((i) => {
            if (i.id === activeConversation.id || i.ideaId === activeConversation.sourceRecordId) {
              return {
                ...i,
                messages: [...(i.messages || []), newMsg],
                updatedAtMs: Date.now(),
              };
            }
            return i;
          });
          saveStoredIdeaConversations(updated);
          setIdeas(updated);
        }
      }

      // 3. Collaborator Direct message dispatch
      else if (activeConversation.sourceType === "collaborator_direct") {
        const result = await dispatchIdeaChannelPost();
        if (!result.ok) {
          setSendError(result.errorMessage || "Unable to send message.");
          return;
        }

        const msgRecord = result.normalized;
        const newMsg: IdeaMessageItem = {
          id: msgRecord?.id || `msg-collab-${Date.now()}`,
          senderId: msgRecord?.senderId || currentUserId,
          senderName: msgRecord?.senderName || currentUserName,
          senderHandle: msgRecord?.senderHandle || currentUserHandle,
          senderTone: "#203B35",
          content: msgRecord?.content || fallbackText,
          timestamp: msgRecord?.timestamp || "Just now",
          createdAtMs: msgRecord?.timestampMs || Date.now(),
          attachmentUrl: msgRecord?.attachmentUrl ?? currentAttachment?.url,
          attachmentType: msgRecord?.attachmentType ?? currentAttachment?.type,
          attachmentCaption: msgRecord?.attachmentCaption ?? currentAttachment?.caption,
        };

        const hasLocal = collabDirects.some((c) => c.id === activeConversation.id);
        if (hasLocal) {
          const updated = collabDirects.map((c) => {
            if (c.id === activeConversation.id) {
              return {
                ...c,
                messages: [...(c.messages || []), newMsg],
                updatedAtMs: Date.now(),
              };
            }
            return c;
          });
          saveStoredCollaboratorDirectConversations(updated);
          setCollabDirects(updated);
        }
      }

      // 4. Application message dispatch
      else if (activeConversation.sourceType === "application") {
        const result = await dispatchIdeaChannelPost();
        if (!result.ok) {
          setSendError(result.errorMessage || "Unable to send message.");
          return;
        }

        const msgRecord = result.normalized;
        const newMsg = {
          id: msgRecord?.id || `msg-app-${Date.now()}`,
          senderId: msgRecord?.senderId || currentUserId,
          senderName: msgRecord?.senderName || currentUserName,
          senderHandle: msgRecord?.senderHandle || currentUserHandle,
          senderTone: "#203B35",
          content: msgRecord?.content || fallbackText,
          timestamp: msgRecord?.timestamp || "Just now",
          createdAtMs: msgRecord?.timestampMs || Date.now(),
          attachmentUrl: msgRecord?.attachmentUrl ?? currentAttachment?.url,
          attachmentType: msgRecord?.attachmentType ?? currentAttachment?.type,
          attachmentCaption: msgRecord?.attachmentCaption ?? currentAttachment?.caption,
        };

        const hasLocal = applications.some(
          (a) =>
            a.id === activeConversation.id || a.applicationId === activeConversation.sourceRecordId
        );
        if (hasLocal) {
          const updated = applications.map((a) => {
            if (
              a.id === activeConversation.id ||
              a.applicationId === activeConversation.sourceRecordId
            ) {
              return {
                ...a,
                messages: [...(a.messages || []), newMsg],
                updatedAtMs: Date.now(),
              };
            }
            return a;
          });
          saveStoredApplicationConversations(updated);
          setApplications(updated);
        }
      }

      setDraft("");
      setAttachment(null);
      setShowAttachMenu(false);

      // Scroll container internally to bottom after sending
      requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        }
      });
    } finally {
      setSending(false);
    }
  };

  // Select conversation without causing page/window viewport scroll jump
  const handleSelectConversation = (convId: string) => {
    setActiveConversationId(convId);
    markConversationAsRead(currentUserHandle, convId);
    requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
    });
  };

  // Native file upload handler supporting any file or image
  const handleNativeFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImg = file.type.startsWith("image/");
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        url: reader.result as string,
        type: isImg ? "image" : "file",
        caption: file.name,
      });
      setShowAttachMenu(false);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // QR settlement attachment prompt
  const handleAttachPresetQR = () => {
    const paymentTarget = prompt("Enter payment / settlement URL for QR code:");
    if (paymentTarget?.trim()) {
      setAttachment({
        url: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(paymentTarget.trim())}`,
        type: "qr_code",
        caption: "Direct Settlement QR",
      });
      setShowAttachMenu(false);
    }
  };

  // Artwork / image attachment prompt
  const handleAttachArtworkPreset = () => {
    const url = prompt("Enter image / artwork URL:");
    if (url?.trim()) {
      setAttachment({
        url: url.trim(),
        type: "image",
        caption: "Image Attachment",
      });
      setShowAttachMenu(false);
    }
  };

  // Document / brief attachment prompt
  const handleAttachDocumentPreset = () => {
    const url = prompt("Enter document / brief URL:");
    if (url?.trim()) {
      setAttachment({
        url: url.trim(),
        type: "file",
        caption: "Document Attachment",
      });
      setShowAttachMenu(false);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-[#F6F3EB] text-[#282B2A]">
      {/* Editorial Subheader Banner */}
      <section className="border-b border-[#203B35]/10 bg-[#FAF8F3] px-5 py-5 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1400px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-1.5">
              <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#203B35]/75">
                Permission-Based Communications
              </span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl text-[#203B35] font-normal tracking-tight">
              Creative Studio Messages
            </h1>
          </div>

          {/* Relationship Rule Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#203B35]/5 border border-[#203B35]/12 text-[12px] text-[#203B35]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span>Relationship-Gated: Ideas &amp; Bookings</span>
          </div>
        </div>
      </section>

      {/* Main Messaging Layout */}
      <div className="flex-1 mx-auto max-w-[1400px] w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl border border-[#203B35]/12 shadow-[0_4px_24px_rgba(32,59,53,0.04)] overflow-hidden flex flex-col md:flex-row h-[780px]">
          {/* ========================================================= */}
          {/* LEFT COLUMN: FILTERS, SEARCH & CONVERSATION LIST          */}
          {/* ========================================================= */}
          <div className="w-full md:w-[380px] lg:w-[420px] border-r border-[#203B35]/10 flex flex-col bg-[#FDFBF7]">
            {/* Filter Tabs */}
            <div className="p-3.5 border-b border-[#203B35]/10 bg-[#FAF8F3]/80">
              <div className="grid grid-cols-5 gap-1 p-1 bg-[#203B35]/5 rounded-xl text-[12px] font-medium text-[#282B2A]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("all");
                    setSelectedIdeaIdForDrilldown(null);
                  }}
                  className={`py-1.5 rounded-lg transition-all ${
                    activeTab === "all"
                      ? "bg-[#203B35] text-[#F6F3EB] shadow-sm font-semibold"
                      : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#203B35]/5"
                  }`}
                  title="All group and individual messages across Ideas and Bookings"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("individual");
                    setSelectedIdeaIdForDrilldown(null);
                  }}
                  className={`py-1.5 rounded-lg transition-all ${
                    activeTab === "individual"
                      ? "bg-[#203B35] text-[#F6F3EB] shadow-sm font-semibold"
                      : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#203B35]/5"
                  }`}
                  title="All authorized 1-on-1 conversations from Ideas and Bookings"
                >
                  Individual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("ideas");
                  }}
                  className={`py-1.5 rounded-lg transition-all ${
                    activeTab === "ideas"
                      ? "bg-[#203B35] text-[#F6F3EB] shadow-sm font-semibold"
                      : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#203B35]/5"
                  }`}
                  title="Idea group spaces and collaborator 1-on-1s"
                >
                  Ideas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("bookings");
                    setSelectedIdeaIdForDrilldown(null);
                  }}
                  className={`py-1.5 rounded-lg transition-all ${
                    activeTab === "bookings"
                      ? "bg-[#203B35] text-[#F6F3EB] shadow-sm font-semibold"
                      : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#203B35]/5"
                  }`}
                  title="Conversations for selected and confirmed Bookings"
                >
                  Bookings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("unread");
                    setSelectedIdeaIdForDrilldown(null);
                  }}
                  className={`py-1.5 rounded-lg transition-all relative ${
                    activeTab === "unread"
                      ? "bg-[#203B35] text-[#F6F3EB] shadow-sm font-semibold"
                      : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#203B35]/5"
                  }`}
                >
                  Unread
                </button>
              </div>

              {/* Booking Direction Sub-Filters (When Bookings tab is active) */}
              {activeTab === "bookings" && (
                <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-[#203B35]/10 text-[11px]">
                  <span className="text-[10px] uppercase font-bold text-stone-400 mr-0.5">Type:</span>
                  <button
                    type="button"
                    onClick={() => setBookingSubFilter("all")}
                    className={`px-2 py-0.5 rounded-md transition-all ${
                      bookingSubFilter === "all"
                        ? "bg-[#203B35] text-white font-medium"
                        : "text-stone-600 hover:bg-[#203B35]/5"
                    }`}
                  >
                    All ({bookingCounts.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingSubFilter("incoming")}
                    className={`px-2 py-0.5 rounded-md transition-all ${
                      bookingSubFilter === "incoming"
                        ? "bg-[#203B35] text-white font-medium"
                        : "text-stone-600 hover:bg-[#203B35]/5"
                    }`}
                    title="Clients who booked your services"
                  >
                    Client ({bookingCounts.incoming})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingSubFilter("outgoing")}
                    className={`px-2 py-0.5 rounded-md transition-all ${
                      bookingSubFilter === "outgoing"
                        ? "bg-[#203B35] text-white font-medium"
                        : "text-stone-600 hover:bg-[#203B35]/5"
                    }`}
                    title="Creators whose services you booked"
                  >
                    Booked ({bookingCounts.outgoing})
                  </button>
                </div>
              )}

              {/* Search Bar */}
              <div className="mt-3 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#203B35]/40" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search accessible conversations..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#203B35]/12 rounded-lg text-[#282B2A] placeholder:text-[#203B35]/40 focus:outline-none focus:ring-1 focus:ring-[#203B35]/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#203B35]/6">
              {/* SPECIAL MODE: "Ideas" tab - Step 1: Select Idea, Step 2: Choose group or individual conversation */}
              {activeTab === "ideas" ? (
                selectedIdeaIdForDrilldown && currentDrilledIdea ? (
                  // DRILL-DOWN VIEW: Conversations within selected Idea
                  <div className="p-3 space-y-3">
                    <button
                      type="button"
                      onClick={() => setSelectedIdeaIdForDrilldown(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#203B35] hover:underline"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>Back to All Ideas</span>
                    </button>

                    <div className="p-3 bg-[#FAF8F3] rounded-xl border border-[#203B35]/10">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#203B35]/10 text-[#203B35]">
                          {currentDrilledIdea.relation === "my_idea" ? "My Idea" : "Joined Idea"}
                        </span>
                        <span className="text-[11px] text-stone-500 font-mono">
                          {currentDrilledIdea.status}
                        </span>
                      </div>
                      <h4 className="font-serif text-base text-[#203B35] mt-1 font-medium">
                        {currentDrilledIdea.title}
                      </h4>
                      <p className="text-[11px] text-stone-500">{currentDrilledIdea.discipline}</p>
                    </div>

                    {/* Shared Team Group Conversation */}
                    {currentDrilledIdea.groupConv && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 px-1">
                          Shared Team Discussion
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectConversation(currentDrilledIdea.groupConv!.id)}
                          className={`w-full text-left p-3 rounded-xl transition-all border ${
                            activeConversationId === currentDrilledIdea.groupConv.id
                              ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35]"
                              : "bg-white hover:bg-[#FAF8F3] border-[#203B35]/10 text-[#282B2A]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-xs flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5" />
                              Team Group Space
                            </span>
                            <span className="text-[10px] opacity-75">
                              {currentDrilledIdea.groupConv.latestActivityDisplay}
                            </span>
                          </div>
                          <p
                            className={`text-xs mt-1 line-clamp-1 ${
                              activeConversationId === currentDrilledIdea.groupConv.id
                                ? "text-[#F6F3EB]/80"
                                : "text-stone-500"
                            }`}
                          >
                            {currentDrilledIdea.groupConv.latestMessage?.content || "No messages yet"}
                          </p>
                        </button>
                      </div>
                    )}

                    {/* Available Individual Conversations for this Idea */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 px-1">
                        {currentDrilledIdea.relation === "my_idea"
                          ? "Authorized 1-on-1 Collaborator Conversations"
                          : "Private 1-on-1 with Idea Owner"}
                      </span>

                      {currentDrilledIdea.directConvs.length === 0 &&
                      currentDrilledIdea.applicationConvs.length === 0 ? (
                        <div className="p-3 text-center text-xs text-stone-400 bg-white/50 rounded-xl border border-dashed border-[#203B35]/10">
                          No private 1-on-1 conversations yet.
                        </div>
                      ) : (
                        <>
                          {currentDrilledIdea.directConvs.map((conv) => (
                            <button
                              key={conv.id}
                              type="button"
                              onClick={() => handleSelectConversation(conv.id)}
                              className={`w-full text-left p-3 rounded-xl transition-all border ${
                                activeConversationId === conv.id
                                  ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35]"
                                  : "bg-white hover:bg-[#FAF8F3] border-[#203B35]/10 text-[#282B2A]"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-xs">
                                  {conv.otherParty.name}
                                </span>
                                <span className="text-[10px] opacity-75 font-mono">
                                  {conv.latestActivityDisplay}
                                </span>
                              </div>
                              <span className="text-[11px] opacity-75 block">
                                {conv.otherParty.role}
                              </span>
                              <p
                                className={`text-xs mt-1 line-clamp-1 ${
                                  activeConversationId === conv.id
                                    ? "text-[#F6F3EB]/80"
                                    : "text-stone-500"
                                }`}
                              >
                                {conv.latestMessage?.content || "Private 1-on-1 conversation"}
                              </p>
                            </button>
                          ))}

                          {currentDrilledIdea.applicationConvs.map((conv) => (
                            <button
                              key={conv.id}
                              type="button"
                              onClick={() => handleSelectConversation(conv.id)}
                              className={`w-full text-left p-3 rounded-xl transition-all border ${
                                activeConversationId === conv.id
                                  ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35]"
                                  : "bg-white hover:bg-[#FAF8F3] border-[#203B35]/10 text-[#282B2A]"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-xs">
                                  {conv.otherParty.name}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#C8BDE0]/20 text-[#203B35] font-medium">
                                  {currentDrilledIdea.relation === "my_idea" ? "Applicant" : "Owner"}
                                </span>
                              </div>
                              <p
                                className={`text-xs mt-1 line-clamp-1 ${
                                  activeConversationId === conv.id
                                    ? "text-[#F6F3EB]/80"
                                    : "text-stone-500"
                                }`}
                              >
                                {conv.latestMessage?.content || "Private 1-on-1 conversation"}
                              </p>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  // LIST OF IDEAS: Grouped by "My Idea" vs "Joined Idea"
                  <div className="p-3 space-y-4">
                    <div className="text-[11px] text-stone-500 px-1 leading-relaxed">
                      Select an Idea to access its shared group conversation and authorized
                      individual channels:
                    </div>

                    {filteredIdeaSummaries.length === 0 ? (
                      <div className="p-6 text-center text-xs text-stone-500 space-y-2">
                        <Lightbulb className="h-7 w-7 mx-auto text-stone-300" />
                        <p className="font-medium text-[#203B35]">
                          {searchQuery.trim()
                            ? "No matching ideas found"
                            : "No Idea conversations yet"}
                        </p>
                        <p className="text-[11px] text-stone-400">
                          {searchQuery.trim()
                            ? "Try searching by idea title, participant, or message."
                            : "Apply to an Idea or collaborate on one to unlock Idea messaging."}
                        </p>
                      </div>
                    ) : (
                      filteredIdeaSummaries.map((ideaSummary) => (
                        <button
                          key={ideaSummary.ideaId}
                          type="button"
                          onClick={() => setSelectedIdeaIdForDrilldown(ideaSummary.ideaId)}
                          className="w-full text-left p-3.5 bg-white hover:bg-[#FAF8F3] rounded-xl border border-[#203B35]/10 transition-all hover:border-[#203B35]/25 shadow-sm group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                ideaSummary.relation === "my_idea"
                                  ? "bg-[#203B35] text-[#F6F3EB]"
                                  : "bg-[#9DB5A5]/25 text-[#203B35]"
                              }`}
                            >
                              {ideaSummary.relation === "my_idea" ? "My Idea" : "Joined Idea"}
                            </span>
                            <span className="text-[11px] text-stone-400 font-mono">
                              {ideaSummary.status}
                            </span>
                          </div>
                          <h4 className="font-serif text-[15px] text-[#203B35] font-medium mt-1.5 group-hover:text-[#203B35]">
                            {ideaSummary.title}
                          </h4>
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#203B35]/5 text-xs text-stone-500">
                            <span>
                              {(() => {
                                const oneOnOneCount =
                                  ideaSummary.directConvs.length +
                                  ideaSummary.applicationConvs.length;
                                const parts: string[] = [];
                                if (ideaSummary.groupConv) parts.push("1 Group");
                                if (oneOnOneCount > 0) parts.push(`${oneOnOneCount} 1-on-1`);
                                return parts.join(" · ") || "No active threads";
                              })()}
                            </span>
                            <span className="text-[#203B35] font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                              Open <ChevronRight className="h-3 w-3" />
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )
              ) : (
                // STANDARD CONVERSATION LIST (For All, Individual, Bookings, Unread)
                visibleConversations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-500 space-y-2">
                    <MessageSquare className="h-8 w-8 mx-auto text-stone-300" />
                    <p className="font-medium text-[#203B35]">No conversations found</p>
                    <p className="text-[11px] text-stone-400">
                      CreativeSpace only creates conversations for verified Idea stages and selected
                      Bookings.
                    </p>
                  </div>
                ) : (
                  visibleConversations.map((item) => {
                    const isSelected = item.id === activeConversationId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectConversation(item.id)}
                        className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 relative ${
                          isSelected
                            ? "bg-[#203B35]/8 text-[#203B35]"
                            : "hover:bg-white/80 text-[#282B2A]"
                        }`}
                      >
                        {/* Unread indicator */}
                        {item.unreadCount > 0 && (
                          <span className="absolute left-1.5 top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-[#203B35]" />
                        )}

                        {/* Avatar */}
                        <div
                          className="h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 text-white shadow-sm"
                          style={{ backgroundColor: item.otherParty.avatarTone || "#203B35" }}
                        >
                          {item.otherParty.name.slice(0, 2).toUpperCase()}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-xs text-[#203B35] truncate">
                              {item.otherParty.name}
                            </span>
                            <span className="text-[10px] text-stone-400 font-mono shrink-0">
                              {item.latestActivityDisplay}
                            </span>
                          </div>

                          {/* Context Source Tag & Title */}
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {/* Differentiate Booking Types: Client Booking (Incoming) vs Booked Service (Outgoing) */}
                            {item.sourceType === "booking" ? (
                              item.bookingDirection === "outgoing" ? (
                                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-600/15 text-amber-900 border border-amber-600/25">
                                  Booked Service
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#C8BDE0]/30 text-[#203B35] border border-[#203B35]/15">
                                  Client Booking
                                </span>
                              )
                            ) : item.sourceType === "idea" ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#9DB5A5]/25 text-[#203B35] border border-[#9DB5A5]/35">
                                Idea Group
                              </span>
                            ) : item.sourceType === "application" ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-600/10 text-blue-900 border border-blue-600/20">
                                Idea App
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#203B35]/10 text-[#203B35] border border-[#203B35]/15">
                                Idea Direct
                              </span>
                            )}

                            <span className="text-[11px] text-stone-500 truncate font-serif">
                              {item.title}
                            </span>
                          </div>

                          <p className="text-xs text-stone-600 truncate mt-1">
                            {item.latestMessage?.content || "Conversation channel established"}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )
              )}
            </div>
          </div>

          {/* ========================================================= */}
          {/* RIGHT COLUMN: ACTIVE CHAT PANE & COMPOSER                 */}
          {/* ========================================================= */}
          <div className="flex-1 flex flex-col bg-white">
            {activeConversation ? (
              <>
                {/* Chat Header */}
                <div className="px-5 py-3.5 border-b border-[#203B35]/10 flex items-center justify-between bg-[#FAF8F3]">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0 shadow-sm"
                      style={{
                        backgroundColor:
                          activeConversation.otherParty.avatarTone || "#203B35",
                      }}
                    >
                      {activeConversation.otherParty.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-serif text-base text-[#203B35] font-semibold leading-tight">
                          {activeConversation.otherParty.name}
                        </h3>
                        <span className="text-[10px] text-stone-500 font-mono">
                          @{activeConversation.otherParty.handle}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-stone-500 font-medium">
                          {activeConversation.otherParty.role}
                        </span>
                        <span className="text-stone-300">•</span>
                        <span className="text-[11px] text-[#203B35] font-serif font-medium truncate max-w-[280px]">
                          {activeConversation.title}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Header Status, Direction Badge & Navigation Links */}
                  <div className="flex items-center gap-2">
                    {/* Booking Direction Context Badge */}
                    {activeConversation.sourceType === "booking" && (
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                          activeConversation.bookingDirection === "outgoing"
                            ? "bg-amber-500/15 text-amber-900 border-amber-500/25"
                            : "bg-[#203B35]/10 text-[#203B35] border-[#203B35]/15"
                        }`}
                      >
                        {activeConversation.bookingDirection === "outgoing"
                          ? "Booked Creator Service · Outgoing"
                          : "Client Booking Request · Incoming"}
                      </span>
                    )}

                    <span
                      className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                        activeConversation.isReadOnly
                          ? "bg-stone-100 text-stone-600 border-stone-200"
                          : "bg-[#203B35]/5 text-[#203B35] border-[#203B35]/15"
                      }`}
                    >
                      {activeConversation.statusBadge.label}
                    </span>
                  </div>
                </div>

                {/* Messages Stream - Scroll container scoped internally */}
                <div
                  ref={messagesContainerRef}
                  className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FAF8F3]/40"
                >
                  {/* Security Note Banner */}
                  <div className="text-center py-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 border border-stone-200/80 text-[11px] text-stone-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#9DB5A5]" />
                      <span>
                        {activeConversation.sourceType === "booking"
                          ? activeConversation.bookingDirection === "outgoing"
                            ? "Booked service channel · Coordinate project brief, references, and delivery"
                            : "Incoming client booking · Coordinate service requirements, schedule, and deliverables"
                          : activeConversation.sourceType === "idea"
                          ? "Shared Idea collaboration channel · Team discussion for active collaborators"
                          : "Private 1-on-1 Idea discussion · Owner & participant channel"}
                      </span>
                    </div>
                  </div>

                  {activeMessages.length === 0 ? (
                    <div className="py-16 text-center text-xs text-stone-400 space-y-2">
                      <MessageSquare className="h-8 w-8 mx-auto text-stone-300" />
                      <p className="text-stone-600 font-medium">Conversation open</p>
                      <p>
                        This channel is reserved for discussions regarding this specific{" "}
                        {activeConversation.sourceType === "booking" ? "Booking" : "Idea"}.
                      </p>
                    </div>
                  ) : (
                    activeMessages.map((msg) => {
                      const isMe =
                        msg.senderHandle.toLowerCase() === currentUserHandle.toLowerCase();

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                        >
                          <div className="flex items-baseline gap-2 mb-1 px-1">
                            <span className="text-[11px] font-semibold text-[#203B35]">
                              {isMe ? "You" : msg.senderName}
                            </span>
                            <span className="text-[10px] text-stone-400 font-mono">
                              {msg.timestamp}
                            </span>
                          </div>

                          <div
                            className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-sm ${
                              isMe
                                ? "bg-[#203B35] text-[#F6F3EB] rounded-br-sm"
                                : "bg-white text-[#282B2A] border border-[#203B35]/10 rounded-bl-sm"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.content}</p>

                            {/* Generic Attachments Preview in Message */}
                            {msg.attachmentUrl && (
                              <div className="mt-2.5 pt-2 border-t border-current/15">
                                {msg.attachmentType === "image" ? (
                                  <div className="space-y-1">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={msg.attachmentUrl}
                                      alt={msg.attachmentCaption || "Attachment image"}
                                      className="max-h-56 max-w-full rounded-lg object-cover border border-black/10 shadow-sm"
                                    />
                                    {msg.attachmentCaption && (
                                      <p className="text-[10px] opacity-80 font-mono">
                                        {msg.attachmentCaption}
                                      </p>
                                    )}
                                  </div>
                                ) : msg.attachmentType === "qr_code" ? (
                                  <div className="p-2.5 bg-white text-[#282B2A] rounded-xl inline-block text-center border border-stone-200 shadow-sm">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={msg.attachmentUrl}
                                      alt="Settlement QR Code"
                                      className="h-28 w-28 mx-auto"
                                    />
                                    {msg.attachmentCaption && (
                                      <p className="text-[10px] text-stone-600 mt-1 font-mono font-medium">
                                        {msg.attachmentCaption}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <a
                                    href={msg.attachmentUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    download={msg.attachmentCaption || true}
                                    className={`inline-flex items-center gap-2 p-2 rounded-xl text-[11px] font-medium border transition-colors ${
                                      isMe
                                        ? "bg-white/10 hover:bg-white/20 border-white/20 text-[#F6F3EB]"
                                        : "bg-stone-50 hover:bg-stone-100 border-stone-200 text-[#203B35]"
                                    }`}
                                  >
                                    <FileText className="h-4 w-4 shrink-0" />
                                    <span className="truncate max-w-[200px]">
                                      {msg.attachmentCaption || "View Attached Document"}
                                    </span>
                                    <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Composer or Read-Only Notice */}
                {activeConversation.isReadOnly ? (
                  <div className="p-4 bg-stone-50 border-t border-stone-200 text-center">
                    <div className="inline-flex items-center gap-2 text-xs text-stone-600 font-medium">
                      <Lock className="h-4 w-4 text-stone-400" />
                      <span>
                        {activeConversation.readOnlyReason ||
                          "This conversation is archived in read-only mode."}
                      </span>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 border-t border-[#203B35]/10 bg-white"
                  >
                    {sendError && (
                      <div className="mb-2 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
                        <span>{sendError}</span>
                        <button
                          type="button"
                          onClick={() => setSendError(null)}
                          className="text-red-500 hover:text-red-700"
                          title="Dismiss error"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    {/* Active pending attachment pill */}
                    {attachment && (
                      <div className="mb-2 p-2.5 bg-[#FAF8F3] rounded-xl border border-[#203B35]/15 flex items-center justify-between text-xs shadow-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="p-1 rounded-lg bg-[#203B35]/10 text-[#203B35]">
                            {attachment.type === "image" ? (
                              <ImageIcon className="h-3.5 w-3.5" />
                            ) : attachment.type === "qr_code" ? (
                              <QrCode className="h-3.5 w-3.5" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="truncate">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                              Pending {attachment.type === "qr_code" ? "QR Code" : attachment.type === "image" ? "Image" : "File"} Attachment
                            </span>
                            <span className="font-medium text-[#203B35] truncate block">
                              {attachment.caption || "Attached file"}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachment(null)}
                          className="text-stone-400 hover:text-stone-700 p-1 rounded-md hover:bg-stone-200/50 transition-colors"
                          title="Remove attachment"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {/* Generic Attachments Trigger (Available for all conversation types) */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowAttachMenu((prev) => !prev)}
                          className={`p-2 rounded-xl border transition-colors ${
                            showAttachMenu || attachment
                              ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35]"
                              : "border-[#203B35]/15 text-[#203B35] hover:bg-[#203B35]/5"
                          }`}
                          title="Add attachments (Files, Artwork, Settlement QR)"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>

                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleNativeFileUpload}
                          className="hidden"
                          aria-label="Upload attachment"
                        />

                        {showAttachMenu && (
                          <div className="absolute bottom-12 left-0 w-64 bg-white border border-[#203B35]/15 rounded-xl shadow-xl p-2 z-30 text-xs space-y-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400 px-2 py-1">
                              Add Attachment
                            </div>

                            {/* 1. Upload File / Image from computer */}
                            <button
                              type="button"
                              onClick={() => {
                                fileInputRef.current?.click();
                              }}
                              className="w-full text-left p-2 rounded-lg hover:bg-[#FAF8F3] flex items-center gap-2.5 text-[#203B35] transition-colors"
                            >
                              <UploadCloud className="h-4 w-4 text-[#9DB5A5]" />
                              <div>
                                <span className="font-medium block">Upload from Device</span>
                                <span className="text-[10px] text-stone-400">Image, PDF, audio or document</span>
                              </div>
                            </button>

                            {/* 2. Artwork / Image Link */}
                            <button
                              type="button"
                              onClick={handleAttachArtworkPreset}
                              className="w-full text-left p-2 rounded-lg hover:bg-[#FAF8F3] flex items-center gap-2.5 text-[#203B35] transition-colors"
                            >
                              <ImageIcon className="h-4 w-4 text-[#9DB5A5]" />
                              <div>
                                <span className="font-medium block">Artwork or Image</span>
                                <span className="text-[10px] text-stone-400">Visual proof, sketch, or moodboard</span>
                              </div>
                            </button>

                            {/* 3. Document / Project Brief */}
                            <button
                              type="button"
                              onClick={handleAttachDocumentPreset}
                              className="w-full text-left p-2 rounded-lg hover:bg-[#FAF8F3] flex items-center gap-2.5 text-[#203B35] transition-colors"
                            >
                              <FileText className="h-4 w-4 text-[#9DB5A5]" />
                              <div>
                                <span className="font-medium block">Project Document / Brief</span>
                                <span className="text-[10px] text-stone-400">Spec sheet or contract brief</span>
                              </div>
                            </button>

                            {/* 4. Settlement QR */}
                            <button
                              type="button"
                              onClick={handleAttachPresetQR}
                              className="w-full text-left p-2 rounded-lg hover:bg-[#FAF8F3] flex items-center gap-2.5 text-[#203B35] transition-colors"
                            >
                              <QrCode className="h-4 w-4 text-[#9DB5A5]" />
                              <div>
                                <span className="font-medium block">Settlement QR Code</span>
                                <span className="text-[10px] text-stone-400">Direct studio payment QR</span>
                              </div>
                            </button>
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={
                          activeConversation.sourceType === "booking"
                            ? activeConversation.bookingDirection === "outgoing"
                              ? `Message creator ${activeConversation.otherParty.name}...`
                              : `Message client ${activeConversation.otherParty.name}...`
                            : `Message ${activeConversation.otherParty.name}...`
                        }
                        className="flex-1 text-xs bg-[#FAF8F3] border border-[#203B35]/12 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#203B35]/30 text-[#282B2A]"
                      />

                      <button
                        type="submit"
                        disabled={sending || (!draft.trim() && !attachment)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#203B35] text-[#F6F3EB] text-xs font-semibold hover:bg-[#162A26] disabled:opacity-40 transition-all shadow-sm"
                      >
                        <span>Send</span>
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-stone-400 space-y-2">
                <MessageSquare className="h-10 w-10 text-stone-300" />
                <p className="font-serif text-base text-[#203B35] font-normal">
                  Select a conversation to begin
                </p>
                <p className="max-w-xs text-stone-500">
                  Communications are accessible exclusively through authorized Idea collaborations
                  and selected Bookings.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}