"use client";

import React from "react";
import { Briefcase, Compass, Layers, Lightbulb, RotateCcw } from "lucide-react";
import {
  EXPLORE_CONTENT_TABS,
  EXPLORE_DISCIPLINES,
  type ExploreContentType,
  type ExploreDiscipline,
} from "./exploreTypes";

interface ExploreFiltersProps {
  activeTab: ExploreContentType;
  onTabChange: (tab: ExploreContentType) => void;
  activeDiscipline: ExploreDiscipline;
  onDisciplineChange: (discipline: ExploreDiscipline) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  counts?: {
    creators: number;
    projects: number;
    services: number;
    ideas: number;
  };
}

function getTabIcon(tabId: ExploreContentType) {
  switch (tabId) {
    case "projects":
      return <Layers className="h-3.5 w-3.5" />;
    case "services":
      return <Briefcase className="h-3.5 w-3.5" />;
    case "ideas":
      return <Lightbulb className="h-3.5 w-3.5" />;
    default:
      return <Compass className="h-3.5 w-3.5" />;
  }
}

export function ExploreFilters({
  activeTab,
  onTabChange,
  activeDiscipline,
  onDisciplineChange,
  hasActiveFilters,
  onResetFilters,
  counts,
}: ExploreFiltersProps) {
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-12 pb-3 space-y-2.5">
      {/* Horizontal Scrollable Content Type Tabs */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter explore feed by content type"
          className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar"
        >
          {EXPLORE_CONTENT_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            let countLabel: number | null = null;
            if (counts) {
              if (tab.id === "projects") countLabel = counts.projects;
              if (tab.id === "services") countLabel = counts.services;
              if (tab.id === "ideas") countLabel = counts.ideas;
              if (tab.id === "all") {
                countLabel = counts.projects + counts.ideas + counts.services;
              }
            }

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                  isActive
                    ? "bg-[#203B35] text-[#F6F3EB] shadow-xs"
                    : "border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A]/80 hover:border-[#203B35]/30 hover:text-[#203B35]"
                }`}
              >
                {getTabIcon(tab.id)}
                <span>{tab.label}</span>
                {countLabel !== null && (
                  <span
                    className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
                      isActive
                        ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                        : "bg-[#EFECE2] text-[#203B35]"
                    }`}
                  >
                    {countLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1 text-[11.5px] font-medium text-[#5D635F] hover:text-[#203B35] hover:border-[#203B35]/30 transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>

      {/* Horizontal Scrollable Discipline Chips */}
      <div
        role="tablist"
        aria-label="Filter by creative discipline"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
      >
        {EXPLORE_DISCIPLINES.map((discipline) => {
          const isActive = activeDiscipline === discipline;
          return (
            <button
              key={discipline}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onDisciplineChange(discipline)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                isActive
                  ? "bg-[#203B35]/12 border border-[#203B35]/35 text-[#203B35] font-semibold"
                  : "border border-[#203B35]/10 bg-[#FAF8F3]/80 text-[#5D635F] hover:border-[#203B35]/25 hover:text-[#203B35]"
              }`}
            >
              {discipline}
            </button>
          );
        })}
      </div>
    </div>
  );
}
