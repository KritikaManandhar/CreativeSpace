"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ProjectDetailModal } from "@/components/profile/ProjectDetailModal";
import { ProfileIdeaDetailModal } from "@/components/profile/ProfileIdeaDetailModal";
import { ServiceDetailModal } from "@/components/profile/ServiceDetailModal";
import type { ProfileDisplayProject } from "@/components/profile/ProfileProjectCard";
import type { ProfileDisplayIdea } from "@/components/profile/ProfileIdeaCard";
import type { ProfileServiceItem } from "@/data/mockProfiles";
import { ExploreHeader } from "./ExploreHeader";
import { ExploreFilters } from "./ExploreFilters";
import {
  CreatorsDiscoverySection,
  CreatorsSearchRail,
  ExploreUnifiedFeed,
} from "./ExploreSections";
import {
  buildUnifiedExploreFeed,
  type ExploreContentType,
  type ExploreCreatorItem,
  type ExploreDiscipline,
  type ExploreIdeaItem,
  type ExploreProjectItem,
  type ExploreServiceItem,
} from "./exploreTypes";

export interface ExploreClientProps {
  initialProjects?: ExploreProjectItem[];
  initialCreators?: ExploreCreatorItem[];
  initialServices?: ExploreServiceItem[];
  initialIdeas?: ExploreIdeaItem[];
  currentUserId?: string | null;
  initialSearchQuery?: string;
}

export function ExploreClient({
  initialProjects = [],
  initialCreators = [],
  initialServices = [],
  initialIdeas = [],
  currentUserId = null,
  initialSearchQuery = "",
}: ExploreClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [activeTab, setActiveTab] = useState<ExploreContentType>("all");
  const [activeDiscipline, setActiveDiscipline] = useState<ExploreDiscipline>("All");

  // Profile-compatible interactive detail modals
  const [selectedProject, setSelectedProject] = useState<ProfileDisplayProject | null>(
    null
  );
  const [selectedIdea, setSelectedIdea] = useState<ProfileDisplayIdea | null>(null);
  const [selectedServiceState, setSelectedServiceState] = useState<{
    service: ProfileServiceItem;
    providerId?: string;
    providerName: string;
    providerUsername: string;
    mode: "details" | "booking";
  } | null>(null);

  useEffect(() => {
    if (initialSearchQuery !== undefined) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Filter creators
  const filteredCreators = useMemo(() => {
    return initialCreators.filter((creator) => {
      if (activeDiscipline !== "All") {
        const matchesDisc = creator.disciplines.some(
          (d) => d.toLowerCase() === activeDiscipline.toLowerCase()
        );
        if (!matchesDisc) return false;
      }
      if (normalizedQuery) {
        const matchesName = creator.displayName
          .toLowerCase()
          .includes(normalizedQuery);
        const matchesUsername = creator.username
          .toLowerCase()
          .includes(normalizedQuery);
        const matchesBio =
          creator.bio?.toLowerCase().includes(normalizedQuery) ?? false;
        const matchesDiscipline = creator.disciplines.some((d) =>
          d.toLowerCase().includes(normalizedQuery)
        );
        return matchesName || matchesUsername || matchesBio || matchesDiscipline;
      }
      return true;
    });
  }, [initialCreators, activeDiscipline, normalizedQuery]);

  // Filter projects
  const filteredProjects = useMemo(() => {
    return initialProjects.filter((project) => {
      if (
        activeDiscipline !== "All" &&
        project.discipline.toLowerCase() !== activeDiscipline.toLowerCase()
      ) {
        return false;
      }
      if (normalizedQuery) {
        const matchesTitle = project.title.toLowerCase().includes(normalizedQuery);
        const matchesDesc =
          project.description?.toLowerCase().includes(normalizedQuery) ?? false;
        const matchesCreator =
          project.creator.displayName.toLowerCase().includes(normalizedQuery) ||
          project.creator.username.toLowerCase().includes(normalizedQuery);
        const matchesTags =
          project.tags?.some((t) => t.toLowerCase().includes(normalizedQuery)) ?? false;
        const matchesDiscipline = project.discipline
          .toLowerCase()
          .includes(normalizedQuery);

        return (
          matchesTitle ||
          matchesDesc ||
          matchesCreator ||
          matchesTags ||
          matchesDiscipline
        );
      }
      return true;
    });
  }, [initialProjects, activeDiscipline, normalizedQuery]);

  // Filter services
  const filteredServices = useMemo(() => {
    return initialServices.filter((service) => {
      if (activeDiscipline !== "All") {
        const discLower = activeDiscipline.toLowerCase();
        const catLower = service.category.toLowerCase();
        if (!catLower.includes(discLower) && !discLower.includes(catLower)) {
          return false;
        }
      }
      if (normalizedQuery) {
        const matchesTitle = service.title.toLowerCase().includes(normalizedQuery);
        const matchesDesc = service.shortDescription
          .toLowerCase()
          .includes(normalizedQuery);
        const matchesCreator =
          service.creatorDisplayName.toLowerCase().includes(normalizedQuery) ||
          service.creatorUsername.toLowerCase().includes(normalizedQuery);
        const matchesCategory = service.category
          .toLowerCase()
          .includes(normalizedQuery);

        return matchesTitle || matchesDesc || matchesCreator || matchesCategory;
      }
      return true;
    });
  }, [initialServices, activeDiscipline, normalizedQuery]);

  // Filter ideas
  const filteredIdeas = useMemo(() => {
    return initialIdeas.filter((idea) => {
      if (activeDiscipline !== "All") {
        const discLower = activeDiscipline.toLowerCase();
        const matchesCategory =
          idea.category.toLowerCase().includes(discLower) ||
          discLower.includes(idea.category.toLowerCase());
        const matchesTags =
          idea.tags?.some((t) => t.toLowerCase().includes(discLower)) ?? false;
        const matchesRoles =
          idea.roles?.some((r) =>
            r.skills?.some((s) => s.toLowerCase().includes(discLower))
          ) ?? false;

        if (!matchesCategory && !matchesTags && !matchesRoles) return false;
      }
      if (normalizedQuery) {
        const matchesTitle = idea.title.toLowerCase().includes(normalizedQuery);
        const matchesDesc = idea.description.toLowerCase().includes(normalizedQuery);
        const matchesCategory = idea.category.toLowerCase().includes(normalizedQuery);
        const matchesCreator =
          idea.creator.displayName.toLowerCase().includes(normalizedQuery) ||
          idea.creator.username.toLowerCase().includes(normalizedQuery);
        const matchesTags =
          idea.tags?.some((t) => t.toLowerCase().includes(normalizedQuery)) ?? false;
        const matchesRoles =
          idea.roles?.some(
            (r) =>
              r.title.toLowerCase().includes(normalizedQuery) ||
              r.skills?.some((s) => s.toLowerCase().includes(normalizedQuery))
          ) ?? false;

        return (
          matchesTitle ||
          matchesDesc ||
          matchesCategory ||
          matchesCreator ||
          matchesTags ||
          matchesRoles
        );
      }
      return true;
    });
  }, [initialIdeas, activeDiscipline, normalizedQuery]);

  // Unified mixed feed with promoted items ranked globally at the top
  const visibleFeedItems = useMemo(() => {
    if (activeTab === "projects") {
      return buildUnifiedExploreFeed(filteredProjects, [], []);
    }
    if (activeTab === "ideas") {
      return buildUnifiedExploreFeed([], filteredIdeas, []);
    }
    if (activeTab === "services") {
      return buildUnifiedExploreFeed([], [], filteredServices);
    }
    if (activeTab === "all") {
      return buildUnifiedExploreFeed(
        filteredProjects,
        filteredIdeas,
        filteredServices
      );
    }
    return [];
  }, [activeTab, filteredProjects, filteredIdeas, filteredServices]);

  const relatedProjectsForSelected = useMemo(() => {
    if (!selectedProject) return [];
    const ownerUsername = selectedProject.creator?.username;
    if (!ownerUsername) return [selectedProject];
    return initialProjects
      .filter((p) => p.creator.username === ownerUsername)
      .map((p) => p.profileCardData);
  }, [selectedProject, initialProjects]);

  const hasFiltersApplied =
    Boolean(normalizedQuery) ||
    activeDiscipline !== "All" ||
    activeTab !== "all";

  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveDiscipline("All");
    setActiveTab("all");
  };

  const handleTrackPromoClick = (promotionId?: string) => {
    if (!promotionId) return;
    fetch(`/api/promotions/${encodeURIComponent(promotionId)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metric: "click" }),
    }).catch(() => {});
  };

  const counts = {
    creators: filteredCreators.length,
    projects: filteredProjects.length,
    services: filteredServices.length,
    ideas: filteredIdeas.length,
  };

  const totalDisplayedCount = visibleFeedItems.length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] overflow-x-clip flex flex-col">
        {/* Global Navigation */}
        <AuthenticatedNavbar
          activeNav="explore"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={setSearchQuery}
        />

        {/* Compact Sticky Filter Header */}
        <div className="sticky top-[74px] z-30 w-full border-b border-[#203B35]/10 bg-[#F6F3EB]/95 backdrop-blur-md">
          <ExploreHeader totalResultsCount={totalDisplayedCount} />

          <ExploreFilters
            activeTab={activeTab}
            onTabChange={setActiveTab}
            activeDiscipline={activeDiscipline}
            onDisciplineChange={setActiveDiscipline}
            hasActiveFilters={hasFiltersApplied}
            onResetFilters={handleResetFilters}
            counts={counts}
          />
        </div>

        {/* Main Discovery Feed */}
        <main className="flex-1 w-full mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-12 pt-5 pb-20 sm:pb-28">
          <>
            {/* Instagram-style matching creators rail when searching */}
            {activeTab === "all" && Boolean(normalizedQuery) && (
              <CreatorsSearchRail creators={filteredCreators} />
            )}

            {/* Unified Mixed Feed (Projects, Ideas, Services) — Promoted First */}
            <ExploreUnifiedFeed
              items={visibleFeedItems}
              currentUserId={currentUserId}
              hasFiltersApplied={hasFiltersApplied}
              onResetFilters={handleResetFilters}
              onTrackPromoClick={handleTrackPromoClick}
              onSelectProject={(project) => setSelectedProject(project)}
              onSelectIdea={(idea) => setSelectedIdea(idea)}
              onSelectService={(service, providerName, providerUsername, mode = "details", providerId) =>
                setSelectedServiceState({
                  service,
                  providerId,
                  providerName,
                  providerUsername,
                  mode,
                })
              }
            />
          </>
        </main>

        <LandingFooter />

        {/* Profile-compatible Detail Modals */}
        <ProjectDetailModal
          project={selectedProject}
          relatedProjects={relatedProjectsForSelected}
          creatorFallback={
            selectedProject?.creator
              ? {
                  id: selectedProject.creator.id,
                  username: selectedProject.creator.username,
                  displayName: selectedProject.creator.displayName,
                  avatarUrl: selectedProject.creator.avatarUrl,
                  bio: selectedProject.creator.bio,
                  disciplines: selectedProject.creator.disciplines,
                }
              : undefined
          }
          perspective="visitor"
          onSelectRelatedProject={(nextProject) => setSelectedProject(nextProject)}
          onClose={() => setSelectedProject(null)}
        />

        <ProfileIdeaDetailModal
          idea={selectedIdea}
          currentUserId={currentUserId}
          perspective="visitor"
          onClose={() => setSelectedIdea(null)}
          onApplicationSuccess={() => {
            setSelectedIdea(null);
            router.refresh();
          }}
        />

        <ServiceDetailModal
          service={selectedServiceState?.service ?? null}
          providerId={selectedServiceState?.providerId}
          providerName={selectedServiceState?.providerName ?? ""}
          providerUsername={selectedServiceState?.providerUsername ?? ""}
          perspective="visitor"
          initialMode={selectedServiceState?.mode ?? "details"}
          onClose={() => setSelectedServiceState(null)}
        />
      </div>
    </MotionConfig>
  );
}
