"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "@/components/providers/AuthProvider";
import {
  Archive,
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Minus,
  QrCode,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  getConversationReadState,
  markConversationAsRead,
  normalizeBookingToConversation,
  type CentralizedConversationItem,
  type ConversationSourceType,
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
  type IdeaConversationData,
  type IdeaMessageItem,
} from "@/lib/ideaChatStore";
import {
  ensureApplicationConversation,
  getStoredApplicationConversations,
  normalizeApplicationToConversation,
  saveStoredApplicationConversations,
  subscribeToApplications,
  type ApplicationConversationData,
  type ApplicationMessageItem,
} from "@/lib/applicationChatStore";

export type InboxFilterTab = "all" | "idea" | "application" | "booking" | "unread";

export function CentralizedFloatingMessenger() {
  const { data: session } = useSession();
  const titleId = useId();

  // Current user handle
  const currentUserHandle = (
    session?.user?.username ||
    session?.user?.name?.toLowerCase().replace(/\s+/g, "_") ||
    ""
  ).toLowerCase();
  const currentUserName = session?.user?.name || "Creator";
  const currentUserId = session?.user?.id || "";

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<InboxFilterTab>("all");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Raw data collections
  const [bookings, setBookings] = useState<UnifiedBookingItem[]>(() => getStoredBookings());
  const [ideas, setIdeas] = useState<IdeaConversationData[]>(() => getStoredIdeaConversations());
  const [applications, setApplications] = useState<ApplicationConversationData[]>(() =>
    getStoredApplicationConversations()
  );
  const [readState, setReadState] = useState<Record<string, number>>(() =>
    getConversationReadState(currentUserHandle)
  );

  // Composer state
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachment, setAttachment] = useState<{
    url: string;
    type: "image" | "qr_code" | "file";
    caption?: string;
  } | null>(null);
  const [customImageUrl, setCustomImageUrl] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 1. Subscribe to bookingStore updates
  useEffect(() => {
    return subscribeToBookings((updated) => {
      setBookings(updated);
    });
  }, []);

  // 2. Subscribe to ideaChatStore updates
  useEffect(() => {
    return subscribeToIdeas((updated) => {
      setIdeas(updated);
    });
  }, []);

  // 3. Subscribe to applicationChatStore updates
  useEffect(() => {
    return subscribeToApplications((updated) => {
      setApplications(updated);
    });
  }, []);

    // 4. Fetch remote DB unified conversations and bookings if available
  useEffect(() => {
    let isMounted = true;
    async function fetchDbConversations() {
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
          const data = await convRes.json();
          if (isMounted && data.data) {
            if (data.data.ideas && data.data.ideas.length > 0) {
              setIdeas((prev) => {
                const existingIds = new Set(data.data.ideas.map((c: any) => c.ideaId));
                const nonDup = prev.filter((p) => !existingIds.has(p.ideaId));
                return [...data.data.ideas, ...nonDup];
              });
            }
            if (data.data.applications && data.data.applications.length > 0) {
              setApplications((prev) => {
                const existingIds = new Set(data.data.applications.map((c: any) => c.applicationId));
                const nonDup = prev.filter((p) => !existingIds.has(p.applicationId));
                return [...data.data.applications, ...nonDup];
              });
            }
          }
        }
      } catch {
        // silent fallback to mock store in offline or test mode
      }
    }
    fetchDbConversations();
    return () => {
      isMounted = false;
    };
  }, [currentUserHandle]);

  // 5. Listen to read-state changes
  useEffect(() => {
    const handleReadUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ userHandleOrId: string; state: Record<string, number> }>;
      if (custom.detail?.userHandleOrId.toLowerCase() === currentUserHandle.toLowerCase()) {
        setReadState(custom.detail.state);
      }
    };
    window.addEventListener("creativespace_read_state_updated", handleReadUpdate);
    return () => {
      window.removeEventListener("creativespace_read_state_updated", handleReadUpdate);
    };
  }, [currentUserHandle]);

  // 6. Global event listener (deep linking from any button or modal)
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const custom = e as CustomEvent<OpenCentralizedMessengerOptions>;
      const detail = custom.detail || {};
      setIsOpen(true);

      const targetId = detail.recordId || detail.ideaId || detail.applicationId || detail.bookingId;
      const type = detail.sourceType;

      if (!targetId) return;

      // Case A: Idea Group Chat
      if (type === "idea" || (!type && ideas.some((i) => i.ideaId === targetId || i.id === targetId))) {
        let foundIdea = ideas.find((i) => i.ideaId === targetId || i.id === targetId);
        if (!foundIdea) {
          // Create on-the-fly idea conversation if title provided
          const newIdeaConv: IdeaConversationData = {
            id: `conv-idea-${targetId}`,
            ideaId: targetId,
            title: detail.title || "Collaborative Space",
            discipline: "Creative Project",
            category: "Collaborative Space",
            stage: "Active Production",
            status: "InProgress",
            role: "Owner",
            ownerHandle: currentUserHandle,
            ownerName: currentUserName,
            isReadOnly: false,
            detailUrl: `/ideas/${targetId}`,
            updatedAtMs: Date.now(),
            participants: [],
            messages: [],
          };
          foundIdea = newIdeaConv;
          setIdeas((prev) => [newIdeaConv, ...prev]);
        }
        setActiveConversationId(foundIdea.id);
        markConversationAsRead(currentUserHandle, foundIdea.id);
        setReadState(getConversationReadState(currentUserHandle));
        return;
      }

      // Case B: Application 1-on-1 Inquiry
      if (
        type === "application" ||
        (!type && applications.some((a) => a.applicationId === targetId || a.id === targetId))
      ) {
        let foundApp = applications.find((a) => a.applicationId === targetId || a.id === targetId);
        if (!foundApp) {
          foundApp = ensureApplicationConversation({
            applicationId: targetId,
            ideaId: detail.ideaId || "",
            ideaTitle: detail.title || "Creative Collaboration",
            roleTitle: detail.roleTitle || "Collaborator",
            applicantName: detail.applicantName || "Creative Applicant",
            applicantHandle: detail.applicantHandle || "applicant",
            initialMessage: detail.initialMessage,
          });
          setApplications((prev) => [foundApp!, ...prev.filter((p) => p.id !== foundApp!.id)]);
        }
        setActiveConversationId(foundApp.id);
        markConversationAsRead(currentUserHandle, foundApp.id);
        setReadState(getConversationReadState(currentUserHandle));
        return;
      }

      // Case C: Booking 1-on-1 Order Thread
      if (type === "booking" || (!type && bookings.some((b) => b.id === targetId))) {
        const foundBooking = bookings.find((b) => b.id === targetId);
        if (foundBooking) {
          setActiveConversationId(foundBooking.id);
          markConversationAsRead(currentUserHandle, foundBooking.id);
          setReadState(getConversationReadState(currentUserHandle));
        }
      }
    };

    window.addEventListener("creativespace_open_centralized_messenger", handleOpen);
    window.addEventListener("creativespace_open_messenger", handleOpen);
    return () => {
      window.removeEventListener("creativespace_open_centralized_messenger", handleOpen);
      window.removeEventListener("creativespace_open_messenger", handleOpen);
    };
  }, [bookings, ideas, applications, currentUserHandle, currentUserName]);

  // Auto-scroll messages to bottom
  useEffect(() => {
    if (activeConversationId) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConversationId, bookings, ideas, applications]);

  // Normalize all three conversation types into unified stream
  const allConversations: CentralizedConversationItem[] = useMemo(() => {
    const list: CentralizedConversationItem[] = [];

    // 1. Bookings
    for (const b of bookings) {
      const conv = normalizeBookingToConversation(b, currentUserHandle, readState);
      if (conv) list.push(conv);
    }

    // 2. Ideas (Team Spaces)
    for (const i of ideas) {
      const conv = normalizeIdeaToConversation(i, currentUserHandle, readState);
      if (conv) list.push(conv);
    }

    // 3. Applications (1-on-1 Negotiations & Inquiries)
    for (const a of applications) {
      const conv = normalizeApplicationToConversation(a, currentUserHandle, readState);
      if (conv) list.push(conv);
    }

    // Sort descending by latestActivityAt
    list.sort((a, b) => b.latestActivityAt - a.latestActivityAt);
    return list;
  }, [bookings, ideas, applications, currentUserHandle, readState]);

  // Total unread count
  const totalUnreadCount = useMemo(() => {
    return allConversations.reduce((acc, c) => acc + c.unreadCount, 0);
  }, [allConversations]);

  // Category counts
  const tabCounts = useMemo(() => {
    return {
      all: allConversations.length,
      idea: allConversations.filter((c) => c.sourceType === "idea").length,
      application: allConversations.filter((c) => c.sourceType === "application").length,
      booking: allConversations.filter((c) => c.sourceType === "booking").length,
      unread: allConversations.filter((c) => c.unreadCount > 0).length,
    };
  }, [allConversations]);

  // Filtered list by Tab and Search query
  const filteredConversations = useMemo(() => {
    let result = allConversations;
    if (activeTab === "idea") result = result.filter((c) => c.sourceType === "idea");
    else if (activeTab === "application") result = result.filter((c) => c.sourceType === "application");
    else if (activeTab === "booking") result = result.filter((c) => c.sourceType === "booking");
    else if (activeTab === "unread") result = result.filter((c) => c.unreadCount > 0);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.otherParty.name.toLowerCase().includes(q) ||
          c.otherParty.handle.toLowerCase().includes(q) ||
          (c.subtitle && c.subtitle.toLowerCase().includes(q))
      );
    }

    return result;
  }, [allConversations, activeTab, searchQuery]);

  // Active conversation object
  const activeConversation = useMemo(() => {
    if (!activeConversationId) return null;
    return allConversations.find((c) => c.id === activeConversationId) || null;
  }, [allConversations, activeConversationId]);

  // Underlying raw items
  const activeBookingRaw = useMemo(() => {
    if (!activeConversation || activeConversation.sourceType !== "booking") return null;
    return bookings.find((b) => b.id === activeConversation.sourceRecordId) || null;
  }, [activeConversation, bookings]);

  const activeIdeaRaw = useMemo(() => {
    if (!activeConversation || activeConversation.sourceType !== "idea") return null;
    return (
      ideas.find(
        (i) => i.id === activeConversation.id || i.ideaId === activeConversation.sourceRecordId
      ) || null
    );
  }, [activeConversation, ideas]);

  const activeApplicationRaw = useMemo(() => {
    if (!activeConversation || activeConversation.sourceType !== "application") return null;
    return (
      applications.find(
        (a) => a.id === activeConversation.id || a.applicationId === activeConversation.sourceRecordId
      ) || null
    );
  }, [activeConversation, applications]);

  // Select conversation
  const handleSelectConversation = useCallback(
    (convId: string) => {
      setActiveConversationId(convId);
      markConversationAsRead(currentUserHandle, convId);
      setReadState(getConversationReadState(currentUserHandle));
    },
    [currentUserHandle]
  );

  // Send message inside conversation thread
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || (!draft.trim() && !attachment) || sending) return;
    if (activeConversation.isReadOnly) return;

    setSending(true);

    try {
      const content =
        draft.trim() ||
        (attachment?.caption ? `[Attachment: ${attachment.caption}]` : "[Image Attachment]");

      // Case 1: Booking
      if (activeConversation.sourceType === "booking" && activeBookingRaw) {
        const isDbBooking =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            activeBookingRaw.id
          );

        let persistedMsg: BookingMessage | null = null;
        if (isDbBooking) {
          try {
            const res = await fetch(`/api/bookings/${activeBookingRaw.id}/messages`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                content,
                ...(attachment
                  ? {
                      attachmentUrl: attachment.url,
                      attachmentType: attachment.type,
                      attachmentCaption: attachment.caption,
                    }
                  : {}),
              }),
            });
            if (res.ok) {
              const json = await res.json();
              persistedMsg = json?.data?.message || null;
            }
          } catch {
            // fallback below
          }
        }

        const newMsg: BookingMessage = persistedMsg || {
          id: `msg-${Date.now()}`,
          senderId: currentUserHandle,
          senderName: currentUserName,
          senderHandle: currentUserHandle,
          senderRole:
            activeBookingRaw.creatorHandle.toLowerCase() === currentUserHandle
              ? "creator"
              : "client",
          content,
          timestamp: "Just now",
          attachmentUrl: attachment?.url,
          attachmentType: attachment?.type,
          attachmentCaption: attachment?.caption,
        };

        const updated = bookings.map((b) =>
          b.id === activeBookingRaw.id
            ? { ...b, messages: [...(b.messages || []), newMsg] }
            : b
        );
        saveStoredBookings(updated);
        setBookings(updated);
      }

      // Case 2: Idea Group Chat
      else if (activeConversation.sourceType === "idea" && activeIdeaRaw) {
        const isDbUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            activeIdeaRaw.ideaId
          );

        if (isDbUuid) {
          try {
            await fetch(`/api/ideas/${activeIdeaRaw.ideaId}/messages`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ content }),
            });
          } catch {
            // fallback
          }
        }

        const newIdeaMsg: IdeaMessageItem = {
          id: `msg-idea-${Date.now()}`,
          senderId: currentUserId,
          senderName: currentUserName,
          senderHandle: currentUserHandle,
          senderTone: "#203B35",
          content,
          timestamp: "Just now",
          createdAtMs: Date.now(),
        };

        const updated = ideas.map((i) =>
          i.id === activeIdeaRaw.id || i.ideaId === activeIdeaRaw.ideaId
            ? {
                ...i,
                messages: [...(i.messages || []), newIdeaMsg],
                updatedAtMs: Date.now(),
              }
            : i
        );
        saveStoredIdeaConversations(updated);
        setIdeas(updated);
      }

      // Case 3: Application 1-on-1
      else if (activeConversation.sourceType === "application" && activeApplicationRaw) {
        const isDbUuid =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            activeApplicationRaw.applicationId
          );

        if (isDbUuid && activeApplicationRaw.ideaId) {
          try {
            await fetch(
              `/api/ideas/${activeApplicationRaw.ideaId}/applications/${activeApplicationRaw.applicationId}/messages`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content }),
              }
            );
          } catch {
            // fallback
          }
        }

        const newAppMsg: ApplicationMessageItem = {
          id: `msg-app-${Date.now()}`,
          senderId: currentUserId,
          senderName: currentUserName,
          senderHandle: currentUserHandle,
          senderTone: "#203B35",
          content,
          timestamp: "Just now",
          createdAtMs: Date.now(),
        };

        const updated = applications.map((a) =>
          a.id === activeApplicationRaw.id || a.applicationId === activeApplicationRaw.applicationId
            ? {
                ...a,
                messages: [...(a.messages || []), newAppMsg],
                updatedAtMs: Date.now(),
              }
            : a
        );
        saveStoredApplicationConversations(updated);
        setApplications(updated);
      }

      setDraft("");
      setAttachment(null);
      setShowAttachMenu(false);
    } finally {
      setSending(false);
    }
  };

  const handleAttachPresetQR = () => {
    if (!activeBookingRaw) return;
    const paymentTarget = prompt("Enter payment / settlement URL for QR code:");
    if (!paymentTarget?.trim()) return;
    setAttachment({
      url: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(paymentTarget.trim())}`,
      type: "qr_code",
      caption: `${activeBookingRaw.creatorName} Atelier · Direct Settlement QR`,
    });
    setShowAttachMenu(false);
  };

  const handleAttachCustomImage = () => {
    if (!customImageUrl.trim()) return;
    setAttachment({
      url: customImageUrl.trim(),
      type: "image",
      caption: "Reference Artwork Attachment",
    });
    setCustomImageUrl("");
    setShowAttachMenu(false);
  };

  return (
    <aside
      aria-label="CreativeSpace Centralized Messaging"
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-[140] select-none font-sans"
    >
      {/* ============================================================= */}
      {/* EXPANDED TWO-PANE MESSAGING DRAWER                            */}
      {/* ============================================================= */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="mb-3 w-[calc(100vw-32px)] sm:w-[720px] md:w-[760px] h-[600px] max-h-[85vh] rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] shadow-2xl flex overflow-hidden text-[#282B2A] animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          {/* =========================================================== */}
          {/* LEFT COLUMN: INBOX & CONVERSATION LIST                      */}
          {/* =========================================================== */}
          <div
            className={`w-full sm:w-[290px] border-r border-[#203B35]/10 shrink-0 flex flex-col bg-[#F6F3EB] ${
              activeConversation ? "hidden sm:flex" : "flex"
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#203B35]/10 px-4 py-3.5 bg-[#FAF8F3]">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#203B35] text-[#FAF8F3] shadow-xs">
                  <MessageSquare className="h-3.5 w-3.5 text-[#9DB5A5]" />
                </div>
                <div>
                  <h3 id={titleId} className="font-serif text-sm font-semibold text-[#203B35] leading-tight">
                    Messages
                  </h3>
                  <p className="text-[10px] text-[#5D635F]">
                    {allConversations.length} conversation{allConversations.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Minimize"
                  className="p-1 rounded-md text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close messages"
                  className="p-1 rounded-md text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="px-3 pt-2.5 pb-2 bg-[#FAF8F3] border-b border-[#203B35]/08 flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { key: "all", label: "All", count: tabCounts.all },
                  { key: "idea", label: "Ideas", count: tabCounts.idea },
                  { key: "application", label: "Apps", count: tabCounts.application },
                  { key: "booking", label: "Bookings", count: tabCounts.booking },
                  { key: "unread", label: "Unread", count: tabCounts.unread },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all shrink-0 ${
                      isActive
                        ? "bg-[#203B35] text-[#FAF8F3] shadow-xs"
                        : "bg-[#EFECE2]/80 text-[#203B35]/80 hover:bg-[#EFECE2]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`font-mono text-[9px] px-1 py-0.2 rounded-full ${
                          isActive
                            ? "bg-white/20 text-[#FAF8F3]"
                            : "bg-[#203B35]/10 text-[#203B35]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="px-3 py-2 bg-[#F6F3EB] border-b border-[#203B35]/06">
              <div className="relative">
                <Search className="h-3 w-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5D635F]/60" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter conversations..."
                  className="w-full pl-7 pr-2.5 py-1 text-[11px] rounded-lg border border-[#203B35]/10 bg-white placeholder:text-[#5D635F]/50 focus:outline-none focus:ring-1 focus:ring-[#203B35]/30 text-[#282B2A]"
                />
              </div>
            </div>

            {/* Conversation List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#203B35]/06">
              {filteredConversations.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2 text-[#5D635F]">
                  <MessageSquare className="h-6 w-6 text-[#9DB5A5]" />
                  <p className="font-serif text-xs text-[#203B35] font-medium">No conversations</p>
                  <p className="text-[11px] text-[#5D635F]/80 max-w-[200px]">
                    {activeTab === "unread"
                      ? "All caught up! No unread messages."
                      : "Conversations for this category will appear here."}
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = activeConversationId === conv.id;
                  const isUnread = conv.unreadCount > 0;
                  const isIdea = conv.sourceType === "idea";
                  const isApp = conv.sourceType === "application";

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className={`w-full text-left p-3 flex items-start gap-2.5 transition-colors relative ${
                        isSelected
                          ? "bg-[#EFECE2] text-[#203B35]"
                          : "hover:bg-[#FAF8F3] text-[#282B2A]"
                      }`}
                    >
                      {/* Left Accent indicator for active */}
                      {isSelected && (
                        <span className="absolute left-0 top-0 bottom-0 w-1 bg-[#203B35]" />
                      )}

                      {/* Avatar */}
                      <div className="relative shrink-0 mt-0.5">
                        <div
                          className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[11px] font-medium font-mono shadow-xs"
                          style={{ backgroundColor: conv.otherParty.avatarTone || "#203B35" }}
                        >
                          {conv.otherParty.name.charAt(0)}
                        </div>
                        {isUnread && (
                          <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#E5A93C] ring-2 ring-white" />
                        )}
                      </div>

                      {/* Conversation Content */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-serif text-xs truncate ${
                              isUnread ? "font-bold text-[#203B35]" : "font-medium text-[#203B35]"
                            }`}
                          >
                            {conv.otherParty.name}
                          </span>
                          <span className="font-mono text-[9px] text-[#5D635F] shrink-0">
                            {conv.latestActivityDisplay}
                          </span>
                        </div>

                        {/* Context Chip */}
                        <div className="flex items-center gap-1 text-[10px]">
                          <span
                            className={`inline-flex items-center px-1 py-0.1 rounded font-mono text-[8.5px] uppercase font-bold tracking-wider ${
                              isIdea
                                ? "bg-[#203B35]/10 text-[#203B35]"
                                : isApp
                                ? "bg-[#E5A93C]/20 text-[#8E5A1C]"
                                : "bg-[#9DB5A5]/25 text-[#1B362F]"
                            }`}
                          >
                            {isIdea ? "Idea" : isApp ? "App" : "Booking"}
                          </span>
                          <span className="truncate text-[#5D635F] text-[10.5px]">
                            {conv.title}
                          </span>
                        </div>

                        {/* Snippet */}
                        <p
                          className={`text-[11px] truncate leading-tight ${
                            isUnread ? "text-[#203B35] font-semibold" : "text-[#5D635F]"
                          }`}
                        >
                          {conv.latestMessage
                            ? `${
                                conv.latestMessage.senderHandle.toLowerCase() === currentUserHandle
                                  ? "You: "
                                  : ""
                              }${conv.latestMessage.content}`
                            : "Click to start discussion"}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* =========================================================== */}
          {/* RIGHT COLUMN: ACTIVE CONVERSATION THREAD                    */}
          {/* =========================================================== */}
          <div
            className={`flex-1 flex flex-col min-w-0 bg-[#FAF8F3] ${
              !activeConversation ? "hidden sm:flex" : "flex"
            }`}
          >
            {!activeConversation ? (
              /* Empty state when no conversation is selected */
              <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3 text-[#5D635F]">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFECE2] text-[#203B35]">
                  <MessageSquare className="h-6 w-6 text-[#9DB5A5]" />
                </div>
                <div className="space-y-1 max-w-[280px]">
                  <h4 className="font-serif text-sm font-semibold text-[#203B35]">
                    Select a Conversation
                  </h4>
                  <p className="text-xs text-[#5D635F] leading-relaxed">
                    Choose an Idea team space, Application inquiry, or Service booking from the left to start collaborating.
                  </p>
                </div>
              </div>
            ) : (
              /* Thread Content */
              <>
                {/* Header Context Banner */}
                <div className="flex items-center justify-between border-b border-[#203B35]/10 px-4 py-3 bg-[#F6F3EB]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveConversationId(null)}
                      aria-label="Back to conversations"
                      className="sm:hidden p-1 rounded-md text-[#5D635F] hover:bg-[#EFECE2]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>

                    <div
                      className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[12px] font-medium font-mono shrink-0 shadow-xs"
                      style={{ backgroundColor: activeConversation.otherParty.avatarTone || "#203B35" }}
                    >
                      {activeConversation.otherParty.name.charAt(0)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-serif text-sm font-semibold text-[#203B35] truncate">
                          {activeConversation.otherParty.name}
                        </span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.2 rounded font-mono text-[9px] uppercase font-bold tracking-wider ${
                            activeConversation.sourceType === "idea"
                              ? "bg-[#203B35]/10 text-[#203B35]"
                              : activeConversation.sourceType === "application"
                              ? "bg-[#E5A93C]/20 text-[#8E5A1C]"
                              : "bg-[#9DB5A5]/25 text-[#1B362F]"
                          }`}
                        >
                          {activeConversation.sourceType === "idea"
                            ? "Idea Team Space"
                            : activeConversation.sourceType === "application"
                            ? "Application Inquiry"
                            : "Booking"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5D635F] truncate">
                        <span className="truncate max-w-[200px] font-medium text-[#203B35]">
                          {activeConversation.title}
                        </span>
                        {activeConversation.subtitle && (
                          <>
                            <span>·</span>
                            <span className="truncate">{activeConversation.subtitle}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeConversation.sourceType === "idea" && activeIdeaRaw && (
                      <Link
                        href={`/ideas/${activeIdeaRaw.ideaId}`}
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFECE2] text-[#203B35] text-[11px] font-mono hover:bg-[#203B35] hover:text-[#FAF8F3] transition-colors"
                      >
                        <span>View Idea</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      title="Close"
                      className="p-1 rounded-md text-[#5D635F] hover:bg-[#EFECE2]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Read-Only Notice */}
                {activeConversation.isReadOnly && (
                  <div className="px-4 py-2 bg-[#EFECE2]/90 border-b border-[#203B35]/10 text-[11px] text-[#5D635F] flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-[#5D635F] shrink-0" />
                    <span>
                      {activeConversation.readOnlyReason ||
                        "This discussion is archived. Message history is preserved in read-only mode."}
                    </span>
                  </div>
                )}

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAF8F3]">
                  {/* Context Milestone Header */}
                  <div className="text-center my-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFECE2]/70 text-[#5D635F] text-[10px] font-mono">
                      <Sparkles className="h-2.5 w-2.5 text-[#E5A93C]" />
                      <span>Connected for {activeConversation.title}</span>
                    </span>
                  </div>

                  {/* Render Booking Messages */}
                  {activeConversation.sourceType === "booking" && activeBookingRaw && (
                    <>
                      {activeBookingRaw.messages.length === 0 ? (
                        <div className="h-48 flex flex-col items-center justify-center text-center text-[#5D635F] space-y-1">
                          <MessageSquare className="h-6 w-6 text-[#9DB5A5]" />
                          <p className="text-xs">No messages yet. Start your conversation.</p>
                        </div>
                      ) : (
                        activeBookingRaw.messages.map((msg) => {
                          const isMe = msg.senderHandle.toLowerCase() === currentUserHandle;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                            >
                              <div className="flex items-center gap-1 text-[9.5px] text-[#5D635F] mb-1 px-1 font-mono">
                                <span>{msg.senderName}</span>
                                <span>·</span>
                                <span>{msg.timestamp}</span>
                              </div>
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                                  isMe
                                    ? "bg-[#203B35] text-[#FAF8F3] rounded-br-xs"
                                    : "bg-[#EFECE2] text-[#282B2A] rounded-bl-xs border border-[#203B35]/08"
                                }`}
                              >
                                {msg.content}
                                {msg.attachmentUrl && (
                                  <div className="mt-2 rounded-lg overflow-hidden border border-white/20">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={msg.attachmentUrl}
                                      alt={msg.attachmentCaption || "Attachment"}
                                      className="max-h-48 w-auto object-cover"
                                    />
                                    {msg.attachmentCaption && (
                                      <p className="text-[10px] p-1 font-mono bg-black/40 text-white">
                                        {msg.attachmentCaption}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  )}

                  {/* Render Idea Messages */}
                  {activeConversation.sourceType === "idea" && activeIdeaRaw && (
                    <>
                      {activeIdeaRaw.messages.length === 0 ? (
                        <div className="h-48 flex flex-col items-center justify-center text-center text-[#5D635F] space-y-1">
                          <MessageSquare className="h-6 w-6 text-[#9DB5A5]" />
                          <p className="text-xs">Team discussion is open. Say hello to collaborators!</p>
                        </div>
                      ) : (
                        activeIdeaRaw.messages.map((msg) => {
                          const isMe = msg.senderHandle.toLowerCase() === currentUserHandle;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                            >
                              <div className="flex items-center gap-1 text-[9.5px] text-[#5D635F] mb-1 px-1 font-mono">
                                <span>{msg.senderName}</span>
                                <span>·</span>
                                <span>{msg.timestamp}</span>
                              </div>
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                                  isMe
                                    ? "bg-[#203B35] text-[#FAF8F3] rounded-br-xs"
                                    : "bg-[#EFECE2] text-[#282B2A] rounded-bl-xs border border-[#203B35]/08"
                                }`}
                              >
                                {msg.content}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  )}

                  {/* Render Application Messages */}
                  {activeConversation.sourceType === "application" && activeApplicationRaw && (
                    <>
                      {/* Application Info Card */}
                      <div className="rounded-xl border border-[#E5A93C]/30 bg-[#F6F3EB] p-3 text-xs space-y-1.5 mb-2">
                        <div className="flex items-center justify-between">
                          <span className="font-serif font-semibold text-[#203B35]">
                            {activeApplicationRaw.roleTitle}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#E5A93C]/20 text-[#8E5A1C] font-mono text-[9.5px] font-medium">
                            {activeApplicationRaw.status}
                          </span>
                        </div>
                        {activeApplicationRaw.compensationTerms && (
                          <p className="text-[11px] text-[#5D635F] font-mono">
                            Terms: {activeApplicationRaw.compensationTerms}
                          </p>
                        )}
                        <p className="text-[10px] text-[#5D635F]/80">
                          Direct 1-on-1 discussion between applicant and idea owner.
                        </p>
                      </div>

                      {activeApplicationRaw.messages.length === 0 ? (
                        <div className="h-36 flex flex-col items-center justify-center text-center text-[#5D635F] space-y-1">
                          <MessageSquare className="h-6 w-6 text-[#9DB5A5]" />
                          <p className="text-xs">No inquiry messages yet. Send a note to align on scope.</p>
                        </div>
                      ) : (
                        activeApplicationRaw.messages.map((msg) => {
                          const isMe = msg.senderHandle.toLowerCase() === currentUserHandle;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                            >
                              <div className="flex items-center gap-1 text-[9.5px] text-[#5D635F] mb-1 px-1 font-mono">
                                <span>{msg.senderName}</span>
                                <span>·</span>
                                <span>{msg.timestamp}</span>
                              </div>
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                                  isMe
                                    ? "bg-[#203B35] text-[#FAF8F3] rounded-br-xs"
                                    : "bg-[#EFECE2] text-[#282B2A] rounded-bl-xs border border-[#203B35]/08"
                                }`}
                              >
                                {msg.content}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Footer Message Composer */}
                <div className="border-t border-[#203B35]/10 p-3 bg-[#F6F3EB]">
                  {activeConversation.isReadOnly ? (
                    <div className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2] p-2.5 text-center text-[11px] text-[#5D635F]">
                      Messaging is locked for completed or archived collaborations.
                    </div>
                  ) : (
                    <form onSubmit={handleSendMessage} className="space-y-2">
                      {/* Attachment preview if selected */}
                      {attachment && (
                        <div className="flex items-center justify-between rounded-lg bg-[#EFECE2] p-2 text-xs border border-[#203B35]/10">
                          <div className="flex items-center gap-2 truncate">
                            <ImageIcon className="h-4 w-4 text-[#203B35] shrink-0" />
                            <span className="truncate font-mono text-[11px]">
                              {attachment.caption || "Attachment ready"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAttachment(null)}
                            className="p-1 text-[#5D635F] hover:text-[#203B35]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Attach Menu */}
                      {showAttachMenu && (
                        <div className="rounded-xl bg-[#FAF8F3] border border-[#203B35]/15 p-2.5 shadow-md space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#5D635F]">
                            <span>Add Attachment</span>
                            <button
                              type="button"
                              onClick={() => setShowAttachMenu(false)}
                              className="p-0.5 text-[#5D635F] hover:text-[#203B35]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          {activeConversation.sourceType === "booking" && (
                            <button
                              type="button"
                              onClick={handleAttachPresetQR}
                              className="w-full text-left p-1.5 rounded-lg hover:bg-[#EFECE2] text-xs flex items-center gap-2 text-[#203B35]"
                            >
                              <QrCode className="h-4 w-4 text-[#E5A93C]" />
                              <span>Attach Studio Settlement QR Code</span>
                            </button>
                          )}
                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="text"
                              value={customImageUrl}
                              onChange={(e) => setCustomImageUrl(e.target.value)}
                              placeholder="Paste reference image URL..."
                              className="flex-1 rounded-lg border border-[#203B35]/15 px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#203B35]"
                            />
                            <button
                              type="button"
                              onClick={handleAttachCustomImage}
                              className="px-2.5 py-1 rounded-lg bg-[#203B35] text-[#FAF8F3] text-xs font-mono"
                            >
                              Attach
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAttachMenu((prev) => !prev)}
                          aria-label="Add attachment"
                          className="p-2 rounded-xl text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
                        >
                          <ImageIcon className="h-4 w-4" />
                        </button>

                        <input
                          type="text"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder="Write a message..."
                          disabled={sending}
                          className="flex-1 rounded-xl border border-[#203B35]/15 bg-white px-3 py-2 text-xs text-[#282B2A] placeholder:text-[#5D635F]/60 focus:outline-none focus:ring-2 focus:ring-[#203B35]/20"
                        />

                        <button
                          type="submit"
                          disabled={(!draft.trim() && !attachment) || sending}
                          aria-label="Send message"
                          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================================= */}
      {/* COLLAPSED FLOATING PILL LAUNCHER (BOTTOM RIGHT)               */}
      {/* ============================================================= */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          isOpen
            ? "Close messages"
            : totalUnreadCount > 0
            ? `Open messages, ${totalUnreadCount} unread`
            : "Open messages"
        }
        className="flex items-center gap-2.5 rounded-full bg-[#203B35] px-4 py-2.5 text-[#FAF8F3] shadow-lg hover:shadow-xl hover:bg-[#162A26] hover:scale-[1.02] active:scale-[0.98] transition-all border border-[#FAF8F3]/30 group"
      >
        <div className="relative flex items-center justify-center">
          <MessageSquare className="h-4 w-4 text-[#9DB5A5] transition-transform group-hover:rotate-[-6deg]" />
          {totalUnreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-2 w-2 rounded-full bg-[#E5A93C] ring-2 ring-[#203B35]" />
          )}
        </div>
        <span className="font-serif text-sm tracking-wide font-medium">Messages</span>
        {totalUnreadCount > 0 && (
          <span className="flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#E5A93C] px-1 font-mono text-[10px] font-bold text-[#203B35]">
            {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
          </span>
        )}
      </button>
    </aside>
  );
}
