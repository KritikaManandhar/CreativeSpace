"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  Users,
  Briefcase,
  UserPlus,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Plus,
  MessageSquare,
  Clock,
  Layers,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Loader2,
  Inbox,
  Calendar,
  Trash2,
} from "lucide-react";
import { InviteCreatorModal } from "./InviteCreatorModal";
import { consolidateIdeaRoles } from "@/lib/idea-roles";

export interface ManageIdeaData {
  id: string;
  title: string;
  description: string;
  category: string;
  coverImage?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string | Date;
  updatedAt: string | Date;
  roles: Array<{
    id: string;
    title: string;
    description?: string | null;
    skills: string[];
    quantityNeeded: number;
    acceptedCount: number;
    compensationType: string;
    compensationAmount: number | null;
    compensationCurrency: string;
    compensationRateType: string;
    status?: "Open" | "Filled" | "Closed";
    roleIds?: string[];
    unfilledRoleIds?: string[];
  }>;
  participants: Array<{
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
  }>;
  pendingApplicationsCount: number;
  activityLogs?: Array<{
    id: string;
    actionType: string;
    details: any;
    createdAt: string | Date;
    actor: {
      id: string;
      username: string;
      displayName: string;
    };
  }>;
}

interface ManageIdeaModalProps {
  idea: ManageIdeaData | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateIdea: (updatedIdea: ManageIdeaData) => void;
  onReviewApplication?: (app: any) => void;
  onOpenChat?: (userId: string, username: string) => void;
}

const STATUS_META: Record<
  ManageIdeaData["status"],
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    summary: string;
  }
> = {
  Draft: {
    label: "Draft",
    badgeClass: "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15",
    dotClass: "bg-[#5D635F]",
    summary: "Private draft — only visible to you until published.",
  },
  Recruiting: {
    label: "Recruiting",
    badgeClass: "bg-[#4E9F76]/15 text-[#1F5C41] border-[#4E9F76]/30",
    dotClass: "bg-[#2E7D5B]",
    summary: "Publicly listed and open to collaborator applications.",
  },
  InProgress: {
    label: "In Progress",
    badgeClass: "bg-[#E5A93C]/20 text-[#7A5210] border-[#E5A93C]/40",
    dotClass: "bg-[#C68B22]",
    summary: "Active collaboration underway; open roles remain visible.",
  },
  Completed: {
    label: "Completed",
    badgeClass: "bg-[#203B35] text-[#FAF8F3] border-[#203B35]",
    dotClass: "bg-[#E5A93C]",
    summary: "Collaboration finished and credited on creator profiles.",
  },
  Archived: {
    label: "Archived",
    badgeClass: "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15",
    dotClass: "bg-[#92958F]",
    summary: "Hidden from active recruitment while preserving history.",
  },
};

const ACTIVITY_LABELS: Record<string, string> = {
  IdeaCreated: "Created this idea draft",
  IdeaPublished: "Published idea to recruit collaborators",
  IdeaUpdated: "Updated idea details",
  StatusChanged: "Updated lifecycle status",
  RoleAdded: "Added a collaborator role",
  RoleUpdated: "Updated a collaborator role",
  ApplicationAccepted: "Accepted a collaborator application",
  ApplicationRejected: "Reviewed an application",
  CollaboratorJoined: "Joined the creative team",
  InvitationSent: "Sent a collaborator invitation",
};

function formatActivityAction(actionType: string): string {
  if (ACTIVITY_LABELS[actionType]) return ACTIVITY_LABELS[actionType];
  return actionType.replace(/([a-z])([A-Z])/g, "$1 $2");
}

function formatDateLabel(dateValue: string | Date): string {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ManageIdeaModal({
  idea,
  isOpen,
  onClose,
  onUpdateIdea,
  onReviewApplication,
  onOpenChat,
}: ManageIdeaModalProps) {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "overview" | "roles" | "requests" | "team" | "updates"
  >("overview");

  // Invite creator modal
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  // Status & role mutations
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coverImageError, setCoverImageError] = useState(false);

  // New role inline form
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [newRoleTitle, setNewRoleTitle] = useState("");
  const [newRoleQuantity, setNewRoleQuantity] = useState(1);
  const [newRoleCompType, setNewRoleCompType] = useState<
    "Fixed" | "Negotiable" | "Unpaid"
  >("Negotiable");
  const [newRoleAmount, setNewRoleAmount] = useState<number | "">("");

  // Idea-specific applications
  const [ideaApplications, setIdeaApplications] = useState<any[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchIdeaApplications = async () => {
    if (!idea) return;
    setLoadingApps(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/applications`);
      const json = await res.json();
      if (res.ok && json.data) {
        setIdeaApplications(json.data);
      }
    } catch (err) {
      console.error("Failed to load idea applications:", err);
    } finally {
      setLoadingApps(false);
    }
  };

  useEffect(() => {
    if (isOpen && idea) {
      setActiveTab("overview");
      setIsAddingRole(false);
      setError(null);
      setCoverImageError(false);
      fetchIdeaApplications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, idea?.id]);

  // Close on Escape when sub-modal is not open
  useEffect(() => {
    if (!isOpen || isInviteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !updatingStatus && !savingRole && !deletingRoleId) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isInviteOpen, updatingStatus, savingRole, deletingRoleId, onClose]);

  if (!isOpen || !mounted || !idea) return null;

  const consolidatedRoles = consolidateIdeaRoles(idea.roles);

  const handleStatusChange = async (
    nextStatus: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived"
  ) => {
    setUpdatingStatus(true);
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to update idea status");
      }

      onUpdateIdea({
        ...idea,
        status: nextStatus,
      });
    } catch (err: any) {
      setError(err.message || "Failed to change status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCreateRole = async () => {
    if (savingRole) return;
    const trimmedTitle = newRoleTitle.trim();
    if (!trimmedTitle) {
      setError("Please provide a title for the new role.");
      return;
    }
    if (
      consolidatedRoles.some(
        (r) => r.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
      )
    ) {
      setError("A role with this title already exists on this Idea.");
      return;
    }
    if (
      newRoleCompType === "Fixed" &&
      (!newRoleAmount || Number(newRoleAmount) <= 0)
    ) {
      setError("Please enter a valid fixed amount in NPR.");
      return;
    }

    setSavingRole(true);
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${idea.id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          quantityNeeded: newRoleQuantity,
          compensationType: newRoleCompType,
          compensationAmount:
            newRoleCompType === "Fixed" && newRoleAmount
              ? Number(newRoleAmount)
              : null,
          compensationCurrency: "NPR",
          compensationRateType: "PerPerson",
          skills: [],
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to add role");
      }

      const createdRole = json.data;
      onUpdateIdea({
        ...idea,
        roles: [
          ...consolidatedRoles,
          {
            ...createdRole,
            acceptedCount: 0,
            skills: createdRole.skills || [],
            roleIds: [createdRole.id],
            unfilledRoleIds: [createdRole.id],
          },
        ],
      });

      setIsAddingRole(false);
      setNewRoleTitle("");
      setNewRoleQuantity(1);
      setNewRoleAmount("");
      setNewRoleCompType("Negotiable");
    } catch (err: any) {
      setError(err.message || "Failed to add role");
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (role: (typeof consolidatedRoles)[number]) => {
    if (deletingRoleId || savingRole || (role.acceptedCount || 0) > 0) return;

    const idsToDelete =
      role.unfilledRoleIds && role.unfilledRoleIds.length > 0
        ? role.unfilledRoleIds
        : role.roleIds && role.roleIds.length > 0
        ? role.roleIds
        : [role.id];

    setDeletingRoleId(role.id);
    setError(null);

    try {
      for (const targetRoleId of idsToDelete) {
        const res = await fetch(`/api/ideas/${idea.id}/roles/${targetRoleId}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error?.message || "Failed to remove role");
        }
      }

      const deletedSet = new Set(idsToDelete);
      onUpdateIdea({
        ...idea,
        roles: idea.roles.filter((r) => !deletedSet.has(r.id)),
      });
    } catch (err: any) {
      setError(err.message || "Failed to remove role");
    } finally {
      setDeletingRoleId(null);
    }
  };

  const statusMeta = STATUS_META[idea.status] || STATUS_META.Draft;
  const totalRolesNeeded = consolidatedRoles.reduce(
    (a, b) => a + b.quantityNeeded,
    0
  );
  const totalAcceptedCount = consolidatedRoles.reduce(
    (a, b) => a + (b.acceptedCount || 0),
    0
  );
  const openRolesCount = Math.max(0, totalRolesNeeded - totalAcceptedCount);

  const createdTimestamp = new Date(idea.createdAt).getTime();
  const updatedTimestamp = new Date(idea.updatedAt).getTime();
  const hasMeaningfulUpdate =
    !Number.isNaN(createdTimestamp) &&
    !Number.isNaN(updatedTimestamp) &&
    updatedTimestamp - createdTimestamp > 60 * 1000;

  const lifecycleStages: Array<"Draft" | "Recruiting" | "InProgress" | "Completed"> = [
    "Draft",
    "Recruiting",
    "InProgress",
    "Completed",
  ];
  const activeStageIndex = lifecycleStages.indexOf(
    idea.status === "Archived" ? "Draft" : idea.status
  );

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-idea-title"
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-[#203B35]/45 backdrop-blur-sm sm:p-6 overflow-y-auto"
      onClick={() => {
        if (!updatingStatus && !savingRole && !deletingRoleId && !isInviteOpen) {
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-4xl rounded-t-[24px] sm:rounded-[26px] border border-[#203B35]/15 bg-[#FAF8F3] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#203B35]/10 px-5 sm:px-6 py-4 bg-[#FAF8F3] shrink-0 gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {idea.coverImage && !coverImageError ? (
              <div className="h-12 w-12 rounded-2xl overflow-hidden border border-[#203B35]/15 bg-[#EFECE2] shrink-0">
                <img
                  src={idea.coverImage}
                  alt={idea.title}
                  className="h-full w-full object-cover"
                  onError={() => setCoverImageError(true)}
                />
              </div>
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#203B35] text-[#FAF8F3] shrink-0 shadow-sm">
                <Sparkles className="h-5 w-5 text-[#E5A93C]" />
              </span>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  Manage Idea
                </span>
                <span className="text-[#203B35]/25">·</span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2.5 py-0.5 rounded-full">
                  {idea.category}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
              <h2
                id="manage-idea-title"
                className="font-serif text-lg sm:text-xl font-semibold text-[#203B35] truncate max-w-xl mt-0.5"
              >
                {idea.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <Link
              href={`/ideas/${idea.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors shadow-sm"
            >
              <span>View Public</span>
              <ExternalLink className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[#5D635F] hover:bg-[#203B35]/[0.08] hover:text-[#203B35] transition-colors"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Sub-Navigation */}
        <div className="flex items-center gap-1 border-b border-[#203B35]/10 px-4 sm:px-6 bg-[#F6F3EB]/70 overflow-x-auto shrink-0">
          {(
            [
              {
                id: "overview",
                label: "Overview",
                icon: Layers,
                count: null,
                pendingCount: 0,
              },
              {
                id: "roles",
                label: "Roles",
                icon: Briefcase,
                count: consolidatedRoles.length,
                pendingCount: 0,
              },
              {
                id: "requests",
                label: "Applications",
                icon: Inbox,
                count: ideaApplications.length,
                pendingCount: idea.pendingApplicationsCount,
              },
              {
                id: "team",
                label: "Team",
                icon: Users,
                count: idea.participants.length,
                pendingCount: 0,
              },
              {
                id: "updates",
                label: "Activity",
                icon: Clock,
                count: idea.activityLogs?.length || null,
                pendingCount: 0,
              },
            ] as Array<{
              id: "overview" | "roles" | "requests" | "team" | "updates";
              label: string;
              icon: React.ComponentType<{ className?: string }>;
              count: number | null;
              pendingCount: number;
            }>
          ).map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? "border-[#203B35] text-[#203B35] bg-[#FAF8F3]/80"
                    : "border-transparent text-[#5D635F] hover:text-[#203B35]"
                }`}
              >
                <TabIcon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                      isActive
                        ? "bg-[#203B35] text-[#FAF8F3]"
                        : "bg-[#203B35]/10 text-[#5D635F]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.pendingCount > 0 && (
                  <span className="rounded-full bg-[#E5A93C] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#203B35]">
                    {tab.pendingCount} new
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Modal Main Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= TAB: OVERVIEW ================= */}
          {activeTab === "overview" && (
            <div className="space-y-5">
              {/* Quick Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-[#203B35]/[0.12] bg-white p-4 space-y-1 shadow-sm">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                    Lifecycle Status
                  </span>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {statusMeta.label}
                  </p>
                  <p className="text-[11px] text-[#5D635F] truncate">
                    {idea.status === "Draft" ? "Private draft" : "Workspace active"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("roles")}
                  className="text-left rounded-2xl border border-[#203B35]/[0.12] bg-white p-4 space-y-1 shadow-sm hover:border-[#203B35]/30 transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                      Open Spots
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#92958F] group-hover:text-[#203B35] transition-colors" />
                  </div>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {openRolesCount}{" "}
                    <span className="text-xs text-[#5D635F] font-sans font-normal">
                      / {totalRolesNeeded} needed
                    </span>
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    {consolidatedRoles.length}{" "}
                    {consolidatedRoles.length === 1 ? "role" : "roles"} defined
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("team")}
                  className="text-left rounded-2xl border border-[#203B35]/[0.12] bg-white p-4 space-y-1 shadow-sm hover:border-[#203B35]/30 transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                      Active Team
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#92958F] group-hover:text-[#203B35] transition-colors" />
                  </div>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {idea.participants.length}{" "}
                    <span className="text-xs text-[#5D635F] font-sans font-normal">
                      {idea.participants.length === 1 ? "member" : "members"}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    Accepted collaborators
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("requests")}
                  className={`text-left rounded-2xl border p-4 space-y-1 shadow-sm transition-colors group ${
                    idea.pendingApplicationsCount > 0
                      ? "border-[#E5A93C]/50 bg-[#E5A93C]/10 hover:border-[#E5A93C]"
                      : "border-[#203B35]/[0.12] bg-white hover:border-[#203B35]/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                      Pending Review
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#92958F] group-hover:text-[#203B35] transition-colors" />
                  </div>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {idea.pendingApplicationsCount}
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    {idea.pendingApplicationsCount > 0
                      ? "Needs your response"
                      : "All caught up"}
                  </p>
                </button>
              </div>

              {/* Status Transition Controls */}
              <div className="rounded-2xl border border-[#203B35]/15 bg-white p-5 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                      Lifecycle Stage & Controls
                    </h3>
                    <p className="text-xs text-[#5D635F] mt-1">
                      {statusMeta.summary}
                    </p>
                  </div>
                  {updatingStatus && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#203B35] bg-[#EFECE2] px-3 py-1 rounded-full">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Updating...</span>
                    </span>
                  )}
                </div>

                {/* Stage progress indicator */}
                {idea.status !== "Archived" && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {lifecycleStages.map((stage, index) => {
                      const reached = index <= activeStageIndex;
                      const current = stage === idea.status;
                      return (
                        <div key={stage} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              current
                                ? "bg-[#E5A93C]"
                                : reached
                                ? "bg-[#203B35]"
                                : "bg-[#EFECE2]"
                            }`}
                          />
                          <p
                            className={`font-mono text-[10px] uppercase tracking-wider truncate ${
                              current
                                ? "font-bold text-[#203B35]"
                                : reached
                                ? "font-medium text-[#203B35]/75"
                                : "text-[#92958F]"
                            }`}
                          >
                            {STATUS_META[stage].label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-[#203B35]/10">
                  {idea.status === "Draft" && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange("Recruiting")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#E5A93C]" />
                      <span>Publish Idea (Start Recruiting)</span>
                    </button>
                  )}

                  {idea.status === "Recruiting" && (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("InProgress")}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                      >
                        <Briefcase className="h-3.5 w-3.5 text-[#E5A93C]" />
                        <span>Move to In Progress</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("Archived")}
                        className="rounded-full border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#5D635F] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                      >
                        Archive Idea
                      </button>
                    </>
                  )}

                  {idea.status === "InProgress" && (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("Completed")}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#4E9F76]" />
                        <span>Mark Completed</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("Recruiting")}
                        className="rounded-full border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                      >
                        Return to Recruiting
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("Archived")}
                        className="rounded-full border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#5D635F] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                      >
                        Archive
                      </button>
                    </>
                  )}

                  {idea.status === "Completed" && (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("InProgress")}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen Collaboration (In Progress)</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange("Archived")}
                        className="rounded-full border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#5D635F] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                      >
                        Archive
                      </button>
                    </>
                  )}

                  {idea.status === "Archived" && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange("InProgress")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reactivate Idea (In Progress)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Concept Details Summary */}
              <div className="rounded-2xl border border-[#203B35]/15 bg-white overflow-hidden shadow-sm">
                {idea.coverImage && !coverImageError && (
                  <div className="relative h-40 sm:h-48 w-full bg-[#EFECE2] border-b border-[#203B35]/10">
                    <img
                      src={idea.coverImage}
                      alt={idea.title}
                      className="h-full w-full object-cover"
                      onError={() => setCoverImageError(true)}
                    />
                  </div>
                )}
                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                      About the Creative Concept
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#5D635F]">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Posted {formatDateLabel(idea.createdAt)}</span>
                      {hasMeaningfulUpdate && (
                        <>
                          <span>·</span>
                          <span>Updated {formatDateLabel(idea.updatedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-[13px] text-[#282B2A] whitespace-pre-wrap leading-relaxed">
                    {idea.description}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: ROLES ================= */}
          {activeTab === "roles" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                    Defined Roles & Recruitment Controls
                  </h3>
                  <p className="text-xs text-[#5D635F] mt-0.5">
                    Manage collaborator roles, recruitment availability, and invite creator talent.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInviteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors shadow-sm"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Invite Creator</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingRole(!isAddingRole);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAddingRole ? "Close Form" : "Add Role"}</span>
                  </button>
                </div>
              </div>

              {/* Add Role Inline Drawer */}
              {isAddingRole && (
                <div className="rounded-2xl border border-[#203B35]/20 bg-[#F6F3EB] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#203B35]">
                      Add New Collaborator Role
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        Role Title
                      </label>
                      <input
                        type="text"
                        value={newRoleTitle}
                        onChange={(e) => setNewRoleTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateRole();
                          }
                        }}
                        placeholder="e.g. Visual Director"
                        className="w-full rounded-xl border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/10"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        Spots Needed
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newRoleQuantity}
                        onChange={(e) =>
                          setNewRoleQuantity(
                            Math.max(1, parseInt(e.target.value, 10) || 1)
                          )
                        }
                        className="w-full rounded-xl border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/10"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[#203B35] font-semibold">
                      Compensation:
                    </span>
                    {(["Negotiable", "Fixed", "Unpaid"] as const).map((comp) => (
                      <label
                        key={comp}
                        className="flex items-center gap-1.5 text-xs text-[#203B35] cursor-pointer"
                      >
                        <input
                          type="radio"
                          checked={newRoleCompType === comp}
                          onChange={() => setNewRoleCompType(comp)}
                          className="accent-[#203B35]"
                        />
                        <span>{comp}</span>
                      </label>
                    ))}

                    {newRoleCompType === "Fixed" && (
                      <div className="flex items-center gap-1.5 ml-1">
                        <span className="text-xs font-mono text-[#5D635F]">NPR</span>
                        <input
                          type="number"
                          min={1}
                          value={newRoleAmount}
                          onChange={(e) =>
                            setNewRoleAmount(
                              e.target.value === "" ? "" : Number(e.target.value)
                            )
                          }
                          placeholder="Amount"
                          className="w-28 rounded-xl border border-[#203B35]/20 bg-white px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#203B35]/10">
                    <button
                      type="button"
                      disabled={savingRole}
                      onClick={() => setIsAddingRole(false)}
                      className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#5D635F] hover:text-[#203B35] transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingRole}
                      onClick={handleCreateRole}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                    >
                      {savingRole && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>{savingRole ? "Saving..." : "Save Role"}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Roles List */}
              {consolidatedRoles.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Briefcase className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-semibold text-[#203B35]">
                    No collaborator roles defined yet
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    Add a role so creators know how they can contribute to this Idea.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {consolidatedRoles.map((r) => {
                    const accepted = r.acceptedCount || 0;
                    const isFilled = accepted >= r.quantityNeeded;
                    const isUnfilled = accepted === 0;
                    const isDeleting = deletingRoleId === r.id;
                    const progressPercent = Math.min(
                      100,
                      Math.round((accepted / Math.max(1, r.quantityNeeded)) * 100)
                    );
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[#203B35]/[0.14] bg-white p-5 space-y-3 shadow-sm"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-semibold text-[#203B35]">
                                {r.title}
                              </h4>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                                  isFilled
                                    ? "bg-[#203B35] text-[#FAF8F3]"
                                    : "bg-[#4E9F76]/15 text-[#1F5C41]"
                                }`}
                              >
                                {isFilled ? "Filled" : "Open"}
                              </span>
                            </div>
                            {r.description && (
                              <p className="text-xs text-[#5D635F] leading-relaxed">
                                {r.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-semibold text-[#203B35] bg-[#EFECE2] px-3 py-1 rounded-full">
                              {r.compensationType === "Fixed" && r.compensationAmount
                                ? `NPR ${Number(r.compensationAmount).toLocaleString()}`
                                : r.compensationType === "Unpaid"
                                ? "Unpaid"
                                : "Negotiable"}
                            </span>
                            {!isFilled && (
                              <button
                                type="button"
                                onClick={() => setIsInviteOpen(true)}
                                disabled={isDeleting}
                                className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                              >
                                <UserPlus className="h-3 w-3" />
                                <span>Invite</span>
                              </button>
                            )}
                            {isUnfilled && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRole(r)}
                                disabled={deletingRoleId !== null}
                                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/80 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition-colors disabled:opacity-50"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                                <span>{isDeleting ? "Removing..." : "Remove"}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#5D635F]">
                            <span>
                              {accepted} of {r.quantityNeeded}{" "}
                              {r.quantityNeeded === 1 ? "spot" : "spots"} filled
                            </span>
                            <span>{progressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#EFECE2] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isFilled ? "bg-[#203B35]" : "bg-[#4E9F76]"
                              }`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        </div>

                        {r.skills && r.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {r.skills.map((s) => (
                              <span
                                key={s}
                                className="rounded-full bg-[#FAF8F3] border border-[#203B35]/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[#203B35]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: REQUESTS ================= */}
          {activeTab === "requests" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                    Received Applications for this Idea
                  </h3>
                  <p className="text-xs text-[#5D635F] mt-0.5">
                    Review applicant proposals and negotiate compensation terms.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchIdeaApplications}
                  disabled={loadingApps}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#5D635F] hover:text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                  title="Refresh applications"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingApps ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {loadingApps ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#5D635F]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#203B35]" />
                  <span>Loading applications...</span>
                </div>
              ) : ideaApplications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Sparkles className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-semibold text-[#203B35]">
                    No applications received yet
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    When creators apply to open roles in this Idea, they will appear here for your review.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {ideaApplications.map((app) => (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-[#203B35]/[0.14] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-sm"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {app.applicant?.avatarUrl ? (
                          <img
                            src={app.applicant.avatarUrl}
                            alt={app.applicant.displayName}
                            className="h-10 w-10 rounded-full object-cover border border-[#203B35]/10 shrink-0"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#203B35] text-xs font-bold text-[#FAF8F3] shrink-0">
                            {app.applicant?.displayName?.[0] || "A"}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[13px] text-[#203B35]">
                              {app.applicant?.displayName || app.applicant?.username}
                            </span>
                            {app.role?.title && (
                              <span className="rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#203B35]">
                                {app.role.title}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5D635F] line-clamp-2">
                            {app.message || "Cover statement submitted"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2.5 shrink-0">
                        <span
                          className={`font-mono text-[10.5px] px-2.5 py-0.5 rounded-full font-semibold ${
                            app.status === "Accepted"
                              ? "bg-[#4E9F76]/20 text-[#1F5C41]"
                              : app.status === "Pending" || app.status === "CounterOffered"
                              ? "bg-[#E5A93C]/20 text-[#7A5210]"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {app.status === "CounterOffered" ? "Counter-Offered" : app.status}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            if (onReviewApplication) {
                              onReviewApplication({
                                ...app,
                                ideaId: idea.id,
                                idea: {
                                  id: idea.id,
                                  title: idea.title,
                                  category: idea.category,
                                  status: idea.status,
                                },
                              });
                            }
                          }}
                          className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: TEAM ================= */}
          {activeTab === "team" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                    Accepted Collaborators ({idea.participants.length})
                  </h3>
                  <p className="text-xs text-[#5D635F] mt-0.5">
                    Creators actively collaborating on this Idea.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors shadow-sm"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite Creator</span>
                </button>
              </div>

              {idea.participants.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Users className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-semibold text-[#203B35]">
                    No collaborators yet
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    Accept applications or invite creators to build your collaborative team.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {idea.participants.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-[#203B35]/[0.14] bg-white p-4 flex items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {p.user.avatarUrl ? (
                          <img
                            src={p.user.avatarUrl}
                            alt={p.user.displayName}
                            className="h-10 w-10 rounded-full object-cover border border-[#203B35]/10 shrink-0"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5A93C] text-xs font-bold text-[#203B35] shrink-0">
                            {p.user.displayName?.[0] || "C"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#203B35] truncate">
                            {p.user.displayName || p.user.username}
                          </p>
                          <p className="text-[11px] text-[#5D635F] font-mono truncate">
                            {p.roleTitle}
                          </p>
                        </div>
                      </div>

                      {onOpenChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenChat(p.user.id, p.user.username);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-[11px] font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors shrink-0"
                          title="Message collaborator"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Message</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: UPDATES ================= */}
          {activeTab === "updates" && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                  Activity & Lifecycle History
                </h3>
                <p className="text-xs text-[#5D635F] mt-0.5">
                  Recent milestones and updates recorded on this Idea.
                </p>
              </div>

              {idea.activityLogs && idea.activityLogs.length > 0 ? (
                <div className="space-y-2.5">
                  {idea.activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-2xl border border-[#203B35]/10 bg-white p-4 flex items-start gap-3 text-xs shadow-sm"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EFECE2] text-[11px] font-bold text-[#203B35] shrink-0">
                        {log.actor?.displayName?.[0] || log.actor?.username?.[0] || "C"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[#203B35] font-medium leading-snug">
                          <span className="font-semibold">
                            {log.actor?.displayName || log.actor?.username}
                          </span>{" "}
                          — {formatActivityAction(log.actionType)}
                        </p>
                        <span className="font-mono text-[10.5px] text-[#5D635F] mt-1 block">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Clock className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-semibold text-[#203B35]">
                    No activity records yet
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    Publishing, status changes, and collaborator updates will appear here.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#203B35]/10 px-5 sm:px-6 py-4 bg-[#FAF8F3] shrink-0">
          <span className="text-[11.5px] text-[#5D635F] hidden sm:inline">
            Status and role updates save immediately.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>

      {/* Invite Creator Sub-Modal */}
      <InviteCreatorModal
        ideaId={idea.id}
        roles={consolidatedRoles.map((r) => ({
          id: r.id,
          title: r.title,
          compensationType: r.compensationType,
        }))}
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onSuccess={() => {
          setIsInviteOpen(false);
          fetchIdeaApplications();
        }}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
}
