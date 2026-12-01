"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  DollarSign,
  Sparkles,
  Calendar,
  Clock,
  ShieldAlert,
  Send,
  Plus,
  CheckCircle2,
  XCircle,
  AlertCircle,
  MessageSquare,
  Lock,
  RotateCcw,
  UserPlus,
  Edit,
  ArrowLeft,
  ChevronRight,
  Archive,
  Layers,
  History,
  Info,
  SlidersHorizontal,
  Eye,
  ExternalLink,
  Check,
} from "lucide-react";
import { PublicIdeaView, PublicRoleData, PublicIdeaData } from "./PublicIdeaView";
import { IdeaCardData } from "./IdeaCard";
import { InviteCreatorModal } from "./InviteCreatorModal";

interface RoleData extends PublicRoleData {
  participants: Array<{
    id: string;
    joinedAt: string;
    user: {
      id: string;
      username: string;
      displayName: string;
      avatarUrl?: string | null;
    };
  }>;
}

interface IdeaDetailProps {
  idea: PublicIdeaData & {
    counts: {
      pendingApplications: number;
      pendingInvitations: number;
      participants: number;
    };
    activityLogs: Array<{
      id: string;
      actionType: string;
      details: any;
      createdAt: string;
      actor: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl?: string | null;
      };
    }>;
  };
  relatedIdeas?: IdeaCardData[];
  currentUserId?: string | null;
  initialViewMode?: "opportunity" | "workspace";
}

export function IdeaDetailView({
  idea: initialIdea,
  relatedIdeas = [],
  currentUserId,
  initialViewMode = "opportunity",
}: IdeaDetailProps) {
  const router = useRouter();
  const [idea, setIdea] = useState(initialIdea);

  // View mode: "opportunity" (public editorial opportunity detail page) vs "workspace" (private management / group chat)
  const [viewMode, setViewMode] = useState<"opportunity" | "workspace">(
    initialViewMode === "workspace" && initialIdea.isCollaborator ? "workspace" : "opportunity"
  );

  // Workspace active tab
  const [workspaceTab, setWorkspaceTab] = useState<
    "chat" | "applications" | "invitations" | "participants" | "status" | "activity"
  >(initialIdea.isOwner ? "applications" : "chat");

  // Invite creator modal
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // Status transition loader
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Messaging state
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);

  // Owner applications / invitations state
  const [ownerApplications, setOwnerApplications] = useState<any[]>([]);
  const [ownerInvitations, setOwnerInvitations] = useState<any[]>([]);
  const [loadingHub, setLoadingHub] = useState(false);

  // Refresh idea data
  const refreshData = async () => {
    try {
      const res = await fetch(`/api/ideas/${idea.id}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setIdea((prev) => ({
          ...prev,
          ...data.data,
        }));
      }
    } catch (err) {
      console.error("Failed to refresh idea data:", err);
    }
  };

  // Load messages
  const loadMessages = async () => {
    if (!idea.canAccessMessaging) return;
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/messages`);
      const data = await res.json();
      if (res.ok && data.data) {
        setMessages(data.data.messages || []);
      }
    } catch (err) {
      console.error("Failed to load messages:", err);
    } finally {
      setLoadingMessages(false);
    }
  };

  // Load management lists
  const loadManagementData = async () => {
    if (!idea.isOwner) return;
    setLoadingHub(true);
    try {
      const [appsRes, invsRes] = await Promise.all([
        fetch(`/api/ideas/${idea.id}/applications`),
        fetch(`/api/ideas/${idea.id}/invitations`),
      ]);
      const [appsData, invsData] = await Promise.all([appsRes.json(), invsRes.json()]);
      if (appsRes.ok) setOwnerApplications(appsData.data || []);
      if (invsRes.ok) setOwnerInvitations(invsData.data || []);
    } catch (err) {
      console.error("Failed to load management data:", err);
    } finally {
      setLoadingHub(false);
    }
  };

  // When switching workspace tabs
  useEffect(() => {
    if (viewMode === "workspace") {
      if (workspaceTab === "chat") {
        loadMessages();
      } else if (
        (workspaceTab === "applications" || workspaceTab === "invitations") &&
        idea.isOwner
      ) {
        loadManagementData();
      }
    }
  }, [viewMode, workspaceTab]);

  // Handle lifecycle status change (IDEA-005, IDEA-006, IDEA-007)
  const handleStatusChange = async (nextStatus: string) => {
    if (!idea.isOwner) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to update status");
        return;
      }
      await refreshData();
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Owner Application Decision (accept/reject)
  const handleApplicationDecision = async (applicationId: string, action: "accept" | "reject") => {
    try {
      const res = await fetch(
        `/api/ideas/${idea.id}/applications/${applicationId}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to process decision");
        return;
      }
      await loadManagementData();
      await refreshData();
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to process decision");
    }
  };

  // Owner withdraw sent invitation
  const handleWithdrawInvitation = async (invitationId: string) => {
    if (!confirm("Withdraw this invitation?")) return;
    try {
      const res = await fetch(
        `/api/ideas/${idea.id}/invitations/${invitationId}/withdraw`,
        {
          method: "POST",
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to withdraw invitation");
        return;
      }
      await loadManagementData();
      await refreshData();
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to withdraw");
    }
  };

  // Send group chat message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sendingMessage) return;

    setSendingMessage(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newMessage.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to send message");
        return;
      }
      setNewMessage("");
      setMessages((prev) => [...prev, data.data]);
    } catch (err: any) {
      alert(err.message || "Failed to send message");
    } finally {
      setSendingMessage(false);
    }
  };

  // IF PUBLIC OPPORTUNITY VIEW MODE: Render PublicIdeaView
  if (viewMode === "opportunity" || !idea.isCollaborator) {
    return (
      <PublicIdeaView
        idea={idea}
        relatedIdeas={relatedIdeas}
        currentUserId={currentUserId}
        onOpenWorkspace={idea.isCollaborator ? () => setViewMode("workspace") : undefined}
        onRefreshData={refreshData}
      />
    );
  }

  // ELSE: RENDER COLLABORATOR WORKSPACE & OWNER MANAGEMENT HUB
  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16">
      {/* Top Bar with return to public opportunity view */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#203B35]/10 dark:border-stone-800 pb-4">
        <button
          onClick={() => setViewMode("opportunity")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#203B35] dark:text-[#E5A93C] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to Public Opportunity Page</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#EFECE2] dark:bg-stone-800 px-3 py-1 text-xs font-medium text-[#203B35] dark:text-[#F5F0E8]">
            {idea.isOwner ? "Owner Management Hub" : "Collaborator Workspace"}
          </span>
          <span className="text-xs font-mono text-[#756D64] dark:text-[#A89F94]">
            Status: <strong>{idea.status}</strong>
          </span>
        </div>
      </div>

      {/* Header Info */}
      <div className="space-y-2">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#203B35] dark:text-[#F5F0E8]">
          {idea.title} — Collaboration Space
        </h1>
        <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
          {idea.isOwner
            ? "Manage applications, invite creators, transition lifecycle statuses, and coordinate in the private team chat."
            : "Coordinate creative tasks and communicate with the Idea Owner and fellow collaborators."}
        </p>
      </div>

      {/* Workspace Tabs */}
      <div className="flex items-center gap-2 border-b border-[#203B35]/15 dark:border-stone-800 overflow-x-auto">
        {idea.isOwner && (
          <button
            onClick={() => setWorkspaceTab("applications")}
            className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
              workspaceTab === "applications"
                ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
                : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Applications</span>
            {idea.counts.pendingApplications > 0 && (
              <span className="rounded-full bg-red-600 text-white text-[10px] px-2 py-0.5 font-mono">
                {idea.counts.pendingApplications}
              </span>
            )}
          </button>
        )}

        {idea.isOwner && (
          <button
            onClick={() => setWorkspaceTab("invitations")}
            className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
              workspaceTab === "invitations"
                ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
                : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>Invitations</span>
            {idea.counts.pendingInvitations > 0 && (
              <span className="rounded-full bg-stone-500 text-white text-[10px] px-2 py-0.5 font-mono">
                {idea.counts.pendingInvitations}
              </span>
            )}
          </button>
        )}

        <button
          onClick={() => setWorkspaceTab("chat")}
          className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
            workspaceTab === "chat"
              ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
              : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>Group Discussion</span>
          {!idea.canAccessMessaging && <Lock className="h-3.5 w-3.5 text-stone-400" />}
        </button>

        <button
          onClick={() => setWorkspaceTab("participants")}
          className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
            workspaceTab === "participants"
              ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
              : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Team Roster ({idea.participants.length})</span>
        </button>

        {idea.isOwner && (
          <button
            onClick={() => setWorkspaceTab("status")}
            className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
              workspaceTab === "status"
                ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
                : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Lifecycle Status</span>
          </button>
        )}

        {idea.isOwner && (
          <button
            onClick={() => setWorkspaceTab("activity")}
            className={`border-b-2 px-4 py-3 text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
              workspaceTab === "activity"
                ? "border-[#203B35] text-[#203B35] dark:border-[#E5A93C] dark:text-[#E5A93C] font-semibold"
                : "border-transparent text-[#756D64] hover:text-[#203B35] dark:text-[#A89F94] dark:hover:text-[#F5F0E8]"
            }`}
          >
            <History className="h-4 w-4" />
            <span>Activity Log</span>
          </button>
        )}
      </div>

      {/* WORKSPACE TAB 1: APPLICATIONS (Owner Only) */}
      {workspaceTab === "applications" && idea.isOwner && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
              Applicant Pitches & Proposals
            </h2>
            <button
              onClick={loadManagementData}
              className="text-xs text-[#756D64] hover:underline"
            >
              Refresh List
            </button>
          </div>

          {loadingHub ? (
            <div className="py-12 text-center text-xs text-[#756D64]">Loading applications...</div>
          ) : ownerApplications.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-[#203B35]/20 dark:border-stone-800 text-xs text-[#756D64]">
              No applications received yet.
            </div>
          ) : (
            <div className="space-y-3">
              {ownerApplications.map((app) => (
                <div
                  key={app.id}
                  className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <Link href={`/profile/${app.applicant.username}`}>
                        {app.applicant.avatarUrl ? (
                          <img
                            src={app.applicant.avatarUrl}
                            alt={app.applicant.displayName || app.applicant.username}
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-stone-200 dark:bg-stone-800 flex items-center justify-center text-xs font-bold">
                            {(app.applicant.displayName || app.applicant.username)
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                        )}
                      </Link>
                      <div>
                        <Link
                          href={`/profile/${app.applicant.username}`}
                          className="text-xs font-bold hover:underline"
                        >
                          {app.applicant.displayName || app.applicant.username}
                        </Link>
                        <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                          Applied for role: <strong>{app.role.title}</strong>
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider ${
                        app.status === "Pending"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : app.status === "Accepted"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#EFECE2]/70 dark:bg-stone-900 p-3.5 text-xs text-[#203B35] dark:text-[#F5F0E8] leading-relaxed whitespace-pre-line">
                    "{app.message}"
                  </div>

                  {app.proposedAmount && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-900 dark:text-amber-300 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <DollarSign className="h-3.5 w-3.5" />
                        <span>Alternative Compensation Proposal:</span>
                        <span className="font-mono">
                          NPR {app.proposedAmount.toLocaleString()}
                        </span>
                      </div>
                      {app.proposedExplanation && (
                        <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                          Explanation: {app.proposedExplanation}
                        </p>
                      )}
                    </div>
                  )}

                  {app.status === "Pending" && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#203B35]/10 dark:border-stone-800">
                      <button
                        onClick={() => handleApplicationDecision(app.id, "reject")}
                        className="rounded-xl border border-stone-300 dark:border-stone-700 px-3.5 py-1.5 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100"
                      >
                        Decline Pitch
                      </button>
                      <button
                        onClick={() => handleApplicationDecision(app.id, "accept")}
                        className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Accept Collaborator
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WORKSPACE TAB 2: INVITATIONS (Owner Only) */}
      {workspaceTab === "invitations" && idea.isOwner && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                Direct Creator Invitations
              </h2>
              <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
                Proactively invite creators with matching skills to join specific roles.
              </p>
            </div>
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-3.5 py-2 text-xs font-medium text-[#FAF8F3] dark:text-[#181513]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Send New Invitation</span>
            </button>
          </div>

          {loadingHub ? (
            <div className="py-12 text-center text-xs text-[#756D64]">Loading invitations...</div>
          ) : ownerInvitations.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-[#203B35]/20 dark:border-stone-800 text-xs text-[#756D64]">
              No invitations sent yet. Click "Send New Invitation" to invite creators directly.
            </div>
          ) : (
            <div className="space-y-3">
              {ownerInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                      Invited: {inv.invitee.displayName || inv.invitee.username} (@{inv.invitee.username})
                    </p>
                    <p className="text-[#756D64] dark:text-[#A89F94]">
                      Role: <strong>{inv.role.title}</strong> • Sent on{" "}
                      {new Date(inv.createdAt).toLocaleDateString()}
                    </p>
                    {inv.message && (
                      <p className="italic text-[#756D64] dark:text-[#A89F94]">"{inv.message}"</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider ${
                        inv.status === "Pending"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : inv.status === "Accepted"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                      }`}
                    >
                      {inv.status}
                    </span>
                    {inv.status === "Pending" && (
                      <button
                        onClick={() => handleWithdrawInvitation(inv.id)}
                        className="rounded-xl border border-red-200 dark:border-red-900 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WORKSPACE TAB 3: GROUP DISCUSSION (Messaging) */}
      {workspaceTab === "chat" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                Collaborator Discussion & Coordination
              </h2>
              <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
                Private conversation between the Idea Owner and accepted collaborators.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {idea.isMessagingReadOnly && (
                <span className="inline-flex items-center gap-1 text-xs text-stone-500 font-medium">
                  <Lock className="h-3.5 w-3.5" /> Read-Only
                </span>
              )}
              <Link
                href={`/messages?ideaId=${idea.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#203B35]/15 bg-white dark:bg-stone-900 text-xs font-medium text-[#203B35] dark:text-[#E5A93C] hover:bg-[#203B35]/5 transition-colors"
              >
                <span>Studio Messages</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] overflow-hidden flex flex-col h-[500px]">
            {/* Message History */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {loadingMessages ? (
                <div className="text-center py-12 text-xs text-[#756D64]">Loading conversation...</div>
              ) : messages.length === 0 ? (
                <div className="text-center py-16 text-xs text-[#756D64] space-y-2">
                  <MessageSquare className="h-8 w-8 mx-auto text-stone-300 dark:text-stone-700" />
                  <p>No messages yet. Say hello and introduce yourself to the team!</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.senderId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[11px] text-[#756D64]">
                        <span>{msg.sender.displayName || msg.sender.username}</span>
                        <span>•</span>
                        <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <div
                        className={`rounded-2xl px-4 py-2.5 text-xs max-w-md leading-relaxed whitespace-pre-line ${
                          isMe
                            ? "bg-[#203B35] text-[#FAF8F3] dark:bg-[#E5A93C] dark:text-[#181513]"
                            : "bg-[#EFECE2] text-[#203B35] dark:bg-stone-800 dark:text-[#F5F0E8]"
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={handleSendMessage}
              className="p-3 border-t border-[#203B35]/10 dark:border-stone-800 bg-white dark:bg-[#151311] flex items-center gap-2"
            >
              <input
                type="text"
                disabled={idea.isMessagingReadOnly || sendingMessage}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder={
                  idea.isMessagingReadOnly
                    ? "Messaging is disabled because this Idea is completed or archived."
                    : "Type a message to the team..."
                }
                className="flex-1 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 px-3.5 py-2 text-xs text-[#203B35] dark:text-[#F5F0E8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={idea.isMessagingReadOnly || sendingMessage || !newMessage.trim()}
                className="rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* WORKSPACE TAB 4: PARTICIPANTS ROSTER */}
      {workspaceTab === "participants" && (
        <div className="space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
            Accepted Collaborators Roster
          </h2>
          {idea.participants.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-[#203B35]/20 dark:border-stone-800 text-xs text-[#756D64]">
              No collaborators have officially joined yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {idea.participants.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-4 flex items-center gap-3"
                >
                  <Link href={`/profile/${p.user.username}`}>
                    {p.user.avatarUrl ? (
                      <img
                        src={p.user.avatarUrl}
                        alt={p.user.displayName || p.user.username}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-stone-200 dark:bg-stone-800 flex items-center justify-center text-xs font-bold">
                        {(p.user.displayName || p.user.username).charAt(0).toUpperCase()}
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0">
                    <Link
                      href={`/profile/${p.user.username}`}
                      className="text-xs font-bold truncate block hover:underline"
                    >
                      {p.user.displayName || p.user.username}
                    </Link>
                    <p className="text-[11px] text-[#756D64] dark:text-[#A89F94] truncate">
                      Role: <strong>{p.role.title}</strong>
                    </p>
                    <span className="text-[10px] text-stone-400">
                      Joined via {p.joinedVia} • {new Date(p.joinedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WORKSPACE TAB 5: STATUS LIFECYCLE (Owner Only) */}
      {workspaceTab === "status" && idea.isOwner && (
        <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-6 space-y-6">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
              Lifecycle Status Transitions
            </h2>
            <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
              Current status: <strong>{idea.status}</strong>
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {idea.status === "Draft" && (
              <div className="flex items-center justify-between p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                <div>
                  <p className="font-semibold">Publish Concept to Community</p>
                  <p className="text-[#756D64]">
                    Move Idea to Recruiting so it appears in the public discovery feed.
                  </p>
                </div>
                <button
                  onClick={() => handleStatusChange("Recruiting")}
                  disabled={updatingStatus}
                  className="rounded-xl bg-[#203B35] text-white px-4 py-2 font-medium"
                >
                  Publish (Recruiting)
                </button>
              </div>
            )}

            {idea.status === "Recruiting" && (
              <div className="flex items-center justify-between p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                <div>
                  <p className="font-semibold">Move to In Progress (Production)</p>
                  <p className="text-[#756D64]">
                    Team is assembled and creative collaboration has commenced.
                  </p>
                </div>
                <button
                  onClick={() => handleStatusChange("InProgress")}
                  disabled={updatingStatus}
                  className="rounded-xl bg-amber-600 text-white px-4 py-2 font-medium"
                >
                  Begin In Progress
                </button>
              </div>
            )}

            {idea.status === "InProgress" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                  <div>
                    <p className="font-semibold">Reopen Recruitment</p>
                    <p className="text-[#756D64]">
                      Need more creators? Return to Recruiting without losing existing collaborators.
                    </p>
                  </div>
                  <button
                    onClick={() => handleStatusChange("Recruiting")}
                    disabled={updatingStatus}
                    className="rounded-xl border border-stone-300 px-4 py-2 font-medium"
                  >
                    Reopen Recruiting
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                  <div>
                    <p className="font-semibold">Mark Collaboration Completed</p>
                    <p className="text-[#756D64]">
                      All creative milestones finished. Discussion will become read-only.
                    </p>
                  </div>
                  <button
                    onClick={() => handleStatusChange("Completed")}
                    disabled={updatingStatus}
                    className="rounded-xl bg-indigo-600 text-white px-4 py-2 font-medium"
                  >
                    Complete Idea
                  </button>
                </div>
              </div>
            )}

            {idea.status === "Completed" && (
              <div className="flex items-center justify-between p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                <div>
                  <p className="font-semibold">Reopen Collaboration</p>
                  <p className="text-[#756D64]">
                    Returns status to In Progress and re-enables group discussion.
                  </p>
                </div>
                <button
                  onClick={() => handleStatusChange("InProgress")}
                  disabled={updatingStatus}
                  className="rounded-xl bg-amber-600 text-white px-4 py-2 font-medium"
                >
                  Reopen Collaboration
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WORKSPACE TAB 6: ACTIVITY LOG (Owner Only) */}
      {workspaceTab === "activity" && idea.isOwner && (
        <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#203B35] dark:text-[#F5F0E8]">
            Activity History & Audit Log
          </h2>
          {idea.activityLogs.length === 0 ? (
            <p className="text-xs text-[#756D64]">No logged actions recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {idea.activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#EFECE2]/50 dark:bg-stone-900 text-xs"
                >
                  <Clock className="h-4 w-4 shrink-0 mt-0.5 text-[#756D64]" />
                  <div className="space-y-0.5">
                    <p className="font-medium text-[#203B35] dark:text-[#F5F0E8]">
                      {log.actor?.displayName || log.actor?.username || "System"}: {log.actionType}
                    </p>
                    <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Invite Creator (Owner Only) */}
      {idea.isOwner && (
        <InviteCreatorModal
          ideaId={idea.id}
          roles={idea.roles}
          isOpen={isInviteModalOpen}
          onClose={() => setIsInviteModalOpen(false)}
          onSuccess={async () => {
            await loadManagementData();
            await refreshData();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
