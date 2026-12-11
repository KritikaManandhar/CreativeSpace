"use client";

import React from "react";
import Link from "next/link";
import { Compass, RotateCcw, Sparkles, Users } from "lucide-react";
import { FeedAvatar } from "@/components/ui/FeedAvatar";
import { deriveInitials, type ProfileServiceItem } from "@/data/mockProfiles";
import {
  ProfileProjectCard,
  type ProfileDisplayProject,
} from "@/components/profile/ProfileProjectCard";
import {
  ProfileIdeaCard,
  type ProfileDisplayIdea,
} from "@/components/profile/ProfileIdeaCard";
import { ProfileServiceCard } from "@/components/profile/ProfileServiceCard";
import { ExploreCreatorCard } from "./ExploreCreatorCard";
import type { ExploreCreatorItem, ExploreFeedItem } from "./exploreTypes";

/* ========================================================================= */
/* 01. CREATORS SEARCH RAIL (SHOWN ABOVE GRID WHEN SEARCHING)                */
/* ========================================================================= */

interface CreatorsSearchRailProps {
  creators: ExploreCreatorItem[];
}

export function CreatorsSearchRail({ creators }: CreatorsSearchRailProps) {
  if (creators.length === 0) return null;

  return (
    <section
      aria-label="Matching creators"
      className="pb-6 mb-6 border-b border-[#203B35]/10"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="inline-flex items-center gap-2">
          <Users className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#203B35]">
            Creators
          </h2>
          <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[10.5px] text-[#203B35] tabular-nums">
            {creators.length}
          </span>
        </div>
      </div>

      <div className="flex items-stretch gap-3.5 overflow-x-auto pb-2 snap-x no-scrollbar">
        {creators.slice(0, 12).map((creator) => (
          <div
            key={creator.id}
            className="w-[275px] sm:w-[295px] shrink-0 snap-start flex [&>article]:w-full"
          >
            <ExploreCreatorCard creator={creator} />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ========================================================================= */
/* 02. CREATORS DIRECTORY GRID (DEDICATED CREATORS TAB)                      */
/* ========================================================================= */

interface CreatorsDiscoverySectionProps {
  creators: ExploreCreatorItem[];
  hasFiltersApplied: boolean;
  onResetFilters: () => void;
}

export function CreatorsDiscoverySection({
  creators,
  hasFiltersApplied,
  onResetFilters,
}: CreatorsDiscoverySectionProps) {
  return (
    <section
      id="explore-creators"
      aria-labelledby="heading-creators"
      className="py-6"
    >
      <div className="flex items-center justify-between gap-4 mb-5">
        <div>
          <h2
            id="heading-creators"
            className="font-serif text-[1.75rem] sm:text-[2.1rem] font-normal leading-[1.1] tracking-[-0.02em] text-[#203B35]"
          >
            Creators &amp; <span className="italic font-normal">Studios</span>
          </h2>
          <p className="mt-1 text-[13.5px] text-[#5D635F]">
            Independent makers, designers, and collaborators on CreativeSpace.
          </p>
        </div>

        <span className="rounded-full bg-[#FAF8F3] border border-[#203B35]/15 px-3 py-1 font-mono text-[11px] text-[#203B35] shrink-0">
          {creators.length} {creators.length === 1 ? "creator" : "creators"}
        </span>
      </div>

      {creators.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {creators.map((creator) => (
            <ExploreCreatorCard key={creator.id} creator={creator} />
          ))}
        </div>
      ) : (
        <ExploreEmptyState
          title={
            hasFiltersApplied
              ? "No creators match your filter"
              : "No creators currently featured"
          }
          description={
            hasFiltersApplied
              ? "Try broadening your search term or switching disciplines."
              : "Creators with public profiles will appear here."
          }
          hasFiltersApplied={hasFiltersApplied}
          onResetFilters={onResetFilters}
        />
      )}
    </section>
  );
}

/* ========================================================================= */
/* 03. UNIFIED MIXED MASONRY FEED (USES EXACT PROFILE CARDS)                 */
/* ========================================================================= */

interface ExploreFeedCardWrapperProps {
  feedItem: ExploreFeedItem;
  currentUserId?: string | null;
  layoutClassName?: string;
  onTrackPromoClick: (promotionId?: string) => void;
  onSelectProject: (project: ProfileDisplayProject) => void;
  onSelectIdea: (idea: ProfileDisplayIdea) => void;
  onSelectService: (
    service: ProfileServiceItem,
    providerName: string,
    providerUsername: string,
    mode?: "details" | "booking",
    providerId?: string
  ) => void;
}

function ExploreFeedCardWrapper({
  feedItem,
  currentUserId,
  layoutClassName = "",
  onTrackPromoClick,
  onSelectProject,
  onSelectIdea,
  onSelectService,
}: ExploreFeedCardWrapperProps) {
  const creator =
    feedItem.kind === "service"
      ? {
          id: feedItem.item.creatorId,
          username: feedItem.item.creatorUsername,
          displayName: feedItem.item.creatorDisplayName,
          avatarUrl: feedItem.item.creatorAvatarUrl,
        }
      : feedItem.item.creator;

  const canReport = Boolean(
    !currentUserId || !creator.id || currentUserId !== creator.id
  );

  const kindLabel =
    feedItem.kind === "project"
      ? "Project"
      : feedItem.kind === "idea"
      ? "Idea"
      : "Service";

  return (
    <div
      className={`${layoutClassName} rounded-[20px] transition-all ${
        feedItem.isPromoted
          ? "bg-[#9DB5A5]/16 p-2 ring-1 ring-[#9DB5A5]/55 shadow-[0_16px_36px_-24px_rgba(32,59,53,0.28)]"
          : ""
      }`}
    >
      {/* Compact Creator Attribution & Type / Promoted Header */}
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <Link
          href={`/profile/${encodeURIComponent(creator.username)}`}
          className="inline-flex items-center gap-2 min-w-0 group/creator focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 rounded-md"
        >
          <FeedAvatar
            avatarUrl={creator.avatarUrl}
            initials={deriveInitials(creator.displayName || creator.username)}
            tone="#203B35"
            accent="#C8BDE0"
            name={creator.displayName}
            size="xs"
          />
          <span className="truncate text-[12px] font-medium text-[#203B35] group-hover/creator:underline">
            {creator.displayName}
          </span>
          <span className="hidden sm:inline font-mono text-[10.5px] text-[#5D635F] truncate">
            @{creator.username}
          </span>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {feedItem.isPromoted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2 py-0.5 text-[10px] font-medium text-[#F6F3EB] shadow-xs">
              <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
              <span>{feedItem.promotionBadge || "Promoted"}</span>
            </span>
          )}
          <span className="rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F]">
            {kindLabel}
          </span>
        </div>
      </div>

      {/* Exact Profile Page Card Component */}
      {feedItem.kind === "project" && (
        <ProfileProjectCard
          project={feedItem.item.profileCardData}
          onSelectProject={(project) => {
            onTrackPromoClick(feedItem.promotionId);
            onSelectProject(project);
          }}
          creatorFallback={{
            id: creator.id,
            username: creator.username,
            displayName: creator.displayName,
          }}
          canReport={canReport}
        />
      )}

      {feedItem.kind === "idea" && (
        <ProfileIdeaCard
          idea={feedItem.item.profileCardData}
          onSelectIdea={(idea) => {
            onTrackPromoClick(feedItem.promotionId);
            onSelectIdea(idea);
          }}
          creatorFallback={{
            id: creator.id,
            username: creator.username,
            displayName: creator.displayName,
          }}
          canReport={canReport}
        />
      )}

      {feedItem.kind === "service" && (
        <ProfileServiceCard
          service={feedItem.item.profileCardData}
          ownerId={creator.id}
          ownerUsername={creator.username}
          ownerDisplayName={creator.displayName}
          canReport={canReport}
          onSelectService={(service, mode) => {
            onTrackPromoClick(feedItem.promotionId);
            onSelectService(
              service,
              creator.displayName,
              creator.username,
              mode,
              creator.id
            );
          }}
        />
      )}
    </div>
  );
}

interface ExploreUnifiedFeedProps {
  items: ExploreFeedItem[];
  currentUserId?: string | null;
  hasFiltersApplied: boolean;
  onResetFilters: () => void;
  onTrackPromoClick: (promotionId?: string) => void;
  onSelectProject: (project: ProfileDisplayProject) => void;
  onSelectIdea: (idea: ProfileDisplayIdea) => void;
  onSelectService: (
    service: ProfileServiceItem,
    providerName: string,
    providerUsername: string,
    mode?: "details" | "booking",
    providerId?: string
  ) => void;
}

export function ExploreUnifiedFeed({
  items,
  currentUserId,
  hasFiltersApplied,
  onResetFilters,
  onTrackPromoClick,
  onSelectProject,
  onSelectIdea,
  onSelectService,
}: ExploreUnifiedFeedProps) {
  if (items.length === 0) {
    return (
      <div className="py-6">
        <ExploreEmptyState
          title={
            hasFiltersApplied
              ? "Nothing matches your current search or filter"
              : "No works discovered yet"
          }
          description={
            hasFiltersApplied
              ? "Try clearing your query or choosing All Disciplines to explore the wider CreativeSpace feed."
              : "Published projects, open ideas, and studio services will appear here."
          }
          hasFiltersApplied={hasFiltersApplied}
          onResetFilters={onResetFilters}
        />
      </div>
    );
  }

  const promotedItems = items.filter((item) => item.isPromoted);
  const organicItems = items.filter((item) => !item.isPromoted);

  return (
    <div className="space-y-7 pt-2">
      {/* Promoted Block — always visually pinned at the very top in priority order */}
      {promotedItems.length > 0 && (
        <section aria-label="Featured and promoted works">
          <div className="flex items-center gap-2 mb-3.5">
            <Sparkles className="h-3.5 w-3.5 text-[#203B35]" />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#203B35] font-semibold">
              Promoted Spotlight
            </span>
            <span className="h-[1px] flex-1 bg-[#203B35]/12" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
            {promotedItems.map((feedItem) => (
              <ExploreFeedCardWrapper
                key={feedItem.id}
                feedItem={feedItem}
                currentUserId={currentUserId}
                onTrackPromoClick={onTrackPromoClick}
                onSelectProject={onSelectProject}
                onSelectIdea={onSelectIdea}
                onSelectService={onSelectService}
              />
            ))}
          </div>
        </section>
      )}

      {/* Organic Visual Masonry Feed */}
      {organicItems.length > 0 && (
        <section aria-label="Explore discovery feed">
          {promotedItems.length > 0 && (
            <div className="flex items-center gap-2 mb-4">
              <Compass className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#5D635F]">
                Discover More
              </span>
              <span className="h-[1px] flex-1 bg-[#203B35]/10" />
            </div>
          )}

          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5">
            {organicItems.map((feedItem) => (
              <ExploreFeedCardWrapper
                key={feedItem.id}
                feedItem={feedItem}
                currentUserId={currentUserId}
                layoutClassName="break-inside-avoid mb-5"
                onTrackPromoClick={onTrackPromoClick}
                onSelectProject={onSelectProject}
                onSelectIdea={onSelectIdea}
                onSelectService={onSelectService}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ========================================================================= */
/* 04. SHARED EMPTY STATE                                                    */
/* ========================================================================= */

function ExploreEmptyState({
  title,
  description,
  hasFiltersApplied,
  onResetFilters,
}: {
  title: string;
  description: string;
  hasFiltersApplied: boolean;
  onResetFilters: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] px-6 py-14 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EFECE2] text-[#203B35]">
        <Compass className="h-5 w-5 text-[#9DB5A5]" />
      </div>
      <h3 className="font-serif text-2xl text-[#203B35]">{title}</h3>
      <p className="mt-2 text-[14px] text-[#5D635F] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {hasFiltersApplied && (
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Show Everything</span>
        </button>
      )}
    </div>
  );
}
