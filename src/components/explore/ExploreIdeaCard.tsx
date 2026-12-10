"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Lightbulb, Users, Sparkles, Coins } from "lucide-react";
import { FeedAvatar } from "@/components/ui/FeedAvatar";
import { deriveInitials } from "@/data/mockProfiles";
import { sanitizeExploreImageUrl, type ExploreIdeaItem } from "./exploreTypes";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";

interface ExploreIdeaCardProps {
  idea: ExploreIdeaItem;
}

export function getExploreIdeaStatusStyle(status: string): {
  pillClass: string;
  dotClass: string;
} {
  switch (status.toLowerCase()) {
    case "recruiting":
      return {
        pillClass: "bg-[#9DB5A5]/25 text-[#203B35] border-[#9DB5A5]/55",
        dotClass: "bg-[#4E9F76]",
      };
    case "inprogress":
    case "in progress":
      return {
        pillClass: "bg-[#C8BDE0]/30 text-[#203B35] border-[#C8BDE0]/60",
        dotClass: "bg-[#203B35]",
      };
    case "completed":
      return {
        pillClass: "bg-[#203B35] text-[#F6F3EB] border-[#203B35]",
        dotClass: "bg-[#9DB5A5]",
      };
    default:
      return {
        pillClass: "bg-[#FAF8F3] text-[#5D635F] border-[#203B35]/20",
        dotClass: "bg-[#5D635F]",
      };
  }
}

export function ExploreIdeaCard({ idea }: ExploreIdeaCardProps) {
  const trackPromoClick = () => {
    if (!idea.promotionId) return;
    fetch(`/api/promotions/${encodeURIComponent(idea.promotionId)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metric: "click" }),
    }).catch(() => {});
  };
  const [imageError, setImageError] = useState(false);
  const safeCoverUrl = !imageError ? sanitizeExploreImageUrl(idea.coverUrl) : null;
  const ideaDetailHref = `/ideas/${encodeURIComponent(idea.id)}`;
  const creatorHref = `/profile/${encodeURIComponent(idea.creator.username)}`;
  const initials = deriveInitials(idea.creator.displayName || idea.creator.username);
  const statusStyle = getExploreIdeaStatusStyle(idea.status);

  const openRolesCount =
    idea.openRolesCount ??
    idea.roles?.filter((r) => (r.acceptedCount ?? 0) < r.quantityNeeded).length ??
    idea.roles?.length ??
    0;

  return (
    <article className={`group flex flex-col justify-between rounded-[16px] border p-3.5 transition-all duration-300 hover:shadow-[0_18px_42px_-26px_rgba(32,59,53,0.28)] ${idea.isPromoted ? "border-[#9DB5A5] bg-[#FAF8F3] ring-1 ring-[#9DB5A5]/45 hover:border-[#203B35]/40" : "border-[#203B35]/12 bg-[#FAF8F3] hover:border-[#203B35]/25"}`}>
      <div>
        {/* Cover Thumbnail / Concept Frame */}
        <Link
          href={ideaDetailHref}
          className="relative block aspect-[16/10] w-full overflow-hidden rounded-[10px] bg-[#EFECE2] border border-[#203B35]/10 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
          aria-label={`View idea ${idea.title} by ${idea.creator.displayName}`}
        >
          {safeCoverUrl ? (
            <Image
              src={safeCoverUrl}
              unoptimized={safeCoverUrl.startsWith("data:") || safeCoverUrl.startsWith("/api/")}
              alt={idea.coverAlt || idea.title}
              fill
              sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 32vw"
              onError={() => setImageError(true)}
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#FAF8F3] via-[#EFECE2] to-[#FAF8F3]">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#203B35]/15 bg-[#F6F3EB] text-[#203B35]/70">
                <Lightbulb className="h-5 w-5 text-[#9DB5A5]" />
              </div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5D635F]">
                Concept &amp; Collaboration
              </p>
            </div>
          )}

          {/* Promoted Badge */}
          {idea.isPromoted && (
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2.5 py-0.5 text-[10px] font-medium text-[#F6F3EB] shadow-sm">
              <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
              <span>{idea.promotionBadge || "Promoted"}</span>
            </span>
          )}

          {/* Top-Left Category Tag */}
          <span className="absolute top-2.5 left-2.5 rounded-full bg-[#F6F3EB]/95 backdrop-blur-sm px-2.5 py-1 text-[10.5px] font-medium text-[#203B35] border border-[#203B35]/10 shadow-sm">
            {idea.category}
          </span>

          {/* Top-Right Status / Roles Badge */}
          <span
            className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full border bg-[#FAF8F3]/95 backdrop-blur-sm px-2.5 py-1 text-[10.5px] font-medium shadow-sm ${statusStyle.pillClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dotClass}`} />
            <span>
              {idea.status === "Recruiting" && openRolesCount > 0
                ? `${openRolesCount} Open Role${openRolesCount > 1 ? "s" : ""}`
                : idea.status}
            </span>
          </span>

          {/* Subtle Hover Action Pill */}
          <div
            className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#203B35]/85 text-[#F6F3EB] opacity-0 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0"
            aria-hidden="true"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </Link>

        {/* Idea Details */}
        <div className="mt-3.5 px-0.5">
          <Link
            href={ideaDetailHref}
            className="block font-serif text-[1.35rem] leading-[1.2] text-[#203B35] group-hover:text-[#162A26] transition-colors line-clamp-1"
          >
            {idea.title}
          </Link>

          <p className="mt-2 text-[13px] leading-[1.6] text-[#282B2A]/80 line-clamp-2">
            {idea.description}
          </p>

          {/* Roles & Collaboration Needs */}
          {idea.roles && idea.roles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {idea.roles.slice(0, 2).map((role) => (
                <span
                  key={role.id}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F3] border border-[#203B35]/12 px-2.5 py-0.5 font-mono text-[10.5px] text-[#203B35]"
                >
                  <Users className="h-2.5 w-2.5 text-[#9DB5A5]" />
                  <span>{role.title}</span>
                </span>
              ))}
              {idea.roles.length > 2 && (
                <span className="inline-flex items-center rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[10.5px] text-[#5D635F]">
                  +{idea.roles.length - 2} more
                </span>
              )}
            </div>
          )}

          {/* Compensation summary if available */}
          {idea.compensationSummary && (
            <div className="mt-3 flex items-center gap-1.5 text-[12px] text-[#5D635F]">
              <Coins className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="font-mono font-medium text-[#203B35]">
                {idea.compensationSummary}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer: Creator info and CTA */}
      <div className="mt-4 pt-3.5 border-t border-[#203B35]/10 flex items-center justify-between gap-3 px-0.5">
        <Link
          href={creatorHref}
          className="flex items-center gap-2 group/creator focus:outline-none min-w-0"
        >
          <FeedAvatar
            avatarUrl={idea.creator.avatarUrl}
            name={idea.creator.displayName || idea.creator.username}
            initials={initials}
            tone="#203B35"
            accent="#9DB5A5"
            size="sm"
          />
          <div className="min-w-0">
            <span className="block text-[12.5px] font-medium text-[#203B35] truncate group-hover/creator:underline">
              {idea.creator.displayName || idea.creator.username}
            </span>
            <span className="block font-mono text-[11px] text-[#5D635F] truncate">
              @{idea.creator.username}
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <ReportCreatorButton
            creatorId={idea.creator.id}
            creatorUsername={idea.creator.username}
            creatorDisplayName={idea.creator.displayName || idea.creator.username}
            sourceContext={`Idea card: ${idea.title}`}
          />
          <Link
            href={ideaDetailHref}
            onClick={trackPromoClick}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#203B35] px-3 py-1.5 text-[12px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
          >
            <span>Explore</span>
            <ArrowUpRight className="h-3 w-3 text-[#9DB5A5]" />
          </Link>
        </div>
      </div>
    </article>
  );
}
