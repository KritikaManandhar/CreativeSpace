"use client";

import React, { useMemo, useState } from "react";
import {
  Briefcase,
  Layers,
  Lightbulb,
  User,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import {
  isIdeaVisibleForPerspective,
  type ProfilePerspective,
  type ProfileServiceItem,
  type UserProfileRecord,
} from "@/data/mockProfiles";
import {
  ProfileProjectCard,
  type ProfileDisplayProject,
} from "./ProfileProjectCard";
import { ProfileServicesTab } from "./ProfileServicesTab";
import { ProfileIdeasTab } from "./ProfileIdeasTab";
import { ProfileAboutTab } from "./ProfileAboutTab";

export type ProfileTab = "works" | "services" | "ideas" | "about";

interface ProfileShowcaseTabsProps {
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  perspective: ProfilePerspective;
  isAccountOwner?: boolean;
  profile: UserProfileRecord;
  projects: ProfileDisplayProject[];
  projectsLoading?: boolean;
  projectsError?: string | null;
  onRetryProjects?: () => void;
  publishedServicesCount: number;
  onSelectProject: (project: ProfileDisplayProject) => void;
  onSelectService: (service: ProfileServiceItem, initialMode?: "details" | "booking") => void;
  onOpenEditModal: () => void;
  currentUserId?: string | null;
  onRefreshIdeas?: () => void;
}

export function ProfileShowcaseTabs({
  activeTab,
  onTabChange,
  perspective,
  isAccountOwner = false,
  profile,
  projects,
  projectsLoading = false,
  projectsError = null,
  onRetryProjects,
  publishedServicesCount,
  onSelectProject,
  onSelectService,
  onOpenEditModal,
  currentUserId,
  onRefreshIdeas,
}: ProfileShowcaseTabsProps) {
  const {
    id: ownerId,
    username: ownerUsername,
    displayName: ownerDisplayName,
    services,
    ideas,
  } = profile;
  const canReportCreator = perspective === "visitor" && !isAccountOwner;
  const visibleServicesCount =
    publishedServicesCount;
  const [disciplineFilter, setDisciplineFilter] = useState<string>("All");
  const availableDisciplines = useMemo(() => {
    const set = new Set<string>(projects.map((p) => p.discipline));
    return ["All", ...Array.from(set)];
  }, [projects]);

  const effectiveDisciplineFilter = availableDisciplines.includes(disciplineFilter)
    ? disciplineFilter
    : "All";

  const filteredProjects = useMemo(() => {
    return effectiveDisciplineFilter === "All"
      ? projects
      : projects.filter((p) => p.discipline === effectiveDisciplineFilter);
  }, [projects, effectiveDisciplineFilter]);

  const visibleIdeasCount = useMemo(() => {
    return ideas.filter((idea) => isIdeaVisibleForPerspective(idea, perspective)).length;
  }, [ideas, perspective]);

  return (
    <section
      id="profile-showcase"
      aria-label="Creator works and profile"
      className="mt-10 sm:mt-12"
    >
      {/* Unified Tab Header & Sub-Filters */}
      <div className="flex flex-col gap-5 border-b border-[#203B35]/15 pb-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Primary Tabs: Works | Services | Posts | Ideas | About */}
          <div
            role="tablist"
            aria-label="Profile showcase sections"
            className="flex sm:inline-flex w-full sm:w-fit items-center overflow-x-auto rounded-full border border-[#203B35]/15 bg-[#FAF8F3] p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "works"}
              id="tab-works"
              aria-controls="panel-works"
              onClick={() => onTabChange("works")}
              className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-5 py-2 text-[12px] sm:text-[13.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                activeTab === "works"
                  ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Layers className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
              <span>Works</span>
              <span
                className={`rounded-full px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[10.5px] tabular-nums ${
                  activeTab === "works"
                    ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                    : "bg-[#EFECE2] text-[#203B35]"
                }`}
              >
                {projects.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "services"}
              id="tab-services"
              aria-controls="panel-services"
              onClick={() => onTabChange("services")}
              className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-5 py-2 text-[12px] sm:text-[13.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                activeTab === "services"
                  ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Briefcase className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
              <span>Services</span>
              <span
                className={`rounded-full px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[10.5px] tabular-nums ${
                  activeTab === "services"
                    ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                    : "bg-[#EFECE2] text-[#203B35]"
                }`}
              >
                {visibleServicesCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ideas"}
              id="tab-ideas"
              aria-controls="panel-ideas"
              onClick={() => onTabChange("ideas")}
              className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-5 py-2 text-[12px] sm:text-[13.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                activeTab === "ideas"
                  ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Lightbulb className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
              <span>Ideas</span>
              <span
                className={`rounded-full px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[10.5px] tabular-nums ${
                  activeTab === "ideas"
                    ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                    : "bg-[#EFECE2] text-[#203B35]"
                }`}
              >
                {visibleIdeasCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "about"}
              id="tab-about"
              aria-controls="panel-about"
              onClick={() => onTabChange("about")}
              className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-5 py-2 text-[12px] sm:text-[13.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                activeTab === "about"
                  ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                  : "text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <User className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
              <span>About</span>
            </button>
          </div>

        </div>

        {/* Sub-Filter Pills Row (Works) */}
        {activeTab === "works" && (
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
            aria-label="Filter works by discipline"
          >
            {availableDisciplines.map((disc) => {
              const active = effectiveDisciplineFilter === disc;
              return (
                <button
                  key={disc}
                  type="button"
                  onClick={() => setDisciplineFilter(disc)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                    active
                      ? "bg-[#203B35] text-[#F6F3EB] font-medium"
                      : "border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A]/80 hover:border-[#203B35]/30 hover:text-[#203B35]"
                  }`}
                >
                  {disc}
                </button>
              );
            })}
          </div>
        )}

      </div>

      {/* ================================================================= */}
      {/* WORKS (PROJECTS) PANEL                                            */}
      {/* ================================================================= */}
      {activeTab === "works" && (
        <div
          id="panel-works"
          role="tabpanel"
          aria-labelledby="tab-works"
          className="mt-7"
        >
          {projectsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {[0, 1, 2].map((skeletonIdx) => (
                <div
                  key={skeletonIdx}
                  className="rounded-[16px] border border-[#203B35]/10 bg-[#FAF8F3] p-3.5 space-y-3"
                >
                  <div className="aspect-[4/3] w-full rounded-[10px] bg-[#EFECE2] animate-pulse" />
                  <div className="h-5 w-3/4 rounded bg-[#EFECE2] animate-pulse" />
                  <div className="h-4 w-full rounded bg-[#EFECE2] animate-pulse" />
                </div>
              ))}
            </div>
          ) : projectsError ? (
            <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] px-6 py-14 text-center">
              <CelestialSpark className="h-5 w-5 text-[#9DB5A5] mx-auto mb-3" />
              <p className="font-serif text-2xl text-[#203B35]">
                Unable to load published works
              </p>
              <p className="mt-2 text-[14px] text-[#5D635F]">
                {projectsError}
              </p>
              {onRetryProjects && (
                <button
                  type="button"
                  onClick={onRetryProjects}
                  className="mt-5 rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
                >
                  Try Again
                </button>
              )}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] px-6 py-14 text-center">
              <CelestialSpark className="h-5 w-5 text-[#9DB5A5] mx-auto mb-3" />
              <p className="font-serif text-2xl text-[#203B35]">
                {projects.length === 0
                  ? "No published works yet"
                  : "No projects in this discipline yet"}
              </p>
              <p className="mt-2 text-[14px] text-[#5D635F]">
                {projects.length === 0
                  ? `${ownerDisplayName} has not published any public projects yet.`
                  : `Switch back to All disciplines to explore ${ownerDisplayName}'s exhibited works.`}
              </p>
              {disciplineFilter !== "All" && (
                <button
                  type="button"
                  onClick={() => setDisciplineFilter("All")}
                  className="mt-5 rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
                >
                  Show All Projects
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {filteredProjects.map((project) => (
                <ProfileProjectCard
                  key={project.id}
                  project={project}
                  onSelectProject={onSelectProject}
                  creatorFallback={{
                    id: ownerId,
                    username: ownerUsername,
                    displayName: ownerDisplayName,
                  }}
                  canReport={canReportCreator}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SERVICES PANEL                                                    */}
      {/* ================================================================= */}
      {activeTab === "services" && (
        <ProfileServicesTab
          services={services}
          perspective={perspective}
          ownerId={ownerId}
          ownerUsername={ownerUsername}
          ownerDisplayName={ownerDisplayName}
          canReport={canReportCreator}
          onSelectService={onSelectService}
        />
      )}

      {/* ================================================================= */}
      {/* IDEAS PANEL                                                       */}
      {/* ================================================================= */}
      {activeTab === "ideas" && (
        <ProfileIdeasTab
          ideas={ideas}
          perspective={perspective}
          ownerId={ownerId}
          ownerUsername={ownerUsername}
          ownerDisplayName={ownerDisplayName}
          canReport={canReportCreator}
          currentUserId={currentUserId}
          onRefreshIdeas={onRefreshIdeas}
        />
      )}

      {/* ================================================================= */}
      {/* ABOUT PANEL                                                       */}
      {/* ================================================================= */}
      {activeTab === "about" && (
        <ProfileAboutTab
          profile={profile}
          perspective={perspective}
          projectsCount={projects.length}
          publishedServicesCount={publishedServicesCount}
          ideasCount={visibleIdeasCount}
          onOpenEditModal={onOpenEditModal}
          onSelectTab={onTabChange}
        />
      )}
    </section>
  );
}
