"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Lightbulb, Plus, Sparkles } from "lucide-react";
import {
  isIdeaVisibleForPerspective,
  type ProfilePerspective,
  type ProfileIdeaItem,
} from "@/data/mockProfiles";
import {
  ProfileIdeaCard,
  type ProfileDisplayIdea,
} from "./ProfileIdeaCard";
import { ProfileIdeaDetailModal } from "./ProfileIdeaDetailModal";

interface ProfileIdeasTabProps {
  ideas: Array<ProfileDisplayIdea | ProfileIdeaItem>;
  perspective: ProfilePerspective;
  ownerId?: string;
  ownerUsername?: string;
  ownerDisplayName: string;
  canReport?: boolean;
  currentUserId?: string | null;
  onRefreshIdeas?: () => void;
}

function normalizeToDisplayIdea(
  item: ProfileDisplayIdea | ProfileIdeaItem,
  ownerDisplayName: string
): ProfileDisplayIdea {
  if ("roles" in item && Array.isArray((item as any).roles)) {
    return item as ProfileDisplayIdea;
  }
  const oldItem = item as ProfileIdeaItem;
  const isCompleted = oldItem.stage === "Completed";
  const isInProgress = oldItem.stage !== "Spark" && !isCompleted;
  const status = isCompleted ? "Completed" : oldItem.stage === "Spark" ? "Recruiting" : "InProgress";

  const contributors = oldItem.contributors || [];
  const participants = contributors.map((c, i) => ({
    id: `mock-part-${oldItem.id}-${i}`,
    roleId: `role-${oldItem.id}-${i}`,
    roleTitle: c.role || "Collaborator",
    user: {
      id: `user-${c.username || i}`,
      username: c.username || `creator_${i}`,
      displayName: c.name || "Collaborator",
      avatarUrl: null,
      bio: null,
      disciplines: oldItem.tags || [],
    },
  }));

  const roles = contributors.map((c, i) => ({
    id: `role-${oldItem.id}-${i}`,
    title: c.role || "Collaborator",
    skills: oldItem.tags || [],
    quantityNeeded: 1,
    compensationType: "Negotiable" as const,
    compensationAmount: null,
    compensationCurrency: "NPR",
    compensationRateType: "PerPerson" as const,
    acceptedCount: isCompleted || isInProgress ? 1 : 0,
    isOpen: isCompleted ? false : isInProgress ? false : true,
  }));

  return {
    id: oldItem.id,
    title: oldItem.title,
    description: oldItem.spark,
    category: oldItem.discipline,
    status,
    roles,
    owner: {
      id: "owner-id",
      username: oldItem.leadUsername || "creator",
      displayName: oldItem.leadName || ownerDisplayName,
    },
    activeParticipantsCount: participants.length,
    participants,
    completedAt: isCompleted ? (oldItem.lastUpdate || "Recently") : null,
    creativeOutcome: isCompleted ? oldItem.spark : null,
    updatedAt: oldItem.lastUpdate || "Recently",
    createdAt: oldItem.lastUpdate || "Recently",
  };
}

export function ProfileIdeasTab({
  ideas,
  perspective,
  ownerId,
  ownerUsername,
  ownerDisplayName,
  canReport = false,
  currentUserId,
  onRefreshIdeas,
}: ProfileIdeasTabProps) {
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedIdea, setSelectedIdea] = useState<ProfileDisplayIdea | null>(null);

  const normalizedIdeas: ProfileDisplayIdea[] = useMemo(() => {
    const mapped = ideas.map((i) => normalizeToDisplayIdea(i, ownerDisplayName));
    return mapped.filter((i) => isIdeaVisibleForPerspective(i, perspective));
  }, [ideas, ownerDisplayName, perspective]);

  const availableStatuses = useMemo(() => {
    const statuses = new Set<string>();
    normalizedIdeas.forEach((idea) => {
      if (idea.status) statuses.add(idea.status);
    });
    const order = ["All", "Recruiting", "InProgress", "Completed", "Draft"];
    const found = order.filter((s) => s === "All" || statuses.has(s));
    return found;
  }, [normalizedIdeas]);

  const filteredIdeas = useMemo(() => {
    if (statusFilter === "All") return normalizedIdeas;
    return normalizedIdeas.filter((idea) => idea.status === statusFilter);
  }, [normalizedIdeas, statusFilter]);

  return (
    <div
      id="panel-ideas"
      role="tabpanel"
      aria-labelledby="tab-ideas"
      className="mt-7 space-y-6"
    >
      {/* Toolbar: Status filters & context */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
          aria-label="Filter ideas by status"
        >
          {availableStatuses.map((status) => {
            const active = statusFilter === status;
            const label =
              status === "All"
                ? "All Ideas"
                : status === "Recruiting"
                ? "Recruiting Ideas"
                : status === "InProgress"
                ? "In Progress"
                : status === "Completed"
                ? "Completed Ideas"
                : status === "Draft"
                ? "Drafts"
                : status;

            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                  active
                    ? "bg-[#203B35] text-[#F6F3EB] font-medium"
                    : "border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A]/80 hover:border-[#203B35]/30 hover:text-[#203B35]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5D635F]">
            {filteredIdeas.length}{" "}
            {filteredIdeas.length === 1 ? "Idea" : "Ideas"}
          </p>

          {perspective === "owner" && (
            <Link
              href="/ideas/new"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-1.5 text-[12px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Post New Idea</span>
            </Link>
          )}
        </div>
      </div>

      {/* Ideas Grid */}
      {filteredIdeas.length === 0 ? (
        <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-10 text-center">
          <Lightbulb className="mx-auto h-7 w-7 text-[#5D635F]/70 mb-2.5" />
          <h3 className="font-serif text-[1.25rem] text-[#203B35]">
            No Ideas listed yet
          </h3>
          <p className="mt-1.5 text-[13.5px] text-[#5D635F] max-w-md mx-auto">
            {perspective === "owner"
              ? "Share your creative concepts to find collaborators and recruit talented creators."
              : `${ownerDisplayName} has no Ideas listed under "${statusFilter}" right now.`}
          </p>
          {perspective === "owner" ? (
            <Link
              href="/ideas/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Create an Idea</span>
            </Link>
          ) : statusFilter !== "All" ? (
            <button
              type="button"
              onClick={() => setStatusFilter("All")}
              className="mt-4 inline-flex items-center rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-1.5 text-[12.5px] font-medium text-[#203B35] hover:border-[#203B35] transition-colors"
            >
              Show all Ideas
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredIdeas.map((idea) => (
            <ProfileIdeaCard
              key={idea.id}
              idea={idea}
              onSelectIdea={(selected) => setSelectedIdea(selected)}
              creatorFallback={{
                id: ownerId,
                username: ownerUsername,
                displayName: ownerDisplayName,
              }}
              canReport={canReport}
            />
          ))}
        </div>
      )}

      {/* Detail Modal / Popup */}
      <ProfileIdeaDetailModal
        idea={
          selectedIdea
            ? normalizedIdeas.find((i) => i.id === selectedIdea.id) ?? selectedIdea
            : null
        }
        currentUserId={currentUserId}
        perspective={perspective}
        onClose={() => setSelectedIdea(null)}
        onApplicationSuccess={() => {
          setSelectedIdea(null);
          if (onRefreshIdeas) onRefreshIdeas();
        }}
      />
    </div>
  );
}
