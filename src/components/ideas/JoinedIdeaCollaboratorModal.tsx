"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  Users,
  MessageSquare,
  LogOut,
  Calendar,
  Sparkles,
  ShieldAlert,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Clock,
  Briefcase,
  Camera,
  Film,
  Music,
  BookOpen,
  Box,
  Palette,
  ArrowUpRight,
  Lock,
  Layers,
  Info,
} from "lucide-react";

interface CollaboratorTeammate {
  id: string;
  userId: string;
  roleId: string;
  roleTitle: string;
  joinedAt: string | Date;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  };
}

interface JoinedIdeaRole {
  id: string;
  title: string;
  quantityNeeded: number;
  acceptedCount: number;
  description?: string | null;
  responsibilities?: string | null;
  skills?: string[];
  compensationType: string;
  status?: "Open" | "Filled" | "Closed";
  isOpen?: boolean;
}

interface SafeActivityItem {
  id: string;
  action: string;
  metadata?: any;
  createdAt: string | Date;
  actor?: {
    id: string;
    username: string;
    displayName: string;
  } | null;
}

export interface JoinedIdeaDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  objectives?: string | null;
  guidelines?: string | null;
  coverImage?: string | null;
  coverUrl?: string | null;
  supportingMedia?: any;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string | Date;
  updatedAt?: string | Date;
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
  };
  myParticipation?: {
    roleId: string;
    roleTitle: string;
    responsibilities?: string | null;
    compensationType?: string;
    compensationAmount?: number | null;
    compensationCurrency?: string;
    joinedAt: string | Date;
  };
  participants: CollaboratorTeammate[];
  roles: JoinedIdeaRole[];
  activityLogs?: SafeActivityItem[];
}

interface JoinedIdeaCollaboratorModalProps {
  idea: JoinedIdeaDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onLeaveSuccess: (ideaId: string) => void;
  onOpenChat?: (ideaId: string) => void;
}

const IDEA_STATUS_META: Record<
  JoinedIdeaDetail["status"],
  { label: string; badgeClass: string; dotClass: string }
> = {
  Draft: {
    label: "Draft",
    badgeClass: "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15",
    dotClass: "bg-[#5D635F]",
  },
  Recruiting: {
    label: "Recruiting",
    badgeClass: "bg-[#2E7D5B]/12 text-[#203B35] border-[#2E7D5B]/25",
    dotClass: "bg-[#2E7D5B]",
  },
  InProgress: {
    label: "In Progress",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    dotClass: "bg-amber-500",
  },
  Completed: {
    label: "Completed",
    badgeClass: "bg-[#203B35] text-[#FAF8F3] border-[#203B35]",
    dotClass: "bg-[#E5A93C]",
  },
  Archived: {
    label: "Archived",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
    dotClass: "bg-stone-500",
  },
};

const SAFE_TEAM_ACTIVITY_ACTIONS = new Set([
  "IdeaCreated",
  "IdeaPublished",
  "IdeaStatusChanged",
  "ParticipantJoined",
  "ParticipantLeft",
  "RoleAdded",
  "RoleUpdated",
  "RoleRemoved",
]);

function getCategoryVisual(category: string) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("photo") || cat.includes("camera") || cat.includes("portrait")) {
    return {
      icon: Camera,
      gradient: "from-[#1B332E] via-[#203B35] to-[#162A26]",
      label: category || "Photography",
    };
  }
  if (cat.includes("film") || cat.includes("video") || cat.includes("cinema") || cat.includes("direct")) {
    return {
      icon: Film,
      gradient: "from-[#233530] via-[#1B2F2A] to-[#13221E]",
      label: category || "Filmmaking",
    };
  }
  if (cat.includes("music") || cat.includes("audio") || cat.includes("sound")) {
    return {
      icon: Music,
      gradient: "from-[#243438] via-[#1E2E32] to-[#152327]",
      label: category || "Music & Sound",
    };
  }
  if (cat.includes("writ") || cat.includes("story") || cat.includes("screenplay") || cat.includes("literat")) {
    return {
      icon: BookOpen,
      gradient: "from-[#283832] via-[#20312B] to-[#172520]",
      label: category || "Writing & Story",
    };
  }
  if (cat.includes("3d") || cat.includes("animat") || cat.includes("motion") || cat.includes("game")) {
    return {
      icon: Box,
      gradient: "from-[#2A332C] via-[#212B24] to-[#18211B]",
      label: category || "3D & Animation",
    };
  }
  return {
    icon: Palette,
    gradient: "from-[#203B35] via-[#1A312C] to-[#142622]",
    label: category || "Visual Arts",
  };
}

function formatDateLabel(value?: string | Date | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatSafeActivityMessage(item: SafeActivityItem): string {
  const actorName = item.actor?.displayName || item.actor?.username || "Team member";
  const meta = item.metadata && typeof item.metadata === "object" ? item.metadata : {};

  switch (item.action) {
    case "IdeaCreated":
      return `${actorName} created the creative concept`;
    case "IdeaPublished":
      return `${actorName} published the Idea for collaboration`;
    case "IdeaStatusChanged": {
      const nextStatus =
        meta.newStatus === "InProgress"
          ? "In Progress"
          : meta.newStatus || meta.status || "updated";
      return `${actorName} moved collaboration status to ${nextStatus}`;
    }
    case "ParticipantJoined":
      return `${actorName} joined as ${meta.roleTitle || "a collaborator"}`;
    case "ParticipantLeft":
      return `${actorName} stepped down from ${meta.roleTitle || "their role"}`;
    case "RoleAdded":
      return `${actorName} added the ${meta.title || meta.roleTitle || "new"} role`;
    case "RoleUpdated":
      return `${actorName} updated role details${meta.title ? ` for ${meta.title}` : ""}`;
    case "RoleRemoved":
      return `${actorName} closed or removed an unfilled role`;
    default:
      return `${actorName} updated collaboration details`;
  }
}

export function JoinedIdeaCollaboratorModal({
  idea,
  isOpen,
  onClose,
  onLeaveSuccess,
  onOpenChat,
}: JoinedIdeaCollaboratorModalProps) {
  const [mounted, setMounted] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [fetchedDetail, setFetchedDetail] = useState<Partial<JoinedIdeaDetail> | null>(null);
  const leavePanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setConfirmLeaveOpen(false);
      setLeaveReason("");
      setError(null);
      setCoverFailed(false);
      setFetchedDetail(null);
    }
  }, [isOpen, idea?.id]);

  // Refresh latest details (roles, owner bio, team, safe updates) while displaying initial prop immediately
  useEffect(() => {
    if (!isOpen || !idea?.id || idea.id.startsWith("idea-")) return;
    let cancelled = false;

    fetch(`/api/ideas/${idea.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.data) return;
        const d = json.data;
        const mappedParticipants: CollaboratorTeammate[] = Array.isArray(d.participants)
          ? d.participants.map((p: any) => ({
              id: p.id,
              userId: p.userId,
              roleId: p.roleId,
              roleTitle: p.role?.title || p.roleTitle || "Collaborator",
              joinedAt: p.joinedAt,
              user: p.user,
            }))
          : [];

        setFetchedDetail({
          title: d.title,
          description: d.description,
          category: d.category,
          objectives: d.objectives,
          guidelines: d.guidelines,
          coverImage: d.coverImage,
          supportingMedia: d.supportingMedia,
          status: d.status,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          owner: d.owner,
          roles: Array.isArray(d.roles) ? d.roles : undefined,
          participants: mappedParticipants,
          activityLogs: Array.isArray(d.activityLogs) ? d.activityLogs : [],
        });
      })
      .catch(() => {
        // Keep initial dashboard snapshot on transient failure
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, idea?.id]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submittingLeave) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submittingLeave, onClose]);

  useEffect(() => {
    if (confirmLeaveOpen) {
      leavePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [confirmLeaveOpen]);

  const activeIdea = useMemo<JoinedIdeaDetail | null>(() => {
    if (!idea) return null;
    if (!fetchedDetail) return idea;
    return {
      ...idea,
      ...fetchedDetail,
      owner: fetchedDetail.owner || idea.owner,
      participants:
        fetchedDetail.participants && fetchedDetail.participants.length > 0
          ? fetchedDetail.participants
          : idea.participants,
      roles:
        fetchedDetail.roles && fetchedDetail.roles.length > 0
          ? fetchedDetail.roles
          : idea.roles,
      myParticipation: idea.myParticipation,
    };
  }, [idea, fetchedDetail]);

  if (!isOpen || !mounted || !activeIdea) return null;

  const statusMeta = IDEA_STATUS_META[activeIdea.status] || IDEA_STATUS_META.InProgress;
  const isConcluded =
    activeIdea.status === "Completed" || activeIdea.status === "Archived";
  const canViewPublic =
    activeIdea.status !== "Draft" && activeIdea.status !== "Archived";

  const visual = getCategoryVisual(activeIdea.category);
  const VisualIcon = visual.icon;
  const coverSrc =
    typeof (activeIdea.coverImage || activeIdea.coverUrl) === "string"
      ? (activeIdea.coverImage || activeIdea.coverUrl || "").trim()
      : "";
  const showCover = Boolean(coverSrc) && !coverFailed;

  const publishedDate = formatDateLabel(activeIdea.createdAt);
  const updatedDate = formatDateLabel(activeIdea.updatedAt);
  const joinedDate = formatDateLabel(activeIdea.myParticipation?.joinedAt);

  // Match assigned role record so collaborator can also view required skills & role summary
  const myRoleMatch = activeIdea.roles?.find((r) => {
    if (activeIdea.myParticipation?.roleId && r.id === activeIdea.myParticipation.roleId) {
      return true;
    }
    if (activeIdea.myParticipation?.roleTitle) {
      return (
        r.title.trim().toLowerCase() ===
        activeIdea.myParticipation.roleTitle.trim().toLowerCase()
      );
    }
    return false;
  });

  const myRoleSkills = Array.isArray(myRoleMatch?.skills)
    ? myRoleMatch.skills.filter((s) => typeof s === "string" && s.trim().length > 0)
    : [];
  const myRoleScope =
    activeIdea.myParticipation?.responsibilities ||
    myRoleMatch?.responsibilities ||
    myRoleMatch?.description ||
    null;

  // Accepted team members excluding accidental owner duplication
  const teammates = (activeIdea.participants || []).filter(
    (p) => p.user?.id !== activeIdea.owner?.id
  );

  // Safe supporting media items (links or image objects if owner attached public references)
  const supportingItems = Array.isArray(activeIdea.supportingMedia)
    ? activeIdea.supportingMedia.filter(Boolean)
    : [];

  // Safe collaboration milestones (never private application/invitation/negotiation logs)
  const safeMilestones = (activeIdea.activityLogs || [])
    .filter((log) => SAFE_TEAM_ACTIVITY_ACTIONS.has(log.action))
    .slice(0, 6);

  const handleConfirmLeave = async () => {
    setSubmittingLeave(true);
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${activeIdea.id}/leave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: leaveReason.trim() }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to leave collaboration");
      }

      onLeaveSuccess(activeIdea.id);
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred while leaving collaboration");
      setSubmittingLeave(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="collaborator-modal-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#203B35]/60 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submittingLeave) {
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-4xl rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Modal Header — Status & Concept Metadata live here */}
        <div className="bg-white/95 border-b border-[#203B35]/10 px-5 sm:px-8 py-4 sm:py-5 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECE2] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#203B35]">
                  <Users className="h-3 w-3 text-[#2E7D5B]" />
                  <span>Joined Collaboration</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${statusMeta.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F] px-2 py-0.5 rounded-full bg-[#FAF8F3] border border-[#203B35]/10">
                  {activeIdea.category}
                </span>
                {publishedDate && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#5D635F]">
                    <Calendar className="h-3 w-3 opacity-70" />
                    <span>Started {publishedDate}</span>
                  </span>
                )}
              </div>

              <h2
                id="collaborator-modal-title"
                className="font-serif text-xl sm:text-2xl font-bold text-[#203B35] tracking-tight leading-snug"
              >
                {activeIdea.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5D635F]">
                <Link
                  href={`/creators/${activeIdea.owner.username}`}
                  className="inline-flex items-center gap-1.5 hover:text-[#203B35] transition-colors group"
                >
                  <span>Concept Lead:</span>
                  <span className="font-semibold text-[#203B35] group-hover:underline">
                    {activeIdea.owner.displayName || activeIdea.owner.username}
                  </span>
                  <span className="font-mono text-[11px] text-[#5D635F]">
                    @{activeIdea.owner.username}
                  </span>
                  <ArrowUpRight className="h-3 w-3 opacity-60 group-hover:opacity-100" />
                </Link>

                {updatedDate && updatedDate !== publishedDate && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#5D635F]">
                    <Clock className="h-3 w-3 opacity-70" />
                    <span>Updated {updatedDate}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canViewPublic && (
                <Link
                  href={`/ideas/${activeIdea.id}`}
                  target="_blank"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                >
                  <span>Public Page</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}

              <button
                type="button"
                onClick={onClose}
                disabled={submittingLeave}
                className="rounded-full p-2 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors disabled:opacity-50"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-8 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Read-only notice for Completed / Archived Collaborations */}
          {isConcluded && (
            <div className="flex items-start gap-3 rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/70 px-4 py-3.5 text-xs text-[#203B35]">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-[#203B35]/80" />
              <div>
                <p className="font-semibold">
                  {activeIdea.status === "Completed"
                    ? "Collaboration Completed — Historical Record"
                    : "Collaboration Archived — Read-Only Record"}
                </p>
                <p className="mt-0.5 text-[#5D635F] leading-relaxed">
                  Your participation credits and team conversation history are preserved. Recruitment and new messages are closed.
                </p>
              </div>
            </div>
          )}

          {/* Cover Media / Editorial Artwork Banner */}
          <div className="relative h-44 sm:h-52 w-full rounded-2xl overflow-hidden border border-[#203B35]/12 bg-[#1E2E2A] shadow-sm">
            {showCover ? (
              <img
                src={coverSrc}
                alt={activeIdea.title}
                className="h-full w-full object-cover"
                onError={() => setCoverFailed(true)}
              />
            ) : (
              <div
                className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${visual.gradient} text-[#FAF8F3]/75 relative`}
              >
                <VisualIcon className="h-14 w-14 opacity-25" />
                <span className="absolute top-3 left-3 font-mono text-[10px] uppercase tracking-wider text-[#FAF8F3]/80 bg-black/25 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
                  {visual.label}
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/25 to-transparent" />
            <div className="absolute bottom-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="inline-flex items-center gap-2 rounded-full bg-black/45 backdrop-blur-md px-3 py-1 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E5A93C]" />
                <span>
                  Your role:{" "}
                  <strong className="font-semibold">
                    {activeIdea.myParticipation?.roleTitle || "Accepted Collaborator"}
                  </strong>
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 backdrop-blur-md px-3 py-1 font-mono text-[11px]">
                <Users className="h-3 w-3 text-[#E5A93C]" />
                <span>
                  {teammates.length + 1} {teammates.length + 1 === 1 ? "creator" : "creators"}
                </span>
              </span>
            </div>
          </div>

          {/* Two-Column Collaborator Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Concept Details, Roles, & Team Milestones */}
            <div className="lg:col-span-7 space-y-5">
              {/* About the Creative Concept */}
              <section className="rounded-2xl border border-[#203B35]/12 bg-white p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#2E7D5B]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                    About the Creative Concept
                  </h3>
                </div>

                <p className="text-sm text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed">
                  {activeIdea.description}
                </p>

                {activeIdea.objectives && (
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#203B35]/10 p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D635F]">
                      Creative Objectives
                    </p>
                    <p className="text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed">
                      {activeIdea.objectives}
                    </p>
                  </div>
                )}

                {activeIdea.guidelines && (
                  <div className="rounded-xl bg-[#FAF8F3] border border-[#203B35]/10 p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D635F]">
                      Collaboration Guidelines
                    </p>
                    <p className="text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed">
                      {activeIdea.guidelines}
                    </p>
                  </div>
                )}

                {supportingItems.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D635F]">
                      Reference Materials
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {supportingItems.map((item: any, idx: number) => {
                        const url = typeof item === "string" ? item : item?.url;
                        const label =
                          typeof item === "string"
                            ? `Reference ${idx + 1}`
                            : item?.title || item?.label || `Reference ${idx + 1}`;
                        if (!url) return null;
                        return (
                          <a
                            key={`${url}-${idx}`}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                          >
                            <span className="truncate max-w-[180px]">{label}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Other Collaboration Roles (Read-Only) */}
              {activeIdea.roles && activeIdea.roles.length > 0 && (
                <section className="rounded-2xl border border-[#203B35]/12 bg-white p-5 sm:p-6 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[#203B35]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                        Collaboration Roles ({activeIdea.roles.length})
                      </h3>
                    </div>
                    <span className="font-mono text-[10.5px] text-[#5D635F]">
                      Read-only
                    </span>
                  </div>

                  <div className="space-y-3">
                    {activeIdea.roles.map((r) => {
                      const isMyRole =
                        (activeIdea.myParticipation?.roleId &&
                          r.id === activeIdea.myParticipation.roleId) ||
                        (activeIdea.myParticipation?.roleTitle &&
                          r.title.trim().toLowerCase() ===
                            activeIdea.myParticipation.roleTitle.trim().toLowerCase());

                      const computedStatus: "Open" | "Filled" | "Closed" =
                        r.status === "Closed"
                          ? "Closed"
                          : r.status === "Filled" || r.acceptedCount >= r.quantityNeeded
                          ? "Filled"
                          : isConcluded
                          ? "Closed"
                          : "Open";

                      const roleStatusStyle =
                        computedStatus === "Filled"
                          ? "bg-[#203B35]/10 text-[#203B35] border-[#203B35]/15"
                          : computedStatus === "Closed"
                          ? "bg-stone-100 text-stone-600 border-stone-200"
                          : "bg-[#2E7D5B]/15 text-[#203B35] border-[#2E7D5B]/25";

                      const roleSkills = Array.isArray(r.skills)
                        ? r.skills.filter(
                            (s) => typeof s === "string" && s.trim().length > 0
                          )
                        : [];

                      return (
                        <div
                          key={r.id}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            isMyRole
                              ? "border-[#2E7D5B]/35 bg-[#FAF8F3]"
                              : "border-[#203B35]/10 bg-[#FAF8F3]/60"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[#203B35]">
                                  {r.title}
                                </span>
                                {isMyRole && (
                                  <span className="rounded-full bg-[#203B35] px-2 py-0.5 text-[10px] font-bold text-[#FAF8F3]">
                                    Your Role
                                  </span>
                                )}
                              </div>
                              {(r.description || r.responsibilities) && (
                                <p className="text-xs text-[#5D635F] leading-relaxed">
                                  {r.description || r.responsibilities}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] text-[#5D635F]">
                                {r.acceptedCount}/{r.quantityNeeded} assigned
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${roleStatusStyle}`}
                              >
                                {computedStatus}
                              </span>
                            </div>
                          </div>

                          {roleSkills.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {roleSkills.map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-full bg-white border border-[#203B35]/10 px-2.5 py-0.5 text-[10.5px] text-[#203B35]/85"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Safe Collaboration Milestones (only team-safe events) */}
              {safeMilestones.length > 0 && (
                <section className="rounded-2xl border border-[#203B35]/12 bg-white p-5 sm:p-6 space-y-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#203B35]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                      Recent Collaboration Updates
                    </h3>
                  </div>
                  <div className="space-y-2.5">
                    {safeMilestones.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-3 rounded-xl bg-[#FAF8F3] px-3.5 py-2.5 text-xs border border-[#203B35]/08"
                      >
                        <span className="text-[#282B2A] leading-snug">
                          {formatSafeActivityMessage(log)}
                        </span>
                        <span className="font-mono text-[10px] text-[#5D635F] shrink-0 mt-0.5">
                          {formatDateLabel(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* RIGHT COLUMN: Your Participation, Creative Team, & Conversations */}
            <div className="lg:col-span-5 space-y-5">
              {/* Your Participation */}
              <section className="rounded-2xl border border-[#203B35]/20 bg-white p-5 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-[#2E7D5B]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                      Your Participation
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      isConcluded
                        ? "bg-[#EFECE2] text-[#203B35]"
                        : "bg-[#2E7D5B]/15 text-[#203B35]"
                    }`}
                  >
                    {isConcluded ? "Participation Concluded" : "Active Collaborator"}
                  </span>
                </div>

                <div className="rounded-xl bg-[#FAF8F3] p-4 border border-[#203B35]/10 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[10.5px] font-mono uppercase tracking-wider text-[#5D635F]">
                        Assigned Role
                      </p>
                      <p className="text-sm font-bold text-[#203B35] mt-0.5">
                        {activeIdea.myParticipation?.roleTitle || "Accepted Collaborator"}
                      </p>
                    </div>

                    {activeIdea.myParticipation?.compensationType && (
                      <span className="font-mono text-[11px] font-semibold text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full shrink-0">
                        {activeIdea.myParticipation.compensationType === "Fixed" &&
                        activeIdea.myParticipation.compensationAmount
                          ? `${activeIdea.myParticipation.compensationCurrency || "NPR"} ${Number(
                              activeIdea.myParticipation.compensationAmount
                            ).toLocaleString()}`
                          : activeIdea.myParticipation.compensationType === "Unpaid"
                          ? "Unpaid"
                          : "Open to negotiation"}
                      </span>
                    )}
                  </div>

                  {myRoleScope && (
                    <p className="text-xs text-[#5D635F] leading-relaxed border-t border-[#203B35]/08 pt-2.5">
                      {myRoleScope}
                    </p>
                  )}

                  {myRoleSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {myRoleSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-white border border-[#203B35]/10 px-2 py-0.5 text-[10px] text-[#203B35]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}

                  {joinedDate && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[#5D635F] pt-1 border-t border-[#203B35]/08">
                      <Calendar className="h-3 w-3 opacity-70" />
                      <span>Joined {joinedDate}</span>
                    </div>
                  )}
                </div>

                <p className="flex items-start gap-1.5 text-[11px] text-[#5D635F] leading-relaxed">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#203B35]/60" />
                  <span>
                    Role configuration and recruitment remain managed by the Concept Lead.
                  </span>
                </p>
              </section>

              {/* Collaboration Team */}
              <section className="rounded-2xl border border-[#203B35]/12 bg-white p-5 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35] flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#203B35]" />
                    <span>Creative Team ({teammates.length + 1})</span>
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {/* Concept Lead / Owner */}
                  <Link
                    href={`/creators/${activeIdea.owner.username}`}
                    className="group flex items-center justify-between gap-2.5 rounded-xl border border-[#203B35]/12 bg-[#FAF8F3] p-3 hover:border-[#203B35]/30 hover:bg-[#EFECE2]/50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeIdea.owner.avatarUrl ? (
                        <img
                          src={activeIdea.owner.avatarUrl}
                          alt={activeIdea.owner.displayName}
                          className="h-9 w-9 rounded-full object-cover shrink-0 border border-[#203B35]/15"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#203B35] text-xs font-bold text-[#FAF8F3]">
                          {(
                            activeIdea.owner.displayName?.[0] ||
                            activeIdea.owner.username?.[0] ||
                            "O"
                          ).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#203B35] truncate group-hover:underline">
                          {activeIdea.owner.displayName || activeIdea.owner.username}
                        </p>
                        <p className="text-[10.5px] text-[#5D635F] font-mono truncate">
                          Idea Owner · @{activeIdea.owner.username}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#5D635F] group-hover:text-[#203B35] shrink-0" />
                  </Link>

                  {/* Accepted Collaborators */}
                  {teammates.map((p) => (
                    <Link
                      key={p.id}
                      href={`/creators/${p.user.username}`}
                      className="group flex items-center justify-between gap-2.5 rounded-xl border border-[#203B35]/10 bg-[#FAF8F3]/70 p-3 hover:border-[#203B35]/25 hover:bg-[#EFECE2]/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.user.avatarUrl ? (
                          <img
                            src={p.user.avatarUrl}
                            alt={p.user.displayName}
                            className="h-9 w-9 rounded-full object-cover shrink-0 border border-[#203B35]/15"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E5A93C] text-xs font-bold text-[#203B35]">
                            {(
                              p.user.displayName?.[0] ||
                              p.user.username?.[0] ||
                              "C"
                            ).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#203B35] truncate group-hover:underline">
                            {p.user.displayName || p.user.username}
                          </p>
                          <p className="text-[10.5px] text-[#5D635F] font-mono truncate">
                            {p.roleTitle} · @{p.user.username}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#5D635F] group-hover:text-[#203B35] shrink-0" />
                    </Link>
                  ))}
                </div>
              </section>

              {/* Collaboration Messages Card */}
              {onOpenChat && (
                <section className="rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/50 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#203B35]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                      Collaboration Messages
                    </h3>
                  </div>
                  <p className="text-xs text-[#5D635F] leading-relaxed">
                    {isConcluded
                      ? "Review your shared Idea group conversation and private history with the Concept Lead in read-only mode."
                      : "Coordinate with the Concept Lead and accepted teammates through CreativeSpace's shared floating messenger."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChat(activeIdea.id);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#203B35] px-4 py-2.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                    <span>
                      {isConcluded ? "View Archived Messages" : "Open Group Chat"}
                    </span>
                  </button>
                </section>
              )}
            </div>
          </div>

          {/* Leave Confirmation Panel (only when Idea is not Completed/Archived) */}
          {confirmLeaveOpen && !isConcluded && (
            <div
              ref={leavePanelRef}
              className="rounded-2xl border border-rose-300 bg-rose-50/80 p-5 space-y-3.5 animate-in fade-in duration-150"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-rose-900">
                    Confirm Leaving Collaboration
                  </h4>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    You will no longer be an active collaborator on{" "}
                    <strong>{activeIdea.title}</strong>, and your access to active team conversations will end. Your original application and participation history will be preserved, and @{activeIdea.owner.username} will be notified.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-rose-900 mb-1.5">
                  Optional note to Concept Lead:
                </label>
                <textarea
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="e.g. Schedule conflicts, shifted availability..."
                  className="w-full rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-xs text-[#203B35] focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmLeaveOpen(false)}
                  disabled={submittingLeave}
                  className="rounded-full border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-[#5D635F] hover:text-[#203B35] transition-colors"
                >
                  Keep Participating
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLeave}
                  disabled={submittingLeave}
                  className="rounded-full bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 transition-colors disabled:opacity-50"
                >
                  {submittingLeave ? "Leaving..." : "Yes, Leave Collaboration"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#203B35]/10 px-5 sm:px-8 py-4 bg-white/95 shrink-0">
          <div>
            {!isConcluded ? (
              !confirmLeaveOpen && (
                <button
                  type="button"
                  onClick={() => setConfirmLeaveOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Leave Collaboration</span>
                </button>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#5D635F]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2E7D5B]" />
                <span>Collaboration history preserved</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {onOpenChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChat(activeIdea.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                <span>{isConcluded ? "View Messages" : "Group Chat"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              disabled={submittingLeave}
              className="rounded-full border border-[#203B35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
