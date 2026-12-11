"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  DollarSign,
  Sparkles,
  Calendar,
  Clock,
  ShieldAlert,
  ArrowLeft,
  ChevronRight,
  Send,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Info,
  ExternalLink,
  Layers,
  SlidersHorizontal,
  MessageSquare,
  UserCheck,
  Briefcase,
  HelpCircle,
  Check,
} from "lucide-react";
import { ApplyIdeaModal, RoleDetails } from "./ApplyIdeaModal";
import { IdeaCard, IdeaCardData } from "./IdeaCard";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";

export interface PublicRoleData {
  id: string;
  title: string;
  description?: string | null;
  responsibilities?: string | null;
  skills: any;
  quantityNeeded: number;
  acceptedCount: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | null;
  compensationCurrency: string;
  compensationRateType: "PerPerson" | "Total";
}

export interface PublicIdeaData {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: string;
  objectives?: string | null;
  coverImage?: string | null;
  supportingMedia?: any;
  guidelines?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
  };
  roles: PublicRoleData[];
  participants: Array<{
    id: string;
    userId: string;
    user: {
      id: string;
      username: string;
      displayName: string;
      avatarUrl?: string | null;
    };
    role: {
      id: string;
      title: string;
    };
    joinedVia: string;
    joinedAt: string;
  }>;
  isOwner: boolean;
  isParticipant: boolean;
  isCollaborator: boolean;
  canAccessMessaging: boolean;
  isMessagingReadOnly: boolean;
  userApplication?: {
    id: string;
    roleId: string;
    roleTitle: string;
    status: string;
    message: string;
    proposedAmount: number | null;
    proposedExplanation?: string | null;
    createdAt: string;
  } | null;
  userInvitation?: {
    id: string;
    roleId: string;
    roleTitle: string;
    status: string;
    message?: string | null;
    inviter: {
      id: string;
      username: string;
      displayName: string;
    };
    createdAt: string;
  } | null;
}

interface PublicIdeaViewProps {
  idea: PublicIdeaData;
  relatedIdeas?: IdeaCardData[];
  currentUserId?: string | null;
  onOpenWorkspace?: () => void;
  onRefreshData?: () => Promise<void>;
}

export function PublicIdeaView({
  idea,
  relatedIdeas = [],
  currentUserId,
  onOpenWorkspace,
  onRefreshData,
}: PublicIdeaViewProps) {
  const router = useRouter();

  // Apply Modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [selectedRoleForApply, setSelectedRoleForApply] = useState<PublicRoleData | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const isAuthenticated = !!currentUserId;

  // Handle invitation response (invitee)
  const handleRespondInvitation = async (action: "accept" | "decline") => {
    if (!idea.userInvitation) return;
    setActionLoading(true);
    try {
      const res = await fetch(
        `/api/ideas/${idea.id}/invitations/${idea.userInvitation.id}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to respond to invitation");
        return;
      }
      if (onRefreshData) await onRefreshData();
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to respond");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle withdraw application
  const handleWithdrawApplication = async () => {
    if (!idea.userApplication) return;
    if (!confirm("Are you sure you want to withdraw your application?")) return;
    setActionLoading(true);
    try {
      const res = await fetch(
        `/api/ideas/${idea.id}/applications/${idea.userApplication.id}/withdraw`,
        {
          method: "POST",
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || "Failed to withdraw application");
        return;
      }
      if (onRefreshData) await onRefreshData();
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to withdraw");
    } finally {
      setActionLoading(false);
    }
  };

  const openApplyForRole = (role?: PublicRoleData) => {
    if (!isAuthenticated) {
      router.push(`/login?returnUrl=/ideas/${idea.id}`);
      return;
    }
    setSelectedRoleForApply(role || (idea.roles.length > 0 ? idea.roles[0] : null));
    setIsApplyModalOpen(true);
  };

  const statusBadgeConfig: Record<string, { label: string; bg: string; text: string; dot: string; border: string }> = {
    Recruiting: {
      label: "Recruiting Collaborators",
      bg: "bg-emerald-50 dark:bg-emerald-950/60",
      text: "text-emerald-800 dark:text-emerald-300",
      dot: "bg-emerald-500 animate-pulse",
      border: "border-emerald-200 dark:border-emerald-800/80",
    },
    InProgress: {
      label: "In Progress",
      bg: "bg-amber-50 dark:bg-amber-950/60",
      text: "text-amber-800 dark:text-amber-300",
      dot: "bg-amber-500",
      border: "border-amber-200 dark:border-amber-800/80",
    },
    Completed: {
      label: "Completed",
      bg: "bg-indigo-50 dark:bg-indigo-950/60",
      text: "text-indigo-800 dark:text-indigo-300",
      dot: "bg-indigo-500",
      border: "border-indigo-200 dark:border-indigo-800/80",
    },
    Archived: {
      label: "Archived",
      bg: "bg-stone-100 dark:bg-stone-900",
      text: "text-stone-700 dark:text-stone-400",
      dot: "bg-stone-400",
      border: "border-stone-300 dark:border-stone-800",
    },
    Draft: {
      label: "Draft Concept",
      bg: "bg-stone-100 dark:bg-stone-900",
      text: "text-stone-700 dark:text-stone-400",
      dot: "bg-stone-400",
      border: "border-stone-300 dark:border-stone-800",
    },
  };

  const currentStatusConfig = statusBadgeConfig[idea.status] || statusBadgeConfig.Recruiting;
  const totalRolesNeeded = idea.roles.reduce((acc, r) => acc + r.quantityNeeded, 0);
  const totalParticipantsAccepted = idea.participants.length;

  return (
    <div className="space-y-10 max-w-6xl mx-auto pb-16">
      {/* 1. BREADCRUMBS NAVIGATION */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium text-[#756D64] dark:text-[#A89F94] flex-wrap">
        <Link href="/" className="hover:text-[#203B35] dark:hover:text-[#F5F0E8] transition-colors">
          Home
        </Link>
        <ChevronRight className="h-3 w-3 text-stone-400" />
        <Link href="/ideas" className="hover:text-[#203B35] dark:hover:text-[#F5F0E8] transition-colors">
          Ideas
        </Link>
        <ChevronRight className="h-3 w-3 text-stone-400" />
        <Link
          href={`/ideas?category=${encodeURIComponent(idea.category)}`}
          className="hover:text-[#203B35] dark:hover:text-[#F5F0E8] transition-colors"
        >
          {idea.category}
        </Link>
        <ChevronRight className="h-3 w-3 text-stone-400" />
        <span className="text-[#203B35] dark:text-[#F5F0E8] font-semibold truncate max-w-[240px] sm:max-w-xs">
          {idea.title}
        </span>
      </nav>

      {/* OWNER OR COLLABORATOR WORKSPACE SHORTCUT BANNER */}
      {idea.isCollaborator && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#203B35]/5 dark:bg-stone-900/80 border border-[#203B35]/15 dark:border-stone-700/60 p-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#203B35] text-[#FAF8F3] dark:bg-[#E5A93C] dark:text-[#181513] flex items-center justify-center shrink-0">
              {idea.isOwner ? <SlidersHorizontal className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
            </div>
            <div>
              <p className="text-xs font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                {idea.isOwner ? "You are viewing your own Idea" : "You are an accepted collaborator on this Idea"}
              </p>
              <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                {idea.isOwner
                  ? "Access the Owner Management Hub to review applicant pitches, send invitations, and coordinate."
                  : "Access the Collaborator Workspace to participate in group discussions and coordinate creative work."}
              </p>
            </div>
          </div>
          {onOpenWorkspace && (
            <button
              onClick={onOpenWorkspace}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#FAF8F3] dark:text-[#151311] hover:opacity-95 transition-opacity shadow-sm shrink-0"
            >
              <span>{idea.isOwner ? "Open Management Hub & Workspace" : "Open Collaborator Workspace"}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 2. EDITORIAL HERO HEADER */}
      <div className="space-y-4 border-b border-[#203B35]/10 dark:border-stone-800 pb-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-full bg-[#EFECE2] dark:bg-stone-800 px-3 py-1 text-xs font-medium text-[#203B35] dark:text-[#F5F0E8]">
            {idea.category}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${currentStatusConfig.bg} ${currentStatusConfig.text} ${currentStatusConfig.border}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${currentStatusConfig.dot}`} />
            {currentStatusConfig.label}
          </span>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#203B35] dark:text-[#F5F0E8] leading-tight max-w-4xl">
          {idea.title}
        </h1>

        {/* Creator metadata & action row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="flex items-center gap-3">
            <Link href={`/profile/${idea.owner.username}`} className="group flex items-center gap-3">
              {idea.owner.avatarUrl ? (
                <img
                  src={idea.owner.avatarUrl}
                  alt={idea.owner.displayName || idea.owner.username}
                  className="h-10 w-10 rounded-full object-cover border border-[#203B35]/15 dark:border-stone-700 group-hover:ring-2 group-hover:ring-[#203B35] transition-all"
                />
              ) : (
                <div className="h-10 w-10 rounded-full bg-[#203B35]/10 dark:bg-stone-800 flex items-center justify-center text-xs font-bold text-[#203B35] dark:text-stone-300 group-hover:ring-2 group-hover:ring-[#203B35] transition-all">
                  {(idea.owner.displayName || idea.owner.username).charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-[#203B35] dark:text-[#F5F0E8] group-hover:underline">
                  {idea.owner.displayName || idea.owner.username}
                </p>
                <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                  Idea Owner • Published {new Date(idea.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            {!idea.isOwner && idea.status === "Recruiting" && !idea.isParticipant && !idea.userApplication && (
              <button
                onClick={() => openApplyForRole()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-5 py-2.5 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] shadow-md hover:opacity-90 transition-opacity"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#E5A93C] dark:text-[#203B35]" />
                <span>Apply to Collaborate</span>
              </button>
            )}

            {idea.isOwner && (
              <Link
                href={`/ideas/${idea.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#181513] px-3.5 py-2 text-xs font-medium text-[#203B35] dark:text-[#F5F0E8] hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
              >
                Edit Idea Details
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* INVITATION CALLOUT BANNER (For Invited User) */}
      {idea.userInvitation && idea.userInvitation.status === "Pending" && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 p-5 shadow-sm">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>You have received a direct invitation to join this collaboration!</span>
            </div>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              Role: <strong>{idea.userInvitation.roleTitle}</strong> • Invited by{" "}
              {idea.userInvitation.inviter.displayName || idea.userInvitation.inviter.username}
            </p>
            {idea.userInvitation.message && (
              <p className="text-xs italic text-emerald-700 dark:text-emerald-400 pt-1">
                "{idea.userInvitation.message}"
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleRespondInvitation("decline")}
              disabled={actionLoading}
              className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-50"
            >
              Decline
            </button>
            <button
              onClick={() => handleRespondInvitation("accept")}
              disabled={actionLoading}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 shadow-sm"
            >
              Accept Invitation
            </button>
          </div>
        </div>
      )}

      {/* APPLICATION STATUS CALLOUT BANNER (For Applicant User) */}
      {idea.userApplication && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#EFECE2] dark:bg-stone-900 border border-[#203B35]/15 dark:border-stone-800 p-4 text-xs">
          <div className="flex items-center gap-2.5 text-[#203B35] dark:text-[#F5F0E8]">
            <Info className="h-4 w-4 text-[#756D64] shrink-0" />
            <span>
              Your application for <strong>{idea.userApplication.roleTitle}</strong> is currently{" "}
              <span className="font-semibold uppercase tracking-wider text-[11px] px-2 py-0.5 rounded bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                {idea.userApplication.status}
              </span>
              {idea.userApplication.proposedAmount && (
                <span className="text-[#756D64] dark:text-[#A89F94] ml-2">
                  (Proposed: NPR {idea.userApplication.proposedAmount.toLocaleString()})
                </span>
              )}
            </span>
          </div>
          {idea.userApplication.status === "Pending" && (
            <button
              onClick={handleWithdrawApplication}
              disabled={actionLoading}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline shrink-0"
            >
              Withdraw Application
            </button>
          )}
        </div>
      )}

      {/* 3. COVER IMAGE OR EDITORIAL VISUAL PRESENTATION */}
      <div className="overflow-hidden rounded-3xl border border-[#203B35]/15 dark:border-stone-800 shadow-sm bg-[#EFECE2]/50 dark:bg-[#151311]">
        {idea.coverImage ? (
          <div className="relative w-full max-h-[500px] overflow-hidden">
            <img
              src={idea.coverImage}
              alt={idea.title}
              className="w-full h-full object-cover max-h-[500px]"
            />
          </div>
        ) : (
          <div className="p-8 sm:p-14 text-center space-y-4 bg-gradient-to-br from-[#203B35]/5 via-transparent to-[#E5A93C]/10 dark:from-stone-900 dark:to-stone-950">
            <span className="inline-block font-mono text-[11px] tracking-widest uppercase text-[#756D64] dark:text-[#A89F94]">
              {idea.category} Creative Concept
            </span>
            <blockquote className="font-serif italic text-xl sm:text-2xl lg:text-3xl font-light text-[#203B35] dark:text-[#F5F0E8] max-w-2xl mx-auto leading-relaxed">
              "{idea.title}"
            </blockquote>
            <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
              Authored by {idea.owner.displayName || idea.owner.username} • Seeking {totalRolesNeeded} Creative Collaborators
            </p>
          </div>
        )}
      </div>

      {/* 4. MAIN TWO-COLUMN EDITORIAL GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* LEFT / MAIN COLUMN (Answers the 5 core questions in vertical reading order) */}
        <div className="lg:col-span-8 space-y-12">
          {/* QUESTION 1: What is this creative idea about? */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#203B35]/10 dark:border-stone-800 pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#d14628] dark:text-[#E5A93C] font-semibold">
                01. The Concept
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                About the Idea
              </h2>
            </div>
            <div className="text-[#203B35]/90 dark:text-[#F5F0E8]/90 text-sm sm:text-base leading-relaxed whitespace-pre-line space-y-4">
              {idea.description}
            </div>

            {/* Supporting Media Visuals if provided */}
            {idea.supportingMedia && Array.isArray(idea.supportingMedia) && idea.supportingMedia.length > 0 && (
              <div className="pt-4 space-y-2">
                <h3 className="font-serif text-sm font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                  Reference & Supporting Media
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {idea.supportingMedia.map((mediaUrl: string, idx: number) => (
                    <a
                      key={idx}
                      href={mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative block overflow-hidden rounded-xl border border-[#203B35]/15 dark:border-stone-800 bg-stone-100 aspect-video"
                    >
                      <img
                        src={mediaUrl}
                        alt={`Reference visual ${idx + 1}`}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* QUESTION 2: What is the owner trying to achieve? */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#203B35]/10 dark:border-stone-800 pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#d14628] dark:text-[#E5A93C] font-semibold">
                02. Objectives
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                Objectives & What We Aim to Achieve
              </h2>
            </div>
            {idea.objectives ? (
              <div className="rounded-2xl bg-[#EFECE2]/70 dark:bg-stone-900/60 border border-[#203B35]/10 dark:border-stone-800 p-5 space-y-3">
                <p className="text-xs sm:text-sm text-[#203B35] dark:text-[#F5F0E8] leading-relaxed whitespace-pre-line">
                  {idea.objectives}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#203B35]/20 dark:border-stone-800 p-5 text-xs text-[#756D64] dark:text-[#A89F94]">
                The owner has outlined the primary creative targets within the concept description above.
              </div>
            )}
          </section>

          {/* QUESTION 3: What kind of creators or skills are needed? */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#203B35]/10 dark:border-stone-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-[#d14628] dark:text-[#E5A93C] font-semibold">
                  03. Team
                </span>
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                  Looking for Collaborators
                </h2>
              </div>
              <span className="text-xs font-mono text-[#756D64] dark:text-[#A89F94]">
                {idea.roles.length} Role{idea.roles.length === 1 ? "" : "s"} Defined
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#756D64] dark:text-[#A89F94] leading-relaxed">
              The Idea Owner is actively looking for collaborators to fulfill the following creative roles. Creators apply for a specific role matching their creative discipline and abilities.
            </p>

            <div className="space-y-4 pt-2">
              {idea.roles.map((role) => {
                const isUserAppliedForThisRole = idea.userApplication?.roleId === role.id;
                const isUserInvitedForThisRole = idea.userInvitation?.roleId === role.id;
                const isUserParticipantForThisRole = idea.participants.some(
                  (p) => p.userId === currentUserId && p.role.id === role.id
                );

                return (
                  <div
                    key={role.id}
                    className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 sm:p-6 space-y-4 transition-all hover:border-[#203B35]/30 dark:hover:border-stone-700 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-serif text-lg font-bold text-[#203B35] dark:text-[#F5F0E8]">
                            {role.title}
                          </h3>
                          <span className="inline-flex items-center rounded-md bg-[#203B35]/10 dark:bg-stone-800 px-2 py-0.5 text-[11px] font-mono text-[#203B35] dark:text-[#F5F0E8]">
                            {role.quantityNeeded} needed • {role.acceptedCount} joined
                          </span>
                        </div>
                        {role.description && (
                          <p className="text-xs sm:text-sm text-[#756D64] dark:text-[#A89F94] mt-1.5 leading-relaxed">
                            {role.description}
                          </p>
                        )}
                      </div>

                      {/* Compensation tag for role */}
                      <div className="sm:text-right shrink-0">
                        <span className="inline-block rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          {role.compensationType === "Fixed" && role.compensationAmount
                            ? `${role.compensationCurrency} ${role.compensationAmount.toLocaleString()}`
                            : role.compensationType}
                        </span>
                        <p className="text-[10px] text-[#756D64] dark:text-[#A89F94] mt-0.5">
                          {role.compensationRateType === "PerPerson" ? "Per Creator" : "Total for Role"}
                        </p>
                      </div>
                    </div>

                    {/* Responsibilities */}
                    {role.responsibilities && (
                      <div className="text-xs text-[#203B35] dark:text-[#F5F0E8] bg-[#EFECE2]/50 dark:bg-stone-900/60 rounded-xl p-3 space-y-1">
                        <span className="font-medium text-[#756D64] dark:text-[#A89F94] block uppercase tracking-wider text-[10px]">
                          Expected Responsibilities:
                        </span>
                        <p className="leading-relaxed">{role.responsibilities}</p>
                      </div>
                    )}

                    {/* Relevant Skills */}
                    {role.skills && Array.isArray(role.skills) && role.skills.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-[#756D64] dark:text-[#A89F94]">
                          Relevant Skills:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {role.skills.map((skill: string, idx: number) => (
                            <span
                              key={idx}
                              className="inline-flex items-center rounded-md bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-2.5 py-0.5 text-xs text-[#203B35] dark:text-[#F5F0E8]"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Role Action Button */}
                    <div className="pt-2 border-t border-[#203B35]/10 dark:border-stone-800 flex items-center justify-between">
                      <div className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                        {isUserParticipantForThisRole ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                            <Check className="h-3.5 w-3.5" /> You are participating in this role
                          </span>
                        ) : isUserAppliedForThisRole ? (
                          <span className="font-medium text-[#203B35] dark:text-[#F5F0E8]">
                            Application status: <strong>{idea.userApplication?.status}</strong>
                          </span>
                        ) : isUserInvitedForThisRole ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            You have an active invitation for this role
                          </span>
                        ) : (
                          <span>Open for applications</span>
                        )}
                      </div>

                      <div>
                        {idea.isOwner ? (
                          <span className="text-xs text-[#756D64] dark:text-[#A89F94] italic">
                            Idea Owner
                          </span>
                        ) : isUserParticipantForThisRole ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            Joined
                          </span>
                        ) : isUserAppliedForThisRole ? (
                          <span className="text-xs text-[#756D64] font-medium">Applied</span>
                        ) : isUserInvitedForThisRole ? (
                          <button
                            onClick={() => handleRespondInvitation("accept")}
                            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            Accept Role
                          </button>
                        ) : (
                          <button
                            onClick={() => openApplyForRole(role)}
                            disabled={idea.status !== "Recruiting"}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-3.5 py-1.5 text-xs font-medium text-[#FAF8F3] dark:text-[#181513] hover:opacity-90 disabled:opacity-40 transition-opacity"
                          >
                            <span>Apply for this Role</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* QUESTION 4: What does participation involve? Guidelines & Expectations */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#203B35]/10 dark:border-stone-800 pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#d14628] dark:text-[#E5A93C] font-semibold">
                04. Guidelines
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                Participation Guidelines & Expectations
              </h2>
            </div>
            {idea.guidelines ? (
              <div className="rounded-2xl bg-[#EFECE2]/70 dark:bg-stone-900/60 border border-[#203B35]/10 dark:border-stone-800 p-5 text-xs sm:text-sm text-[#203B35] dark:text-[#F5F0E8] leading-relaxed whitespace-pre-line space-y-2">
                {idea.guidelines}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#203B35]/20 dark:border-stone-800 p-5 text-xs text-[#756D64] dark:text-[#A89F94]">
                The owner has not specified standalone participation guidelines. Mutual expectations and milestones can be discussed upon acceptance.
              </div>
            )}
          </section>

          {/* QUESTION 4 (Part B): Proposed Compensation Terms & FIN-004 Notice */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[#203B35]/10 dark:border-stone-800 pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#d14628] dark:text-[#E5A93C] font-semibold">
                05. Terms
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                Proposed Compensation & Collaboration Terms
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 space-y-2">
                <span className="text-xs font-mono uppercase tracking-wider text-[#756D64] dark:text-[#A89F94]">
                  Compensation Structure
                </span>
                <p className="font-serif text-base font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                  Role-Specific Breakdown
                </p>
                <p className="text-xs text-[#756D64] dark:text-[#A89F94] leading-relaxed">
                  Each role specifies the proposed compensation type (Fixed, Negotiable, or Unpaid/Portfolio). Applicants may propose alternative amounts with scope justification when submitting their pitch.
                </p>
              </div>

              <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 space-y-2">
                <span className="text-xs font-mono uppercase tracking-wider text-[#756D64] dark:text-[#A89F94]">
                  Settlement & Payments
                </span>
                <p className="font-serif text-base font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                  Direct External Settlement
                </p>
                <p className="text-xs text-[#756D64] dark:text-[#A89F94] leading-relaxed">
                  All compensation agreements and payments occur directly and externally between participating creators. CreativeSpace does not process payments or collect commissions.
                </p>
              </div>
            </div>

            {/* MANDATORY PLATFORM DISCLAIMER BAR (FIN-004) */}
            <div className="flex items-start gap-3 rounded-2xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-500/30 p-4 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="leading-relaxed">
                <strong className="font-semibold block mb-0.5">Platform Boundary Notice:</strong>
                CreativeSpace facilitates creative concept discovery, role applications, direct owner invitations, and collaborator coordination. Creative production and financial compensation arrangements occur directly between creators. CreativeSpace does not collect, escrow, verify, or process compensation payments.
              </div>
            </div>
          </section>

          {/* 6. RELATED CREATIVE OPPORTUNITIES */}
          {relatedIdeas && relatedIdeas.length > 0 && (
            <section className="space-y-4 pt-6 border-t border-[#203B35]/10 dark:border-stone-800">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                    Related Creative Opportunities
                  </h2>
                  <p className="text-xs text-[#756D64] dark:text-[#A89F94]">
                    Other recruiting concepts in <strong>{idea.category}</strong>
                  </p>
                </div>
                <Link
                  href={`/ideas?category=${encodeURIComponent(idea.category)}`}
                  className="text-xs font-medium text-[#203B35] dark:text-[#E5A93C] hover:underline"
                >
                  View all in {idea.category} →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                {relatedIdeas.map((relIdea) => (
                  <IdeaCard key={relIdea.id} idea={relIdea} />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT / SIDEBAR COLUMN (Sticky on Desktop) */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          {/* A. Opportunity Summary Card */}
          <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-[#203B35]/10 dark:border-stone-800">
              <span className="text-xs font-mono uppercase tracking-wider text-[#756D64] dark:text-[#A89F94]">
                Opportunity Status
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border ${currentStatusConfig.bg} ${currentStatusConfig.text} ${currentStatusConfig.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${currentStatusConfig.dot}`} />
                {idea.status === "InProgress" ? "In Progress" : idea.status}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#756D64] dark:text-[#A89F94]">Category:</span>
                <span className="font-semibold text-[#203B35] dark:text-[#F5F0E8]">{idea.category}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#756D64] dark:text-[#A89F94]">Open Roles:</span>
                <span className="font-semibold text-[#203B35] dark:text-[#F5F0E8]">{idea.roles.length} Roles Defined</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#756D64] dark:text-[#A89F94]">Collaborators Joined:</span>
                <span className="font-semibold text-[#203B35] dark:text-[#F5F0E8]">
                  {totalParticipantsAccepted} / {totalRolesNeeded} Creators
                </span>
              </div>
            </div>

            {/* PRIMARY CALL TO ACTION BUTTON */}
            <div className="pt-2 border-t border-[#203B35]/10 dark:border-stone-800">
              {!isAuthenticated ? (
                <div className="space-y-2">
                  <Link
                    href={`/login?returnUrl=/ideas/${idea.id}`}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2.5 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] shadow hover:opacity-90 transition-opacity"
                  >
                    <span>Sign in to Apply</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                  <p className="text-[11px] text-[#756D64] dark:text-[#A89F94] text-center">
                    Sign in to submit your creative pitch and propose terms.
                  </p>
                </div>
              ) : idea.isOwner ? (
                <div className="space-y-2">
                  {onOpenWorkspace && (
                    <button
                      onClick={onOpenWorkspace}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2.5 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] shadow hover:opacity-90 transition-opacity"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Manage Idea & Applications</span>
                    </button>
                  )}
                  <Link
                    href={`/ideas/${idea.id}/edit`}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-4 py-2 text-xs font-medium text-[#203B35] dark:text-[#F5F0E8] hover:bg-stone-50 transition-colors"
                  >
                    Edit Concept Details
                  </Link>
                </div>
              ) : idea.isParticipant ? (
                <div className="space-y-2">
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 p-3 text-center">
                    <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-center gap-1.5">
                      <UserCheck className="h-4 w-4" /> You are an Accepted Collaborator
                    </span>
                  </div>
                  {onOpenWorkspace && (
                    <button
                      onClick={onOpenWorkspace}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2.5 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] shadow hover:opacity-90 transition-opacity"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Open Collaborator Workspace</span>
                    </button>
                  )}
                </div>
              ) : idea.userApplication ? (
                <div className="space-y-2">
                  <div className="rounded-xl bg-stone-100 dark:bg-stone-800/80 p-3 text-center space-y-1">
                    <span className="text-xs font-semibold text-[#203B35] dark:text-[#F5F0E8] block">
                      Application Submitted ({idea.userApplication.status})
                    </span>
                    <span className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                      Role: {idea.userApplication.roleTitle}
                    </span>
                  </div>
                  {idea.userApplication.status === "Pending" && (
                    <button
                      onClick={handleWithdrawApplication}
                      disabled={actionLoading}
                      className="w-full text-center text-xs font-medium text-red-600 hover:underline"
                    >
                      Withdraw Application
                    </button>
                  )}
                </div>
              ) : idea.userInvitation && idea.userInvitation.status === "Pending" ? (
                <div className="space-y-2">
                  <button
                    onClick={() => handleRespondInvitation("accept")}
                    disabled={actionLoading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow hover:bg-emerald-700"
                  >
                    <span>Accept Invitation</span>
                  </button>
                  <button
                    onClick={() => handleRespondInvitation("decline")}
                    disabled={actionLoading}
                    className="w-full text-center text-xs font-medium text-stone-500 hover:underline"
                  >
                    Decline
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    onClick={() => openApplyForRole()}
                    disabled={idea.status !== "Recruiting"}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#203B35] dark:bg-[#E5A93C] px-4 py-2.5 text-xs font-semibold text-[#FAF8F3] dark:text-[#181513] shadow hover:opacity-90 disabled:opacity-40 transition-opacity"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#E5A93C] dark:text-[#203B35]" />
                    <span>Apply to Collaborate</span>
                  </button>
                  <p className="text-[11px] text-[#756D64] dark:text-[#A89F94] text-center">
                    Submit your creative pitch and introduce yourself to the Idea Owner.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* B. About the Idea Creator Card */}
          <div className="rounded-2xl border border-[#203B35]/15 dark:border-stone-800 bg-[#FAF8F3] dark:bg-[#181513] p-5 space-y-4 shadow-sm">
            <span className="text-xs font-mono uppercase tracking-wider text-[#756D64] dark:text-[#A89F94] block">
              About the Creator
            </span>

            <div className="flex items-center gap-3">
              <Link href={`/profile/${idea.owner.username}`}>
                {idea.owner.avatarUrl ? (
                  <img
                    src={idea.owner.avatarUrl}
                    alt={idea.owner.displayName || idea.owner.username}
                    className="h-12 w-12 rounded-full object-cover border border-[#203B35]/15 dark:border-stone-700"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-full bg-[#203B35]/10 dark:bg-stone-800 flex items-center justify-center text-sm font-bold text-[#203B35] dark:text-stone-300">
                    {(idea.owner.displayName || idea.owner.username).charAt(0).toUpperCase()}
                  </div>
                )}
              </Link>
              <div>
                <Link
                  href={`/profile/${idea.owner.username}`}
                  className="font-serif text-sm font-bold text-[#203B35] dark:text-[#F5F0E8] hover:underline"
                >
                  {idea.owner.displayName || idea.owner.username}
                </Link>
                <p className="text-[11px] text-[#756D64] dark:text-[#A89F94]">
                  @{idea.owner.username}
                </p>
              </div>
            </div>

            {idea.owner.bio && (
              <p className="text-xs text-[#756D64] dark:text-[#A89F94] leading-relaxed line-clamp-3">
                {idea.owner.bio}
              </p>
            )}

            <div className="pt-2 border-t border-[#203B35]/10 dark:border-stone-800 flex items-center justify-between gap-2">
              <Link
                href={`/profile/${idea.owner.username}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#203B35] dark:text-[#E5A93C] hover:underline"
              >
                <span>View Full Creator Profile</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              {!idea.isOwner && (
                <ReportCreatorButton
                  creatorId={idea.owner.id}
                  creatorUsername={idea.owner.username}
                  creatorDisplayName={idea.owner.displayName || idea.owner.username}
                  sourceContext={`Idea card: ${idea.title}`}
                  variant="pill"
                  className="!min-h-[32px] !px-3 !py-1 !text-[12px]"
                />
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* MODAL: Apply to Collaborate */}
      <ApplyIdeaModal
        ideaId={idea.id}
        ideaTitle={idea.title}
        roles={idea.roles as any}
        initialRoleId={selectedRoleForApply?.id}
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        onSuccess={async () => {
          if (onRefreshData) await onRefreshData();
          router.refresh();
        }}
      />
    </div>
  );
}
