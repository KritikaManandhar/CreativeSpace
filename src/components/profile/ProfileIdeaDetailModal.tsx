"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { CreatorAvatar } from "@/components/landing/CreativeSpaceBrand";
import { ApplyIdeaModal } from "@/components/ideas/ApplyIdeaModal";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";
import type { ProfilePerspective } from "@/data/mockProfiles";
import {
  CategoryIdeaPlaceholder,
  formatDetailedDate,
  getStatusBadge,
  hasDistinctUpdate,
  type ProfileDisplayIdea,
  type ProfileDisplayIdeaRole,
} from "./ProfileIdeaCard";
import { resolveSafeCardMediaUrl } from "./ProfileProjectCard";
import { consolidateIdeaRoles } from "@/lib/idea-roles";

interface ProfileIdeaDetailModalProps {
  idea: ProfileDisplayIdea | null;
  currentUserId?: string | null;
  perspective?: ProfilePerspective;
  onClose: () => void;
  onApplicationSuccess?: () => void;
}

function formatRoleCompensation(role: ProfileDisplayIdeaRole): string {
  if (role.compensationType === "Fixed" && role.compensationAmount != null) {
    const currency = role.compensationCurrency || "NPR";
    return `${currency} ${role.compensationAmount.toLocaleString()}`;
  }
  if (role.compensationType === "Unpaid") {
    return "Unpaid collaboration";
  }
  return "Open to negotiation";
}

function formatIdeaOverallCompensation(
  roles: ProfileDisplayIdeaRole[],
  explicitSummary?: string | null
): string {
  if (explicitSummary) {
    if (explicitSummary.toLowerCase().includes("unpaid")) return "Unpaid collaboration";
    if (explicitSummary.toLowerCase().includes("negotiable")) return "Open to negotiation";
    return explicitSummary;
  }
  const payingRoles = roles.filter(
    (r) => r.compensationType === "Fixed" && r.compensationAmount && r.compensationAmount > 0
  );
  if (payingRoles.length > 0) {
    const amounts = payingRoles.map((r) => r.compensationAmount as number);
    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);
    const currency = payingRoles[0].compensationCurrency || "NPR";
    if (minAmount === maxAmount) {
      return `${currency} ${minAmount.toLocaleString()}`;
    }
    return `${currency} ${minAmount.toLocaleString()} – ${maxAmount.toLocaleString()}`;
  }
  if (roles.some((r) => r.compensationType === "Negotiable")) {
    return "Open to negotiation";
  }
  if (roles.some((r) => r.compensationType === "Unpaid")) {
    return "Unpaid collaboration";
  }
  return "Open to negotiation";
}

function getRoleAvailability(
  role: ProfileDisplayIdeaRole & { roleIds?: string[] },
  participants: ProfileDisplayIdea["participants"],
  currentUserId?: string | null
) {
  const roleIdsSet = new Set(
    role.roleIds && role.roleIds.length > 0 ? role.roleIds : [role.id]
  );
  const normalizedTitle = (role.title || "").trim().toLowerCase();
  const matchingParticipants = (participants || []).filter(
    (p) =>
      roleIdsSet.has(p.roleId) ||
      (normalizedTitle.length > 0 &&
        (p.roleTitle || "").trim().toLowerCase() === normalizedTitle)
  );
  const accepted = Math.max(role.acceptedCount ?? 0, matchingParticipants.length);
  const isFilled = accepted >= role.quantityNeeded || role.isOpen === false;
  const isViewerAcceptedForRole = Boolean(
    currentUserId &&
      matchingParticipants.some((p) => p.user.id === currentUserId)
  );

  return {
    accepted,
    isFilled,
    isOpen: !isFilled,
    isViewerAcceptedForRole,
  };
}

export function ProfileIdeaDetailModal({
  idea,
  currentUserId,
  perspective = "owner",
  onClose,
  onApplicationSuccess,
}: ProfileIdeaDetailModalProps) {
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [selectedRoleForApply, setSelectedRoleForApply] = useState<ProfileDisplayIdeaRole | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll while open
  useEffect(() => {
    if (idea) {
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalStyle;
      };
    }
  }, [idea]);

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (applyModalOpen) {
          setApplyModalOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, applyModalOpen]);

  if (!mounted || !idea) return null;
  const displayRoles = consolidateIdeaRoles(idea.roles);

  const isOwner =
    perspective !== "visitor" &&
    Boolean(currentUserId && currentUserId === idea.owner.id);
  const isRecruiting = idea.status === "Recruiting";
  const isInProgress = idea.status === "InProgress";
  const isCompleted = idea.status === "Completed";

  const safeCoverUrl = resolveSafeCardMediaUrl(idea.coverImage);
  const isUpdated = hasDistinctUpdate(idea.createdAt, idea.updatedAt);

  // Active collaborators & open roles calculation
  const acceptedCollaboratorsCount =
    idea.activeParticipantsCount ?? (idea.participants?.length ?? 0);

  const isViewerAcceptedParticipant = Boolean(
    currentUserId &&
      idea.participants?.some((p) => p.user.id === currentUserId)
  );

  const openRoles = displayRoles.filter(
    (r) => getRoleAvailability(r, idea.participants, currentUserId).isOpen
  );

  const openRolesCount = openRoles.length;

  const totalContributorsCount =
    idea.participants && idea.participants.length > 0
      ? idea.participants.length + 1
      : acceptedCollaboratorsCount > 0
      ? acceptedCollaboratorsCount + 1
      : 1;

  const handleOpenApply = (targetRole?: ProfileDisplayIdeaRole & { roleIds?: string[] }) => {
    if (isViewerAcceptedParticipant) return;
    if (targetRole) {
      if (!getRoleAvailability(targetRole, idea.participants, currentUserId).isOpen) {
        return;
      }
      setSelectedRoleForApply(targetRole);
    } else {
      if (openRoles.length === 0) return;
      setSelectedRoleForApply(openRoles[0]);
    }
    setApplyModalOpen(true);
  };

  const handleApplySuccess = () => {
    setApplyModalOpen(false);
    if (onApplicationSuccess) {
      onApplicationSuccess();
    }
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="idea-detail-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="relative flex flex-col w-full max-w-5xl max-h-[92vh] rounded-[22px] border border-[#203B35]/20 bg-[#FAF8F3] shadow-2xl overflow-hidden text-[#282B2A]">
          {/* Header Bar */}
          <div className="flex items-center justify-between border-b border-[#203B35]/12 px-5 py-3.5 bg-[#F6F3EB]">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2.5 py-0.5 text-[11px] font-medium text-[#F6F3EB]">
                <Sparkles className="h-3 w-3 text-[#9DB5A5]" />
                <span>Idea</span>
              </span>
              <span className="font-mono text-[11.5px] uppercase tracking-wider text-[#5D635F]">
                {idea.category}
              </span>
              <span className="text-[#203B35]/25">·</span>
              {getStatusBadge(idea.status)}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#203B35]/10 hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Modal Body: 2-Column Responsive Layout */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
              {/* Left Column (Main Concept & Details) - Span 7 on desktop */}
              <div className="lg:col-span-7 space-y-6">
                {/* Visual Cover Banner */}
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#203B35]/15 bg-[#EFECE2]">
                  {safeCoverUrl ? (
                    <img
                      src={safeCoverUrl}
                      alt={idea.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <CategoryIdeaPlaceholder category={idea.category} />
                  )}
                </div>

                {/* Title & Publishing / Completion Dates */}
                <div className="space-y-2">
                  <h2
                    id="idea-detail-title"
                    className="font-serif text-[1.7rem] sm:text-[2rem] leading-[1.18] text-[#203B35]"
                  >
                    {idea.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5D635F]">
                    <span>Posted {formatDetailedDate(idea.createdAt)}</span>
                    {isCompleted ? (
                      <>
                        <span>·</span>
                        <span className="font-medium text-[#203B35]">
                          Completed {formatDetailedDate(idea.completedAt || idea.updatedAt)}
                        </span>
                      </>
                    ) : isUpdated ? (
                      <>
                        <span>·</span>
                        <span>Updated {formatDetailedDate(idea.updatedAt)}</span>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* About / Concept Description */}
                <div className="space-y-2">
                  <h3 className="font-serif text-base font-semibold text-[#203B35]">
                    About the Creative Concept
                  </h3>
                  <div className="prose prose-sm max-w-none text-[13.5px] leading-relaxed text-[#282B2A]/85 whitespace-pre-line">
                    {idea.description}
                  </div>
                </div>

                {/* Objectives (Shown for InProgress, Recruiting, Draft) */}
                {!isCompleted && idea.objectives && (
                  <div className="space-y-2 pt-4 border-t border-[#203B35]/10">
                    <h3 className="font-serif text-base font-semibold text-[#203B35]">
                      Intended Objectives & Vision
                    </h3>
                    <p className="text-[13.5px] leading-relaxed text-[#282B2A]/85 whitespace-pre-line">
                      {idea.objectives}
                    </p>
                  </div>
                )}

                {/* ======================================================== */}
                {/* 1. IN PROGRESS: COLLABORATION ROLES (Filled vs Open)      */}
                {/* ======================================================== */}
                {isInProgress && (
                  <div className="space-y-4 pt-4 border-t border-[#203B35]/10">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-base font-semibold text-[#203B35]">
                        Collaboration Roles ({displayRoles.length}{" "}
                        {displayRoles.length === 1 ? "Role" : "Roles"})
                      </h3>
                      <span className="font-mono text-xs text-[#5D635F]">
                        {openRolesCount === 0
                          ? "All roles filled"
                          : `${openRolesCount} ${openRolesCount === 1 ? "role" : "roles"} open`}
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {displayRoles.map((r) => {
                        const { accepted, isOpen: isRoleOpen } = getRoleAvailability(
                          r,
                          idea.participants,
                          currentUserId
                        );

                        return (
                          <div
                            key={r.id}
                            className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h4 className="font-serif text-[16px] font-semibold text-[#203B35]">
                                  {r.title}
                                </h4>
                                <p className="text-[12px] text-[#5D635F] mt-0.5">
                                  {accepted} of {r.quantityNeeded}{" "}
                                  {r.quantityNeeded === 1 ? "collaborator" : "collaborators"} assigned
                                </p>
                              </div>
                              <span
                                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                                  isRoleOpen
                                    ? "bg-[#203B35] text-[#FAF8F3] border-[#203B35]"
                                    : "bg-stone-200 text-stone-700 border-stone-300"
                                }`}
                              >
                                {isRoleOpen ? (
                                  <>
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#9DB5A5] animate-pulse" />
                                    <span>Open</span>
                                  </>
                                ) : (
                                  <span>Filled</span>
                                )}
                              </span>
                            </div>

                            {(r.responsibilities || r.description) && (
                              <p className="text-[13px] leading-relaxed text-[#282B2A]/85">
                                {r.responsibilities || r.description}
                              </p>
                            )}

                            {r.skills && r.skills.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                                  Relevant skills
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {r.skills.map((skill, sIdx) => (
                                    <span
                                      key={sIdx}
                                      className="rounded-full bg-[#FAF8F3] px-2.5 py-0.5 text-[11px] font-medium text-[#5D635F] border border-[#203B35]/10"
                                    >
                                      {skill}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Apply for this Role button appears ONLY for Open roles and non-owners */}
                            {isRoleOpen && !isOwner && (
                              <div className="pt-2 flex justify-end">
                                <button
                                  type="button"
                                  disabled={isViewerAcceptedParticipant}
                                  aria-disabled={isViewerAcceptedParticipant}
                                  onClick={() => {
                                    if (!isViewerAcceptedParticipant) {
                                      handleOpenApply(r);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                                    isViewerAcceptedParticipant
                                      ? "bg-stone-200 text-stone-500 border border-stone-300 cursor-not-allowed opacity-80"
                                      : "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26] shadow-xs"
                                  }`}
                                >
                                  {isViewerAcceptedParticipant ? (
                                    <>
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      <span>Already Collaborating</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3.5 w-3.5" />
                                      <span>Apply for this Role</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ======================================================== */}
                {/* 2. COMPLETED: COLLABORATORS & CREDITS + CREATIVE OUTCOME */}
                {/* ======================================================== */}
                {isCompleted && (
                  <>
                    {/* Collaborators & Credits */}
                    <div className="space-y-4 pt-4 border-t border-[#203B35]/10">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-[#203B35]" />
                          <h3 className="font-serif text-base font-semibold text-[#203B35]">
                            Collaborators & Credits
                          </h3>
                        </div>
                        <span className="font-mono text-xs text-[#5D635F]">
                          {totalContributorsCount}{" "}
                          {totalContributorsCount === 1 ? "Creator" : "Creators"} Credited
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Concept Lead / Owner */}
                        <div className="flex items-center gap-3 rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] p-3">
                          <CreatorAvatar
                            initials={idea.owner.displayName?.slice(0, 2).toUpperCase() || "CR"}
                            name={idea.owner.displayName}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/profile/${idea.owner.username}`}
                              className="font-serif text-sm font-semibold text-[#203B35] hover:underline block truncate"
                            >
                              {idea.owner.displayName}
                            </Link>
                            <p className="font-mono text-[11px] text-[#5D635F]">
                              @{idea.owner.username}
                            </p>
                            <span className="inline-block mt-0.5 rounded-full bg-[#203B35] px-2 py-0.5 text-[10px] font-medium text-[#FAF8F3]">
                              Concept Lead
                            </span>
                          </div>
                        </div>

                        {/* Accepted Collaborators from IdeaParticipant */}
                        {idea.participants && idea.participants.length > 0 ? (
                          idea.participants.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center gap-3 rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] p-3"
                            >
                              <CreatorAvatar
                                initials={p.user.displayName?.slice(0, 2).toUpperCase() || "CR"}
                                name={p.user.displayName}
                                size="md"
                              />
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/profile/${p.user.username}`}
                                  className="font-serif text-sm font-semibold text-[#203B35] hover:underline block truncate"
                                >
                                  {p.user.displayName}
                                </Link>
                                <p className="font-mono text-[11px] text-[#5D635F]">
                                  @{p.user.username}
                                </p>
                                <span className="inline-block mt-0.5 rounded-full bg-[#9DB5A5]/30 border border-[#9DB5A5]/50 px-2 py-0.5 text-[10px] font-medium text-[#203B35]">
                                  {p.roleTitle}
                                </span>
                              </div>
                            </div>
                          ))
                        ) : null}
                      </div>
                    </div>

                    {/* Creative Outcome */}
                    <div className="space-y-2 pt-4 border-t border-[#203B35]/10">
                      <h3 className="font-serif text-base font-semibold text-[#203B35]">
                        Creative Outcome
                      </h3>
                      <p className="text-[13.5px] leading-relaxed text-[#282B2A]/85 whitespace-pre-line">
                        {idea.creativeOutcome ||
                          idea.objectives ||
                          "This creative collaboration has reached completion. The team successfully brought the concept to life following the initial vision and creative milestones."}
                      </p>
                    </div>

                    {/* Final Work & References */}
                    {idea.supportingMedia && idea.supportingMedia.length > 0 && (
                      <div className="space-y-3 pt-4 border-t border-[#203B35]/10">
                        <h3 className="font-serif text-base font-semibold text-[#203B35]">
                          Final Work & References
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {idea.supportingMedia.map((mediaUrl, mIdx) => (
                            <a
                              key={mIdx}
                              href={mediaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#203B35]/15 bg-[#EFECE2] block"
                            >
                              <img
                                src={mediaUrl}
                                alt={`Final work asset ${mIdx + 1}`}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              <span className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                <ExternalLink className="h-5 w-5" />
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* ======================================================== */}
                {/* 3. RECRUITING & DRAFT: LOOKING FOR COLLABORATORS          */}
                {/* ======================================================== */}
                {!isInProgress && !isCompleted && (
                  <div className="space-y-4 pt-4 border-t border-[#203B35]/10">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-base font-semibold text-[#203B35]">
                        Looking for Collaborators ({displayRoles.length}{" "}
                        {displayRoles.length === 1 ? "Role" : "Roles"})
                      </h3>
                    </div>

                    <div className="space-y-4">
                      {displayRoles.map((r) => {
                        const {
                          accepted,
                          isFilled: isRoleFilled,
                          isViewerAcceptedForRole,
                        } = getRoleAvailability(r, idea.participants, currentUserId);
                        const isApplyDisabled = isRoleFilled || isViewerAcceptedParticipant;

                        return (
                        <div
                          key={r.id}
                          className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4 sm:p-5 space-y-3.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="font-serif text-[16px] font-semibold text-[#203B35]">
                                {r.title}
                              </h4>
                              <p className="text-[12px] text-[#5D635F] mt-0.5">
                                {accepted > 0
                                  ? `${accepted} of ${r.quantityNeeded} ${
                                      r.quantityNeeded === 1 ? "person" : "people"
                                    } accepted`
                                  : `${r.quantityNeeded} ${
                                      r.quantityNeeded === 1 ? "person" : "people"
                                    } needed`}
                              </p>
                            </div>
                            {!isOwner && isRecruiting && (
                              <button
                                type="button"
                                disabled={isApplyDisabled}
                                aria-disabled={isApplyDisabled}
                                onClick={() => {
                                  if (!isApplyDisabled) {
                                    handleOpenApply(r);
                                  }
                                }}
                                title={
                                  isViewerAcceptedForRole
                                    ? "Your application for this role was already accepted"
                                    : isRoleFilled
                                    ? "This role is already filled by the required number of accepted applicants"
                                    : isViewerAcceptedParticipant
                                    ? "You are already an accepted collaborator on this idea"
                                    : `Apply for ${r.title}`
                                }
                                className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  isApplyDisabled
                                    ? "bg-stone-200 text-stone-500 border border-stone-300 cursor-not-allowed opacity-80"
                                    : "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26] shadow-xs"
                                }`}
                              >
                                {isViewerAcceptedForRole ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>Accepted</span>
                                  </>
                                ) : isRoleFilled ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>Role Filled</span>
                                  </>
                                ) : (
                                  <>
                                    <Send className="h-3 w-3" />
                                    <span>Apply</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {(r.responsibilities || r.description) && (
                            <p className="text-[13px] leading-relaxed text-[#282B2A]/85">
                              {r.responsibilities || r.description}
                            </p>
                          )}

                          <div className="space-y-1">
                            <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                              Proposed compensation
                            </span>
                            <p className="font-mono text-[13px] font-medium text-[#203B35]">
                              {formatRoleCompensation(r)}
                            </p>
                          </div>

                          {r.skills && r.skills.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                                Required skills
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {r.skills.map((skill, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className="rounded-full bg-[#FAF8F3] px-2.5 py-0.5 text-[11px] font-medium text-[#5D635F] border border-[#203B35]/10"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Participation Guidelines (if present and not completed) */}
                {!isCompleted && idea.guidelines && (
                  <div className="space-y-2 pt-4 border-t border-[#203B35]/10">
                    <h3 className="font-serif text-base font-semibold text-[#203B35]">
                      Participation Expectations & Guidelines
                    </h3>
                    <p className="text-[13px] leading-relaxed text-[#282B2A]/80 whitespace-pre-line">
                      {idea.guidelines}
                    </p>
                  </div>
                )}

                {/* Platform Boundary Notice (FIN-004) */}
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-900 leading-relaxed space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="h-4 w-4 text-amber-700" />
                    <span>CreativeSpace Collaboration Terms</span>
                  </div>
                  <p>
                    All financial terms and production arrangements are agreed upon and settled
                    directly between collaborators externally. CreativeSpace facilitates discovery,
                    applications, and communication, and does not process payments or escrow funds.
                  </p>
                </div>
              </div>

              {/* Right Column (Sidebar Action & Metadata) - Span 5 on desktop */}
              <div className="lg:col-span-5 space-y-5">
                {/* Primary CTA Box */}
                <div className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-5 space-y-4 shadow-xs">
                  {/* 1. IN PROGRESS SIDEBAR BOX */}
                  {isInProgress && (
                    <div className="rounded-xl bg-[#FAF8F3] p-3.5 border border-[#203B35]/10 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#203B35]">
                        <Users className="h-3.5 w-3.5" />
                        <span>Collaboration Underway</span>
                      </div>
                      <p className="font-mono text-sm font-medium text-[#203B35]">
                        {acceptedCollaboratorsCount}{" "}
                        {acceptedCollaboratorsCount === 1 ? "Active Collaborator" : "Active Collaborators"}
                      </p>
                      <p className="text-[11.5px] text-[#5D635F] leading-relaxed">
                        {openRolesCount > 0
                          ? `Collaboration is underway. Recruitment is open only for ${openRolesCount} remaining ${openRolesCount === 1 ? "role" : "roles"}.`
                          : "Collaboration is underway. All creative roles are currently filled."}
                      </p>
                    </div>
                  )}

                  {/* 2. COMPLETED SIDEBAR BOX */}
                  {isCompleted && (
                    <div className="rounded-xl bg-[#9DB5A5]/20 p-3.5 border border-[#9DB5A5]/40 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#203B35]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#203B35]" />
                        <span>Collaboration Concluded</span>
                      </div>
                      <p className="font-mono text-sm font-semibold text-[#203B35]">
                        {totalContributorsCount}{" "}
                        {totalContributorsCount === 1 ? "Creator Credited" : "Creators Credited"}
                      </p>
                      <p className="text-[11.5px] text-[#5D635F] leading-relaxed">
                        This creative collaboration has finished. All objectives have been completed
                        and applications are closed.
                      </p>
                    </div>
                  )}

                  {/* 3. RECRUITING SIDEBAR BOX (With proposed compensation) */}
                  {!isInProgress && !isCompleted && (
                    <div className="rounded-xl bg-[#FAF8F3] p-3.5 border border-[#203B35]/10 space-y-1">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                        Proposed Compensation
                      </span>
                      <p className="font-serif text-[1.25rem] text-[#203B35]">
                        {formatIdeaOverallCompensation(displayRoles, idea.compensationSummary)}
                      </p>
                      <p className="text-[11px] text-[#5D635F]">
                        Settled externally upon mutual agreement.
                      </p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="space-y-2 pt-1">
                    {isOwner ? (
                      <Link
                        href={`/ideas/${idea.id}`}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#203B35] px-4 py-2.5 text-xs font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm"
                      >
                        <span>Manage Idea Workspace</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    ) : isInProgress ? (
                      openRolesCount > 0 ? (
                        <button
                          type="button"
                          disabled={isViewerAcceptedParticipant}
                          aria-disabled={isViewerAcceptedParticipant}
                          onClick={() => {
                            if (!isViewerAcceptedParticipant) {
                              handleOpenApply();
                            }
                          }}
                          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                            isViewerAcceptedParticipant
                              ? "bg-stone-200 text-stone-500 border border-stone-300 cursor-not-allowed opacity-80"
                              : "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26] shadow-md hover:shadow-lg"
                          }`}
                        >
                          {isViewerAcceptedParticipant ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Already Collaborating</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-4 w-4" />
                              <span>Apply for Open Role</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <div className="rounded-xl bg-[#FAF8F3] p-3 text-center text-xs text-[#5D635F] border border-[#203B35]/10">
                          All creative roles are filled. Recruitment is currently closed.
                        </div>
                      )
                    ) : isCompleted ? (
                      <div className="rounded-xl bg-[#FAF8F3] p-3 text-center text-xs text-[#5D635F] border border-[#203B35]/10">
                        This collaboration has concluded successfully. Applications are closed.
                      </div>
                    ) : isRecruiting ? (
                      (() => {
                        const isSidebarApplyDisabled =
                          openRolesCount === 0 || isViewerAcceptedParticipant;
                        return (
                          <button
                            type="button"
                            disabled={isSidebarApplyDisabled}
                            aria-disabled={isSidebarApplyDisabled}
                            onClick={() => {
                              if (!isSidebarApplyDisabled) {
                                handleOpenApply();
                              }
                            }}
                            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                              isSidebarApplyDisabled
                                ? "bg-stone-200 text-stone-500 border border-stone-300 cursor-not-allowed opacity-80"
                                : "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26] shadow-md hover:shadow-lg"
                            }`}
                          >
                            {isViewerAcceptedParticipant ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" />
                                <span>Already Collaborating</span>
                              </>
                            ) : openRolesCount === 0 ? (
                              <>
                                <CheckCircle2 className="h-4 w-4" />
                                <span>All Roles Filled</span>
                              </>
                            ) : (
                              <>
                                <Send className="h-4 w-4" />
                                <span>Apply to Collaborate</span>
                              </>
                            )}
                          </button>
                        );
                      })()
                    ) : (
                      <div className="rounded-xl bg-[#FAF8F3] p-3 text-center text-xs text-[#5D635F] border border-[#203B35]/10">
                        This creative idea is currently {idea.status.toLowerCase()} and is not
                        accepting applications.
                      </div>
                    )}
                  </div>
                </div>

                {/* Idea Owner Card */}
                <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-5 space-y-3.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                    Idea Concept Lead
                  </span>

                  <div className="flex items-center gap-3">
                    <CreatorAvatar
                      initials={idea.owner.displayName?.slice(0, 2).toUpperCase() || "CR"}
                      name={idea.owner.displayName}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/profile/${idea.owner.username}`}
                        className="font-serif text-[1.1rem] font-semibold text-[#203B35] hover:underline block truncate"
                      >
                        {idea.owner.displayName}
                      </Link>
                      <p className="font-mono text-xs text-[#5D635F]">
                        @{idea.owner.username}
                      </p>
                    </div>
                  </div>

                  {idea.owner.bio && (
                    <p className="text-xs text-[#282B2A]/80 line-clamp-3 leading-relaxed">
                      {idea.owner.bio}
                    </p>
                  )}

                  {idea.owner.disciplines && idea.owner.disciplines.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {idea.owner.disciplines.map((d, i) => (
                        <span
                          key={i}
                          className="rounded-full bg-[#F6F3EB] px-2.5 py-0.5 text-[10.5px] text-[#5D635F] border border-[#203B35]/10"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Link
                      href={`/profile/${idea.owner.username}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#203B35] hover:underline"
                    >
                      <span>View full creator profile</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                    {perspective === "visitor" && !isOwner && (
                      <ReportCreatorButton
                        creatorId={idea.owner.id !== "owner-id" ? idea.owner.id : undefined}
                        creatorUsername={idea.owner.username}
                        creatorDisplayName={idea.owner.displayName}
                        sourceContext={`Idea card: ${idea.title}`}
                        variant="pill"
                        className="!min-h-[34px] !px-3 !py-1.5 !text-[12px]"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Embedded Application Modal */}
      {applyModalOpen && (
        <ApplyIdeaModal
          isOpen={applyModalOpen}
          ideaId={idea.id}
          ideaTitle={idea.title}
          role={selectedRoleForApply}
          roles={openRoles}
          initialRoleId={selectedRoleForApply?.id}
          onClose={() => setApplyModalOpen(false)}
          onSuccess={handleApplySuccess}
        />
      )}
    </>,
    document.body
  );
}
