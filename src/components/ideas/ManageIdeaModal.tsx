"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  Users,
  DollarSign,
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
  Archive,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { InviteCreatorModal } from "./InviteCreatorModal";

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

  // Status transition loader
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (isOpen && idea) {
      setActiveTab("overview");
      setIsAddingRole(false);
      setError(null);
      fetchIdeaApplications();
    }
  }, [isOpen, idea?.id]);

  if (!isOpen || !mounted || !idea) return null;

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
    if (!newRoleTitle.trim()) {
      setError("Please provide a title for the new role");
      return;
    }
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${idea.id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newRoleTitle.trim(),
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
          ...idea.roles,
          {
            ...createdRole,
            acceptedCount: 0,
            skills: createdRole.skills || [],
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
    }
  };

  const totalRolesNeeded = idea.roles.reduce((a, b) => a + b.quantityNeeded, 0);
  const totalAcceptedCount = idea.roles.reduce(
    (a, b) => a + (b.acceptedCount || 0),
    0
  );
  const openRolesCount = Math.max(0, totalRolesNeeded - totalAcceptedCount);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-idea-title"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto"
    >
      <div
        className="relative w-full max-w-4xl rounded-3xl border border-[#203B35]/20 bg-[#FAF8F3] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0 gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#203B35] text-[#FAF8F3]">
              <Sparkles className="h-5 w-5 text-[#E5A93C]" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2.5 py-0.5 rounded-full">
                  {idea.category}
                </span>
                <span
                  className={`font-mono text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${
                    idea.status === "Recruiting"
                      ? "bg-[#4E9F76]/20 text-[#203B35]"
                      : idea.status === "InProgress"
                      ? "bg-[#E5A93C]/20 text-[#203B35]"
                      : idea.status === "Completed"
                      ? "bg-[#203B35] text-[#FAF8F3]"
                      : "bg-[#EFECE2] text-[#5D635F]"
                  }`}
                >
                  {idea.status}
                </span>
              </div>
              <h2
                id="manage-idea-title"
                className="font-serif text-xl font-medium text-[#203B35] truncate max-w-xl mt-0.5"
              >
                {idea.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Link
              href={`/ideas/${idea.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
            >
              <span>View Public</span>
              <ExternalLink className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#203B35]/08 hover:text-[#203B35] transition-colors"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Sub-Navigation */}
        <div className="flex items-center gap-1 border-b border-[#203B35]/10 px-6 bg-[#FAF8F3] overflow-x-auto shrink-0">
          {(
            [
              { id: "overview", label: "Overview", badge: null },
              { id: "roles", label: `Roles (${idea.roles.length})`, badge: null },
              {
                id: "requests",
                label: `Applications (${ideaApplications.length})`,
                badge: idea.pendingApplicationsCount > 0 ? idea.pendingApplicationsCount : null,
              },
              {
                id: "team",
                label: `Team (${idea.participants.length})`,
                badge: null,
              },
              { id: "updates", label: "Updates & Activity", badge: null },
            ] as Array<{
              id: "overview" | "roles" | "requests" | "team" | "updates";
              label: string;
              badge: number | null;
            }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-[#203B35] text-[#203B35]"
                  : "border-transparent text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              )}
            </button>
          ))}
        </div>

        {/* Modal Main Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= TAB: OVERVIEW ================= */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Quick Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-[#203B35]/10 bg-white p-4 space-y-1">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                    Lifecycle Status
                  </span>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {idea.status}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#203B35]/10 bg-white p-4 space-y-1">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                    Open Roles
                  </span>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {openRolesCount} <span className="text-xs text-[#5D635F] font-sans font-normal">/ {totalRolesNeeded} needed</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-[#203B35]/10 bg-white p-4 space-y-1">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                    Active Team
                  </span>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {idea.participants.length}{" "}
                    <span className="text-xs text-[#5D635F] font-sans font-normal">
                      collaborators
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl border border-[#203B35]/10 bg-white p-4 space-y-1">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                    Pending Requests
                  </span>
                  <p className="font-serif text-lg font-bold text-[#203B35]">
                    {idea.pendingApplicationsCount}
                  </p>
                </div>
              </div>

              {/* Status Transition Controls */}
              <div className="rounded-2xl border border-[#203B35]/15 bg-white p-5 space-y-3.5">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                    Lifecycle Status Actions
                  </h3>
                  <p className="text-xs text-[#5D635F] mt-0.5">
                    Transition your idea along its creative lifecycle. Drafts are private; Recruiting allows public applications; In Progress indicates active collaboration.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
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
              <div className="rounded-2xl border border-[#203B35]/15 bg-white p-5 space-y-3">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  About the Creative Concept
                </span>
                <p className="text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed">
                  {idea.description}
                </p>
              </div>
            </div>
          )}

          {/* ================= TAB: ROLES ================= */}
          {activeTab === "roles" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                    Defined Roles & Recruitment Controls
                  </h3>
                  <p className="text-xs text-[#5D635F]">
                    Manage collaborator roles, recruitment availability, and invite creator talent.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInviteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Invite Creator</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAddingRole(!isAddingRole)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Role</span>
                  </button>
                </div>
              </div>

              {/* Add Role Inline Drawer */}
              {isAddingRole && (
                <div className="rounded-2xl border border-[#203B35]/20 bg-white p-4.5 space-y-3.5 animate-in fade-in duration-150">
                  <h4 className="text-xs font-bold text-[#203B35]">
                    Add New Collaborator Role
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        Role Title
                      </label>
                      <input
                        type="text"
                        value={newRoleTitle}
                        onChange={(e) => setNewRoleTitle(e.target.value)}
                        placeholder="e.g. Visual Director"
                        className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        Quantity Needed
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newRoleQuantity}
                        onChange={(e) =>
                          setNewRoleQuantity(
                            Math.max(1, parseInt(e.target.value) || 1)
                          )
                        }
                        className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[#203B35] font-semibold">Compensation:</span>
                    <label className="flex items-center gap-1.5 text-xs text-[#203B35] cursor-pointer">
                      <input
                        type="radio"
                        checked={newRoleCompType === "Negotiable"}
                        onChange={() => setNewRoleCompType("Negotiable")}
                        className="accent-[#203B35]"
                      />
                      <span>Negotiable</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-[#203B35] cursor-pointer">
                      <input
                        type="radio"
                        checked={newRoleCompType === "Fixed"}
                        onChange={() => setNewRoleCompType("Fixed")}
                        className="accent-[#203B35]"
                      />
                      <span>Fixed</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-[#203B35] cursor-pointer">
                      <input
                        type="radio"
                        checked={newRoleCompType === "Unpaid"}
                        onChange={() => setNewRoleCompType("Unpaid")}
                        className="accent-[#203B35]"
                      />
                      <span>Unpaid</span>
                    </label>

                    {newRoleCompType === "Fixed" && (
                      <div className="flex items-center gap-1.5 ml-2">
                        <span className="text-xs font-mono">NPR</span>
                        <input
                          type="number"
                          value={newRoleAmount}
                          onChange={(e) =>
                            setNewRoleAmount(
                              e.target.value === "" ? "" : Number(e.target.value)
                            )
                          }
                          placeholder="Amount"
                          className="w-24 rounded-lg border border-[#203B35]/20 bg-white px-2 py-1 text-xs text-[#203B35]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsAddingRole(false)}
                      className="rounded-full px-3 py-1 text-xs text-[#5D635F]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateRole}
                      className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26]"
                    >
                      Save Role
                    </button>
                  </div>
                </div>
              )}

              {/* Roles List */}
              <div className="space-y-3">
                {idea.roles.map((r) => {
                  const isFilled = (r.acceptedCount || 0) >= r.quantityNeeded;
                  return (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-[#203B35]/12 bg-white p-4.5 space-y-2 shadow-sm"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-[#203B35]">
                              {r.title}
                            </h4>
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                isFilled
                                  ? "bg-[#203B35]/10 text-[#203B35]"
                                  : "bg-[#4E9F76]/20 text-[#203B35]"
                              }`}
                            >
                              {isFilled ? "Filled" : "Open"}
                            </span>
                          </div>
                          {r.description && (
                            <p className="text-xs text-[#5D635F] mt-0.5">
                              {r.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-[#5D635F]">
                            {r.acceptedCount || 0} / {r.quantityNeeded} filled
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full">
                            {r.compensationType === "Fixed" && r.compensationAmount
                              ? `NPR ${Number(r.compensationAmount).toLocaleString()}`
                              : r.compensationType === "Unpaid"
                              ? "Unpaid"
                              : "Negotiable"}
                          </span>
                        </div>
                      </div>

                      {r.skills && r.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {r.skills.map((s) => (
                            <span
                              key={s}
                              className="rounded-md bg-[#FAF8F3] border border-[#203B35]/10 px-2 py-0.5 text-[10.5px] text-[#203B35]"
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
            </div>
          )}

          {/* ================= TAB: REQUESTS ================= */}
          {activeTab === "requests" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                    Received Applications for this Idea
                  </h3>
                  <p className="text-xs text-[#5D635F]">
                    Review applicant proposals and negotiate compensation terms.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchIdeaApplications}
                  className="p-1 text-[#5D635F] hover:text-[#203B35]"
                  title="Refresh"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>

              {loadingApps ? (
                <div className="py-8 text-center text-xs text-[#5D635F]">
                  Loading applications...
                </div>
              ) : ideaApplications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Sparkles className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-medium text-[#203B35]">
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
                      className="rounded-2xl border border-[#203B35]/12 bg-white p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        {app.applicant?.avatarUrl ? (
                          <img
                            src={app.applicant.avatarUrl}
                            alt={app.applicant.displayName}
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#203B35] text-xs font-bold text-[#FAF8F3]">
                            {app.applicant?.displayName?.[0] || "A"}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-xs text-[#203B35]">
                              {app.applicant?.displayName || app.applicant?.username}
                            </span>
                            <span className="font-mono text-[10px] text-[#5D635F]">
                              for {app.role?.title}
                            </span>
                          </div>
                          <p className="text-xs text-[#5D635F] line-clamp-1 mt-0.5">
                            {app.message || "Cover statement submitted"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-[10.5px] px-2 py-0.5 rounded-full font-medium ${
                            app.status === "Accepted"
                              ? "bg-[#4E9F76]/20 text-[#203B35]"
                              : app.status === "Pending"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {app.status}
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
                          className="rounded-full bg-[#203B35] px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                        >
                          Review Application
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
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                Accepted Collaborators ({idea.participants.length})
              </h3>

              {idea.participants.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center space-y-2">
                  <Users className="h-6 w-6 text-[#203B35]/40 mx-auto" />
                  <p className="text-xs font-medium text-[#203B35]">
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
                      className="rounded-2xl border border-[#203B35]/12 bg-white p-3.5 flex items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        {p.user.avatarUrl ? (
                          <img
                            src={p.user.avatarUrl}
                            alt={p.user.displayName}
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E5A93C] text-xs font-bold text-[#203B35]">
                            {p.user.displayName?.[0] || "C"}
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-semibold text-[#203B35]">
                            {p.user.displayName || p.user.username}
                          </p>
                          <p className="text-[10px] text-[#5D635F] font-mono">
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
                          className="rounded-full p-2 text-[#5D635F] hover:bg-[#203B35]/08 hover:text-[#203B35]"
                          title="Message collaborator"
                        >
                          <MessageSquare className="h-4 w-4" />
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
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                Activity & Lifecycle History
              </h3>

              {idea.activityLogs && idea.activityLogs.length > 0 ? (
                <div className="space-y-2.5">
                  {idea.activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#203B35]/08 bg-white p-3 flex items-start gap-3 text-xs"
                    >
                      <Clock className="h-4 w-4 text-[#5D635F] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[#203B35] font-medium">
                          <span className="font-semibold">{log.actor?.displayName || log.actor?.username}</span>: {log.actionType}
                        </p>
                        <span className="font-mono text-[10px] text-[#5D635F]">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-8 text-center text-xs text-[#5D635F]">
                  No public activity records yet.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end border-t border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#203B35]/20 bg-white px-5 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
          >
            Done
          </button>
        </div>
      </div>

      {/* Invite Creator Sub-Modal */}
      <InviteCreatorModal
        ideaId={idea.id}
        roles={idea.roles.map((r) => ({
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
