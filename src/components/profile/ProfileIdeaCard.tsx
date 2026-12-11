"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Box,
  Camera,
  CheckCircle2,
  Film,
  Music,
  Palette,
  Scissors,
  Sparkles,
  Users,
} from "lucide-react";
import { resolveSafeCardMediaUrl } from "./ProfileProjectCard";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";

export interface ProfileDisplayIdeaRole {
  id: string;
  title: string;
  description?: string | null;
  responsibilities?: string | null;
  skills: string[];
  quantityNeeded: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | null;
  compensationCurrency: string;
  compensationRateType: "PerPerson" | "Total";
  acceptedCount?: number;
  isOpen?: boolean;
}

export interface ProfileDisplayIdeaParticipant {
  id: string;
  roleId: string;
  roleTitle: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    disciplines?: string[];
  };
  joinedAt?: string;
}

export interface ProfileDisplayIdeaCreator {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  disciplines?: string[];
}

export interface ProfileDisplayIdea {
  id: string;
  title: string;
  description: string;
  category: string;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  objectives?: string | null;
  guidelines?: string | null;
  coverImage?: string | null;
  supportingMedia?: string[];
  roles: ProfileDisplayIdeaRole[];
  owner: ProfileDisplayIdeaCreator;
  compensationSummary?: string | null;
  activeParticipantsCount?: number;
  participants?: ProfileDisplayIdeaParticipant[];
  completedAt?: string | null;
  creativeOutcome?: string | null;
  updatedAt: string;
  createdAt: string;
}

interface ProfileIdeaCardProps {
  idea: ProfileDisplayIdea;
  onSelectIdea: (idea: ProfileDisplayIdea) => void;
  creatorFallback?: {
    id?: string;
    username?: string;
    displayName?: string;
  };
  canReport?: boolean;
}

export function formatDisplayDate(dateInput: string | Date | undefined): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    return String(dateInput);
  }
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDetailedDate(dateInput: string | Date | undefined): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    return String(dateInput);
  }
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function hasDistinctUpdate(createdAt: string | Date, updatedAt: string | Date): boolean {
  if (!createdAt || !updatedAt) return false;
  const c = new Date(createdAt).getTime();
  const u = new Date(updatedAt).getTime();
  if (isNaN(c) || isNaN(u)) return false;
  return u - c > 60000;
}

export function getStatusBadge(status: ProfileDisplayIdea["status"]) {
  switch (status) {
    case "Recruiting":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] text-[#F6F3EB] px-2.5 py-1 text-[10.5px] font-medium shadow-sm border border-[#203B35]/20">
          <span className="h-1.5 w-1.5 rounded-full bg-[#9DB5A5] animate-pulse" />
          <span>Recruiting</span>
        </span>
      );
    case "InProgress":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#C8BDE0]/40 text-[#203B35] px-2.5 py-1 text-[10.5px] font-medium border border-[#C8BDE0]/60">
          In Progress
        </span>
      );
    case "Completed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#9DB5A5]/30 text-[#203B35] px-2.5 py-1 text-[10.5px] font-medium border border-[#9DB5A5]/40">
          Completed
        </span>
      );
    case "Draft":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 text-stone-700 px-2.5 py-1 text-[10.5px] font-medium border border-stone-300">
          Draft
        </span>
      );
    case "Archived":
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 text-stone-600 px-2.5 py-1 text-[10.5px] font-medium border border-stone-200">
          Archived
        </span>
      );
  }
}

export function formatCompensationSummary(
  roles: ProfileDisplayIdeaRole[],
  explicitSummary?: string | null
): string | null {
  if (explicitSummary) {
    if (explicitSummary.toLowerCase().includes("unpaid")) {
      return "Unpaid";
    }
    if (explicitSummary.toLowerCase().includes("negotiable")) {
      return "Negotiable";
    }
    return explicitSummary;
  }
  if (!roles || roles.length === 0) return null;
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
  const negotiableRoles = roles.filter((r) => r.compensationType === "Negotiable");
  if (negotiableRoles.length > 0) return "Negotiable";
  const unpaidRoles = roles.filter((r) => r.compensationType === "Unpaid");
  if (unpaidRoles.length > 0) return "Unpaid";
  return null;
}

function getCategoryVisual(category: string) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("photo") || cat.includes("camera") || cat.includes("portrait")) {
    return {
      icon: Camera,
      gradient: "from-[#1B332E] via-[#203B35] to-[#162A26]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="38" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
          <circle cx="50" cy="50" r="26" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="50" cy="50" r="14" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
          <path d="M50 8 V20 M50 80 V92 M8 50 H20 M80 50 H92" stroke="currentColor" strokeWidth="1" />
        </svg>
      ),
      label: category || "Photography",
    };
  }
  if (cat.includes("film") || cat.includes("video") || cat.includes("cinema") || cat.includes("direct")) {
    return {
      icon: Film,
      gradient: "from-[#233530] via-[#1B2F2A] to-[#13221E]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <rect x="15" y="20" width="70" height="60" rx="4" stroke="currentColor" strokeWidth="1.5" />
          <line x1="15" y1="35" x2="85" y2="35" stroke="currentColor" strokeWidth="1" />
          <line x1="15" y1="65" x2="85" y2="65" stroke="currentColor" strokeWidth="1" />
          <circle cx="28" cy="27" r="3" fill="currentColor" />
          <circle cx="50" cy="27" r="3" fill="currentColor" />
          <circle cx="72" cy="27" r="3" fill="currentColor" />
          <circle cx="28" cy="73" r="3" fill="currentColor" />
          <circle cx="50" cy="73" r="3" fill="currentColor" />
          <circle cx="72" cy="73" r="3" fill="currentColor" />
        </svg>
      ),
      label: category || "Filmmaking",
    };
  }
  if (cat.includes("music") || cat.includes("audio") || cat.includes("sound")) {
    return {
      icon: Music,
      gradient: "from-[#243438] via-[#1E2E32] to-[#152327]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <line x1="20" y1="50" x2="20" y2="50" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="32" y1="35" x2="32" y2="65" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="44" y1="20" x2="44" y2="80" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="30" x2="56" y2="70" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="68" y1="40" x2="68" y2="60" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="80" y1="48" x2="80" y2="52" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ),
      label: category || "Music & Sound",
    };
  }
  if (cat.includes("writ") || cat.includes("story") || cat.includes("screenplay") || cat.includes("literat")) {
    return {
      icon: BookOpen,
      gradient: "from-[#283832] via-[#20312B] to-[#172520]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <line x1="25" y1="25" x2="75" y2="25" stroke="currentColor" strokeWidth="1.5" />
          <line x1="25" y1="38" x2="75" y2="38" stroke="currentColor" strokeWidth="1.5" />
          <line x1="25" y1="51" x2="75" y2="51" stroke="currentColor" strokeWidth="1.5" />
          <line x1="25" y1="64" x2="60" y2="64" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      ),
      label: category || "Writing & Story",
    };
  }
  if (cat.includes("3d") || cat.includes("animat") || cat.includes("motion") || cat.includes("vfx")) {
    return {
      icon: Box,
      gradient: "from-[#22353A] via-[#1B2C30] to-[#142327]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <path d="M50 20 L80 35 L50 50 L20 35 Z" stroke="currentColor" strokeWidth="1.5" />
          <path d="M20 35 V65 L50 80 V50 Z" stroke="currentColor" strokeWidth="1.5" />
          <path d="M80 35 V65 L50 80" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      ),
      label: category || "3D & Motion",
    };
  }
  if (cat.includes("design") || cat.includes("art") || cat.includes("illustrat")) {
    return {
      icon: Palette,
      gradient: "from-[#1F3933] via-[#1A2E29] to-[#12221E]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="32" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="38" cy="42" r="4" fill="currentColor" />
          <circle cx="62" cy="42" r="4" fill="currentColor" />
          <circle cx="42" cy="62" r="4" fill="currentColor" />
          <circle cx="58" cy="62" r="4" fill="currentColor" />
        </svg>
      ),
      label: category || "Design & Art",
    };
  }
  if (cat.includes("fashion") || cat.includes("costume") || cat.includes("textile")) {
    return {
      icon: Scissors,
      gradient: "from-[#2A3430] via-[#1E2925] to-[#16201C]",
      pattern: (
        <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
          <circle cx="35" cy="65" r="12" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="65" cy="65" r="12" stroke="currentColor" strokeWidth="1.5" />
          <line x1="42" y1="56" x2="68" y2="24" stroke="currentColor" strokeWidth="1.5" />
          <line x1="58" y1="56" x2="32" y2="24" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      ),
      label: category || "Fashion & Styling",
    };
  }
  return {
    icon: Sparkles,
    gradient: "from-[#1D3631] via-[#203B35] to-[#162A26]",
    pattern: (
      <svg className="absolute inset-0 h-full w-full opacity-10" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="36" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
        <circle cx="50" cy="50" r="22" stroke="currentColor" strokeWidth="1.2" />
        <path d="M50 14 L50 86 M14 50 L86 50" stroke="currentColor" strokeWidth="0.8" strokeDasharray="3 3" />
      </svg>
    ),
    label: category || "Creative Idea",
  };
}

export function CategoryIdeaPlaceholder({ category }: { category: string }) {
  const visual = getCategoryVisual(category);
  const Icon = visual.icon;

  return (
    <div className={`relative flex h-full w-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br ${visual.gradient} text-[#FAF8F3] overflow-hidden select-none`}>
      {visual.pattern}
      <div className="relative z-10 mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-[#FAF8F3]/25 bg-[#FAF8F3]/10 backdrop-blur-xs shadow-md">
        <Icon className="h-5 w-5 text-[#FAF8F3]" />
      </div>
      <p className="relative z-10 font-mono text-[11px] uppercase tracking-[0.18em] text-[#FAF8F3]/90">
        {category || visual.label}
      </p>
    </div>
  );
}

export function ProfileIdeaCard({
  idea,
  onSelectIdea,
  creatorFallback,
  canReport = false,
}: ProfileIdeaCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const safeCoverUrl = resolveSafeCardMediaUrl(idea.coverImage);

  useEffect(() => {
    setImageFailed(false);
  }, [safeCoverUrl]);

  const isInProgress = idea.status === "InProgress";
  const isCompleted = idea.status === "Completed";

  const visibleRoles = idea.roles.slice(0, 3);
  const remainingRolesCount = Math.max(0, idea.roles.length - 3);

  // Accepted collaborators and open roles count calculation
  const acceptedCollaboratorsCount =
    idea.activeParticipantsCount ?? (idea.participants?.length ?? 0);

  const openRolesCount = idea.roles.filter((r) => {
    if (r.isOpen !== undefined) return r.isOpen;
    const accepted = r.acceptedCount ?? 0;
    return accepted < r.quantityNeeded;
  }).length;

  // Compensation text (ONLY shown for Recruiting or Draft, NEVER for InProgress or Completed)
  const showCompensation = !isInProgress && !isCompleted;
  const compensationText = showCompensation
    ? formatCompensationSummary(idea.roles, idea.compensationSummary)
    : null;

  // Date representation
  const isUpdated = hasDistinctUpdate(idea.createdAt, idea.updatedAt);
  let publicDateText = isUpdated
    ? `Updated ${formatDisplayDate(idea.updatedAt)}`
    : `Posted ${formatDisplayDate(idea.createdAt)}`;

  if (isCompleted) {
    publicDateText = `Completed ${formatDisplayDate(idea.completedAt || idea.updatedAt)}`;
  }

  // Total contributors count for completed view (owner + active participants)
  const totalContributorsCount =
    idea.participants && idea.participants.length > 0
      ? idea.participants.length + 1
      : acceptedCollaboratorsCount > 0
      ? acceptedCollaboratorsCount + 1
      : 1;

  return (
    <article className="group flex flex-col justify-between rounded-[16px] border border-[#203B35]/15 bg-[#FAF8F3] p-3.5 transition-all duration-300 hover:border-[#203B35]/30 hover:shadow-[0_18px_42px_-26px_rgba(32,59,53,0.3)]">
      {/* Top Media Trigger */}
      <div>
        <button
          type="button"
          onClick={() => onSelectIdea(idea)}
          className="relative block aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#EFECE2] border border-[#203B35]/10 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
          aria-label={`Open concept details for ${idea.title}`}
        >
          {safeCoverUrl && !imageFailed ? (
            <img
              src={safeCoverUrl}
              alt={idea.title}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
            />
          ) : (
            <CategoryIdeaPlaceholder category={idea.category} />
          )}

          {/* Category Tag (Top Left) */}
          <span className="absolute top-2.5 left-2.5 rounded-full bg-[#FAF8F3]/95 backdrop-blur-sm px-2.5 py-1 text-[10.5px] font-medium text-[#203B35] border border-[#203B35]/10 shadow-xs z-10">
            {idea.category}
          </span>

          {/* Status Badge (Top Right) */}
          <div className="absolute top-2.5 right-2.5 z-10">
            {getStatusBadge(idea.status)}
          </div>

          {/* Idea Badge (Bottom Left) */}
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F3]/95 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-medium text-[#203B35] border border-[#203B35]/10 shadow-xs">
              <Sparkles className="h-3 w-3 text-[#9DB5A5]" />
              <span>Idea</span>
            </span>
          </div>

          {/* Arrow Flyout (Bottom Right) */}
          <span
            className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#203B35]/90 text-[#F6F3EB] opacity-0 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0 z-10"
            aria-hidden="true"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </button>

        {/* Content Details */}
        <div className="mt-3.5 px-0.5 space-y-2">
          {/* Title */}
          <button
            type="button"
            onClick={() => onSelectIdea(idea)}
            className="text-left font-serif text-[1.3rem] leading-[1.2] text-[#203B35] group-hover:text-[#162A26] transition-colors focus:outline-none line-clamp-2"
          >
            {idea.title}
          </button>

          {/* Description Excerpt */}
          <p className="line-clamp-2 text-[12.5px] leading-relaxed text-[#282B2A]/80">
            {idea.description}
          </p>

          {/* 1. IN PROGRESS CARD VARIANT */}
          {isInProgress && (
            <div className="pt-2.5 border-t border-[#203B35]/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#5D635F]">
                <div className="flex items-center gap-1">
                  <Users className="h-3 w-3 text-[#203B35]/70" />
                  <span>Collaboration Roles</span>
                </div>
              </div>

              {/* Short list of role names */}
              {idea.roles && idea.roles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleRoles.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center rounded-full bg-[#F6F3EB] border border-[#203B35]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]"
                    >
                      {r.title}
                    </span>
                  ))}
                  {remainingRolesCount > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#FAF8F3] border border-[#203B35]/15 px-2 py-0.5 text-[10.5px] text-[#5D635F]">
                      +{remainingRolesCount} more
                    </span>
                  )}
                </div>
              )}

              {/* Number of accepted collaborators and open roles count */}
              <div className="rounded-lg bg-[#F6F3EB]/90 px-2.5 py-1.5 border border-[#203B35]/10 flex items-center justify-between text-xs">
                <span className="text-[#5D635F] text-[11px]">Team status:</span>
                <span className="font-mono text-[11px] font-medium text-[#203B35]">
                  {openRolesCount === 0
                    ? `${acceptedCollaboratorsCount} ${acceptedCollaboratorsCount === 1 ? "collaborator" : "collaborators"} · All roles filled`
                    : `${acceptedCollaboratorsCount} ${acceptedCollaboratorsCount === 1 ? "collaborator" : "collaborators"} · ${openRolesCount} ${openRolesCount === 1 ? "role open" : "roles open"}`}
                </span>
              </div>
            </div>
          )}

          {/* 2. COMPLETED CARD VARIANT */}
          {isCompleted && (
            <div className="pt-2.5 border-t border-[#203B35]/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#5D635F]">
                <div className="flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-[#203B35]/80" />
                  <span>Collaborators & Roles</span>
                </div>
              </div>

              {/* List of role names / contributions */}
              {idea.roles && idea.roles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleRoles.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center rounded-full bg-[#9DB5A5]/20 border border-[#9DB5A5]/40 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]"
                    >
                      {r.title}
                    </span>
                  ))}
                  {remainingRolesCount > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#FAF8F3] border border-[#203B35]/15 px-2 py-0.5 text-[10.5px] text-[#5D635F]">
                      +{remainingRolesCount} more
                    </span>
                  )}
                </div>
              )}

              {/* Contributor total metric */}
              <div className="rounded-lg bg-[#9DB5A5]/15 px-2.5 py-1.5 border border-[#9DB5A5]/30 flex items-center justify-between text-xs">
                <span className="text-[#203B35]/80 text-[11px]">Total contributors:</span>
                <span className="font-mono text-[11px] font-semibold text-[#203B35]">
                  {totalContributorsCount} {totalContributorsCount === 1 ? "contributor" : "contributors"}
                </span>
              </div>
            </div>
          )}

          {/* 3. RECRUITING & DEFAULT CARD VARIANT */}
          {!isInProgress && !isCompleted && (
            <>
              {idea.roles && idea.roles.length > 0 && (
                <div className="pt-2.5 border-t border-[#203B35]/10 space-y-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-[#5D635F]">
                    <Users className="h-3 w-3 text-[#203B35]/70" />
                    <span>Looking for collaborators:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleRoles.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center rounded-full bg-[#F6F3EB] border border-[#203B35]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]"
                      >
                        {r.title}
                      </span>
                    ))}
                    {remainingRolesCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-[#FAF8F3] border border-[#203B35]/15 px-2 py-0.5 text-[10.5px] text-[#5D635F]">
                        +{remainingRolesCount} more
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Proposed Compensation Summary */}
              {compensationText && (
                <div className="mt-2 flex items-center justify-between rounded-lg bg-[#F6F3EB]/90 px-2.5 py-1.5 border border-[#203B35]/10 text-xs">
                  <span className="text-[#5D635F] text-[11px]">Proposed compensation:</span>
                  <span className="font-mono font-medium text-[#203B35]">
                    {compensationText}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Footer Info & Modal Trigger */}
      <div className="mt-3.5 pt-2.5 border-t border-[#203B35]/10 flex items-center justify-between gap-2 text-[11px] text-[#5D635F]">
        <span className="font-mono truncate">{publicDateText}</span>
        <div className="flex items-center gap-2 shrink-0">
          {canReport && (
            <ReportCreatorButton
              creatorId={
                idea.owner?.id && idea.owner.id !== "owner-id"
                  ? idea.owner.id
                  : creatorFallback?.id
              }
              creatorUsername={idea.owner?.username || creatorFallback?.username}
              creatorDisplayName={idea.owner?.displayName || creatorFallback?.displayName}
              sourceContext={`Idea card: ${idea.title}`}
            />
          )}
          <button
            type="button"
            onClick={() => onSelectIdea(idea)}
            className="inline-flex items-center gap-1 font-medium text-[#203B35] hover:underline"
          >
            <span>View Idea</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </article>
  );
}
