"use client";

import React from "react";
import Link from "next/link";
import { Search, Plus } from "lucide-react";

export interface IdeaFilterState {
  query: string;
  category: string;
  role: string;
  skill: string;
  status: string;
  tab: "all" | "mine" | "collaborating";
}

interface IdeaFilterBarProps {
  filters: IdeaFilterState;
  onChange: (newFilters: Partial<IdeaFilterState>) => void;
  isAuthenticated: boolean;
}

const CATEGORIES = [
  "All",
  "Visual Arts",
  "Photography",
  "Film & Video",
  "Music & Audio",
  "Animation",
  "Fashion & Style",
  "Game Design",
  "Literature & Writing",
  "Architecture & 3D",
  "Performance",
];

export function IdeaFilterBar({
  filters,
  onChange,
  isAuthenticated,
}: IdeaFilterBarProps) {
  return (
    <div className="space-y-4">
      {/* Top row: Main tabs & New Idea button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3">
        <div className="flex items-center overflow-x-auto rounded-full border border-[#203B35]/15 bg-[#FAF8F3] p-1 gap-1">
          <button
            onClick={() => onChange({ tab: "all", status: "Recruiting" })}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
              filters.tab === "all"
                ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#EFECE2]"
            }`}
          >
            Discover Recruiting
          </button>

          {isAuthenticated && (
            <>
              <button
                onClick={() => onChange({ tab: "mine", status: "" })}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                  filters.tab === "mine"
                    ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                    : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#EFECE2]"
                }`}
              >
                My Ideas & Drafts
              </button>
              <button
                onClick={() => onChange({ tab: "collaborating", status: "" })}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                  filters.tab === "collaborating"
                    ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                    : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#EFECE2]"
                }`}
              >
                My Collaborations
              </button>
            </>
          )}
        </div>

        <Link
          href="/ideas/new"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#203B35] px-5 py-2 text-xs font-medium text-[#F6F3EB] shadow-sm hover:bg-[#162A26] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
        >
          <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <span>Publish New Idea</span>
        </Link>
      </div>

      {/* Filter controls row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#5D635F]" />
          <input
            type="text"
            placeholder="Search concepts or roles..."
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] pl-9 pr-3 py-2 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>

        {/* Category */}
        <div>
          <select
            value={filters.category}
            onChange={(e) => onChange({ category: e.target.value })}
            aria-label="Filter by Category"
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>
        </div>

        {/* Skill / Role search */}
        <div>
          <input
            type="text"
            placeholder="Filter by skill (e.g. 3D, Audio)..."
            value={filters.skill}
            onChange={(e) => onChange({ skill: e.target.value })}
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>

        {/* Lifecycle status */}
        <div>
          <select
            value={filters.status}
            onChange={(e) => onChange({ status: e.target.value })}
            aria-label="Filter by Status"
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          >
            <option value="Recruiting">Status: Recruiting</option>
            <option value="InProgress">Status: In Progress</option>
            <option value="Completed">Status: Completed</option>
            <option value="Archived">Status: Archived</option>
            {filters.tab === "mine" && <option value="Draft">Status: Draft (Private)</option>}
          </select>
        </div>
      </div>
    </div>
  );
}
