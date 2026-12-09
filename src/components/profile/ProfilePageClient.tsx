"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { Eye, RotateCcw, Sparkles, X } from "lucide-react";
import {
  deriveInitials,
  isIdeaVisibleForPerspective,
  isPostVisibleForPerspective,
  resolveMockProfile,
  type ProfilePerspective,
  type ProfilePostComment,
  type ProfilePostItem,
  type ProfileServiceItem,
  type UserProfileRecord,
} from "@/data/mockProfiles";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { ProfileHeroSection } from "./ProfileHeroSection";
import { ProfileShowcaseTabs, type ProfileTab } from "./ProfileShowcaseTabs";
import { EditProfileModal } from "./EditProfileModal";
import { SocialNetworkModal } from "./ProfileModals";
import type { ProfileDisplayProject } from "./ProfileProjectCard";
import type { ProfileDisplayIdea } from "./ProfileIdeaCard";
import { ProjectDetailModal } from "./ProjectDetailModal";
import { ServiceDetailModal } from "./ServiceDetailModal";
import { ProfileFooter } from "./ProfileFooter";
import {
  getStoredProjects,
  subscribeToProjects,
  toProfileDisplayProject,
} from "@/lib/projectStore";

export interface InitialCreatorPortfolioData {
  foundInDb: boolean;
  isOwner?: boolean;
  creator: {
    id: string;
    username: string;
    displayName: string;
    bio: string | null;
    avatarUrl: string | null;
    disciplines: string[];
    socialLinks: Record<string, string>;
    publicSocialLinks?: Record<string, string>;
    joinedAt: string;
    stats: {
      createdProjects: number;
      followers: number;
      following: number;
      collaborations: number;
    };
  } | null;
  isFollowing: boolean;
  projects: ProfileDisplayProject[];
  posts?: ProfilePostItem[];
  services?: ProfileServiceItem[];
  ideas?: ProfileDisplayIdea[];
  viewerId?: string | null;
}

interface ProfilePageClientProps {
  username: string;
  initialTab?: string;
  initialServiceId?: string;
  initialAction?: string;
  initialPortfolio?: InitialCreatorPortfolioData | null;
  portfolioError?: string | null;
}

function formatJoinedLabel(rawDate: string | null | undefined, fallback: string): string {
  if (!rawDate) return fallback;
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return fallback;
  return `Joined ${date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  })}`;
}

function resolveProfileProjects(
  username: string,
  initialPortfolio?: InitialCreatorPortfolioData | null
): ProfileDisplayProject[] {
  if (initialPortfolio?.foundInDb) {
    return initialPortfolio.projects;
  }
  const stored = getStoredProjects(username);
  const published = stored.filter((p) => p.isPublished !== false);
  return published.map((p) => toProfileDisplayProject(p));
}

function buildHydratedProfile(
  username: string,
  initialPortfolio?: InitialCreatorPortfolioData | null
): UserProfileRecord {
  const base = resolveMockProfile(username);
  const resolvedProjects = resolveProfileProjects(username, initialPortfolio);

  if (!initialPortfolio?.foundInDb || !initialPortfolio.creator) {
    return {
      ...base,
      projects: base.projects,
      stats: {
        ...base.stats,
        projects: resolvedProjects.length,
      },
    };
  }

  const creator = initialPortfolio.creator;
  const totalDbLikes = initialPortfolio.projects.reduce(
    (sum, item) => sum + item.likeCount,
    0
  );

  const postsList = initialPortfolio.posts && initialPortfolio.posts.length > 0 ? initialPortfolio.posts : base.posts;
  const servicesList = Array.isArray(initialPortfolio.services) ? initialPortfolio.services : [];
  const ideasList = initialPortfolio.ideas && initialPortfolio.ideas.length > 0 ? initialPortfolio.ideas : base.ideas;

  return {
    ...base,
    avatarTone: base.avatarTone,
    avatarAccent: base.avatarAccent,
    coverUrl: base.coverUrl,
    coverPreset: base.coverPreset,
    id: creator.id,
    username: creator.username,
    displayName: creator.displayName,
    avatarInitials: deriveInitials(creator.displayName),
    bio: creator.bio ?? "",
    avatarUrl: creator.avatarUrl ?? null,
    joinedAt: formatJoinedLabel(creator.joinedAt, base.joinedAt),
    disciplines:
      creator.disciplines.length > 0 ? creator.disciplines : base.disciplines,
    socialLinks: creator.socialLinks,
    services: servicesList,
    posts: postsList,
    ideas: ideasList,
    stats: {
      ...base.stats,
      projects: initialPortfolio.projects.length,
      services: servicesList.filter((s) => s.isPublished).length,
      posts: postsList.length,
      ideas: ideasList.length,
      followers: creator.stats.followers,
      following: creator.stats.following,
      collaborations: creator.stats.collaborations,
      totalLikes: totalDbLikes,
    },
  };
}

function resolveIsAccountOwner(
  username: string,
  initialPortfolio?: InitialCreatorPortfolioData | null
): boolean {
  if (initialPortfolio?.foundInDb && initialPortfolio.creator) {
    if (typeof initialPortfolio.isOwner === "boolean") {
      return initialPortfolio.isOwner;
    }
    return Boolean(
      initialPortfolio.viewerId &&
        initialPortfolio.viewerId === initialPortfolio.creator.id
    );
  }
  return resolveMockProfile(username).defaultPerspective === "owner";
}

function buildInitialLikesMap(projects: ProfileDisplayProject[]): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const proj of projects) {
    if (proj.hasLiked) {
      map[proj.id] = true;
    }
  }
  return map;
}

export function ProfilePageClient({
  username,
  initialTab,
  initialServiceId,
  initialAction,
  initialPortfolio = null,
  portfolioError = null,
}: ProfilePageClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfileRecord>(() =>
    buildHydratedProfile(username, initialPortfolio)
  );
  const [dbProjects, setDbProjects] = useState<ProfileDisplayProject[]>(
    () => resolveProfileProjects(username, initialPortfolio)
  );

  // Subscribe to persistent project updates
  useEffect(() => {
    const unsubscribe = subscribeToProjects(() => {
      if (!initialPortfolio?.foundInDb) {
        const next = resolveProfileProjects(username, initialPortfolio);
        setDbProjects(next);
        setProfile((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            projects: next.length,
          },
        }));
      }
    });
    return unsubscribe;
  }, [username, initialPortfolio]);

  const isAccountOwner = resolveIsAccountOwner(username, initialPortfolio);
  const [perspective, setPerspective] = useState<ProfilePerspective>(() =>
    resolveIsAccountOwner(username, initialPortfolio) ? "owner" : "visitor"
  );
  const effectivePerspective: ProfilePerspective = isAccountOwner
    ? perspective
    : "visitor";
  const handlePerspectiveChange = (next: ProfilePerspective) => {
    setPerspective(isAccountOwner ? next : "visitor");
  };
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    if (
      initialTab === "services" ||
      initialTab === "works" ||
      initialTab === "posts" ||
      initialTab === "ideas" ||
      initialTab === "about"
    ) {
      return initialTab;
    }
    return "works";
  });

  // Visitor interactive states (local-only)
  const [isFollowing, setIsFollowing] = useState(
    () => Boolean(initialPortfolio?.isFollowing)
  );

  // Showcase interactive states (local-only)
  const [likedProjectIds, setLikedProjectIds] = useState<Record<string, boolean>>(() =>
    buildInitialLikesMap(initialPortfolio?.projects ?? [])
  );
  const [savedProjectIds, setSavedProjectIds] = useState<Record<string, boolean>>({});
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const [savedPostIds, setSavedPostIds] = useState<Record<string, boolean>>({});

  // Modals & notifications
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [socialModalTab, setSocialModalTab] = useState<
    "followers" | "following" | null
  >(null);
  const [selectedProject, setSelectedProject] =
    useState<ProfileDisplayProject | null>(null);
  const [selectedService, setSelectedService] = useState<ProfileServiceItem | null>(
    () => {
      if (initialServiceId) {
        const hydrated = buildHydratedProfile(username, initialPortfolio);
        const match = hydrated.services.find((s) => s.id === initialServiceId);
        if (
          match &&
          (match.isPublished || resolveIsAccountOwner(username, initialPortfolio))
        ) {
          return match;
        }
      }
      return null;
    }
  );
  const [serviceInitialMode, setServiceInitialMode] = useState<
    "details" | "booking"
  >(() => {
    return initialAction === "book" || initialAction === "booking"
      ? "booking"
      : "details";
  });

  const handleSelectService = (
    service: ProfileServiceItem,
    mode: "details" | "booking" = "details"
  ) => {
    setSelectedService(service);
    setServiceInitialMode(mode);
  };

  const [copiedLink, setCopiedLink] = useState(false);
  const [hasLocalEdits, setHasLocalEdits] = useState(false);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  const publishedServicesCount = profile.services.filter((s) => s.isPublished).length;
  const displayedProfile: UserProfileRecord =
    effectivePerspective === "visitor" &&
    initialPortfolio?.foundInDb &&
    initialPortfolio.creator?.publicSocialLinks &&
    !hasLocalEdits
      ? {
          ...profile,
          socialLinks: initialPortfolio.creator.publicSocialLinks,
        }
      : profile;
  const visiblePostsCount = displayedProfile.posts.filter((post) =>
    isPostVisibleForPerspective(post, effectivePerspective)
  ).length;
  const visibleIdeasCount = displayedProfile.ideas.filter((idea) =>
    isIdeaVisibleForPerspective(idea, effectivePerspective)
  ).length;

  // Sync when navigating between `/profile/[username]` routes
  useEffect(() => {
    const nextProfile = buildHydratedProfile(username, initialPortfolio);
    const ownerForRoute = resolveIsAccountOwner(username, initialPortfolio);
    setProfile(nextProfile);
    setPerspective(ownerForRoute ? "owner" : "visitor");
    if (
      initialTab === "services" ||
      initialTab === "works" ||
      initialTab === "posts" ||
      initialTab === "ideas" ||
      initialTab === "about"
    ) {
      setActiveTab(initialTab);
    } else {
      setActiveTab("works");
    }
    const nextProjects = resolveProfileProjects(username, initialPortfolio);
    setDbProjects(nextProjects);
    setIsFollowing(Boolean(initialPortfolio?.isFollowing));
    setLikedProjectIds(buildInitialLikesMap(nextProjects));
    setSavedProjectIds({});
    setLikedPostIds({});
    setSavedPostIds({});
    setEditModalOpen(false);
    setSocialModalTab(null);
    setSelectedProject(null);

    if (initialServiceId) {
      const match = nextProfile.services.find((s) => s.id === initialServiceId);
      if (match && (match.isPublished || ownerForRoute)) {
        setSelectedService(match);
        setServiceInitialMode(
          initialAction === "book" || initialAction === "booking"
            ? "booking"
            : "details"
        );
      } else {
        setSelectedService(null);
        setServiceInitialMode("details");
      }
    } else {
      setSelectedService(null);
      setServiceInitialMode("details");
    }

    setHasLocalEdits(false);
    setPreviewNotice(null);
  }, [username, initialTab, initialServiceId, initialAction, initialPortfolio]);

  // Refresh profile RSC data when an Idea was edited from the Dashboard
  useEffect(() => {
    if (!initialPortfolio?.foundInDb) return;

    const syncIfIdeasUpdated = () => {
      try {
        const updatedAt = Number(window.localStorage.getItem("creativespace:ideas-updated-at") || 0);
        const syncedAt = Number(window.sessionStorage.getItem("creativespace:ideas-synced-at") || 0);
        if (updatedAt > syncedAt) {
          window.sessionStorage.setItem("creativespace:ideas-synced-at", String(updatedAt));
          router.refresh();
        }
      } catch {
        // Ignore storage access errors
      }
    };

    syncIfIdeasUpdated();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "creativespace:ideas-updated-at") {
        syncIfIdeasUpdated();
      }
    };
    window.addEventListener("focus", syncIfIdeasUpdated);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("focus", syncIfIdeasUpdated);
      window.removeEventListener("storage", handleStorage);
    };
  }, [initialPortfolio?.foundInDb, router]);

  // Ensure owner modals and unpublished services close immediately in Public View
  useEffect(() => {
    if (effectivePerspective === "visitor") {
      setEditModalOpen(false);
      if (selectedService && !selectedService.isPublished) {
        setSelectedService(null);
      }
    }
  }, [effectivePerspective, selectedService]);

  const handleToggleFollow = () => {
    setIsFollowing((prev) => {
      const next = !prev;
      setProfile((curr) => ({
        ...curr,
        stats: {
          ...curr.stats,
          followers: Math.max(0, curr.stats.followers + (next ? 1 : -1)),
        },
      }));
      return next;
    });
  };

  const handleCopyShareLink = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? window.location.href
        : `/profile/${profile.username}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // Clipboard may be blocked in headless or non-HTTPS environments
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleApplyProfileEdits = async (updated: Partial<UserProfileRecord>) => {
    setProfile((curr) => ({
      ...curr,
      ...updated,
    }));

    if (initialPortfolio?.foundInDb && initialPortfolio?.isOwner && effectivePerspective === "owner") {
      try {
        const res = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: updated.displayName,
            bio: updated.bio ?? "",
            avatarUrl: updated.avatarUrl ?? "",
            disciplines: updated.disciplines,
            socialLinks: updated.socialLinks,
          }),
        });
        if (res.ok) {
          setHasLocalEdits(false);
          setPreviewNotice(null);
          router.refresh();
          return;
        }
      } catch {
        // Fallback to local state notice if network call failed
      }
    }

    setHasLocalEdits(true);
    setPreviewNotice(
      "Profile preview updated locally ? changes live in frontend state and are not persisted to a backend."
    );
  };

  const handleResetEdits = () => {
    setProfile(buildHydratedProfile(username, initialPortfolio));
    setHasLocalEdits(false);
    setPreviewNotice(null);
  };

  const handleToggleProjectLike = (projectId: string) => {
    setLikedProjectIds((prev) => {
      const next = !prev[projectId];
      setProfile((curr) => ({
        ...curr,
        stats: {
          ...curr.stats,
          totalLikes: Math.max(0, curr.stats.totalLikes + (next ? 1 : -1)),
        },
      }));
      return { ...prev, [projectId]: next };
    });
  };

  const handleToggleProjectSave = (projectId: string) => {
    setSavedProjectIds((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const handleTogglePostLike = async (postId: string) => {
    fetch(`/api/posts/${postId}/like`, { method: "POST" }).catch(() => {});
    setLikedPostIds((prev) => {
      const next = !prev[postId];
      setProfile((curr) => ({
        ...curr,
        stats: {
          ...curr.stats,
          totalLikes: Math.max(0, curr.stats.totalLikes + (next ? 1 : -1)),
        },
      }));
      return { ...prev, [postId]: next };
    });
  };

  const handleTogglePostSave = async (postId: string) => {
    fetch(`/api/posts/${postId}/bookmark`, { method: "POST" }).catch(() => {});
    setSavedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const handleAddPostComment = async (postId: string, comment: ProfilePostComment) => {
    fetch(`/api/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: comment.content, isFeedback: false }),
    }).catch(() => {});
    setProfile((curr) => ({
      ...curr,
      posts: curr.posts.map((post) =>
        post.id === postId
          ? { ...post, comments: [...post.comments, comment] }
          : post
      ),
    }));
  };

  const handleAddLocalPost = async (newPost: ProfilePostItem) => {
    fetch("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newPost.title || "Studio Note",
        description: newPost.content,
        type: "CreativeDiscussion",
        status: "Published",
        visibility: "Public",
        tags: newPost.tags,
      }),
    }).catch(() => {});
    setProfile((curr) => ({
      ...curr,
      posts: [newPost, ...curr.posts],
      stats: {
        ...curr.stats,
        posts: curr.posts.length + 1,
      },
    }));
    setHasLocalEdits(true);
    setPreviewNotice(
      "Studio note added to your local preview feed — backend storage is not connected yet."
    );
  };

  const handleSelectShowcaseTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    if (typeof document !== "undefined") {
      document
        .getElementById("profile-showcase")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] flex flex-col justify-between overflow-x-clip">
        {/* Subtle Cosmic & Paper Grain Ambient Backdrop */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          <div className="editorial-grain absolute inset-0 opacity-45" />
          <div className="absolute -top-28 right-[8%] h-[420px] w-[420px] rounded-full bg-[#C8BDE0]/20 blur-[120px]" />
          <div className="absolute top-[22%] -left-28 h-[380px] w-[380px] rounded-full bg-[#9DB5A5]/15 blur-[110px]" />
        </div>

        {/* Shared Consistent Authenticated Top Navigation */}
        <AuthenticatedNavbar />

        {/* Main Profile Container */}
        <main className="relative z-10 mx-auto w-full max-w-[1320px] flex-1 px-4 sm:px-8 lg:px-12 pt-6 sm:pt-8">
          {/* Public View Preview Bar (Shown ONLY to the account owner while previewing Public View) */}
          {isAccountOwner && effectivePerspective === "visitor" && (
            <div
              role="status"
              className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#203B35]/20 bg-[#FAF8F3] px-4 sm:px-5 py-3 text-[13px] text-[#203B35] shadow-sm"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <Eye className="h-4 w-4 shrink-0 text-[#203B35] mt-0.5 sm:mt-0" />
                <span>
                  Public View — Previewing how your profile appears to visitors who are not the account owner.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handlePerspectiveChange("owner")}
                className="inline-flex items-center justify-center gap-1.5 self-end sm:self-auto shrink-0 rounded-full bg-[#203B35] px-4 py-1.5 text-[12px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
              >
                Exit Public View
              </button>
            </div>
          )}

          {/* Calm Local Preview Status Banner (when preview edits exist) */}
          <AnimatePresence>
            {effectivePerspective === "owner" && (previewNotice || hasLocalEdits) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                role="status"
                className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#9DB5A5]/55 bg-[#FAF8F3] px-4 sm:px-5 py-3 text-[13px] text-[#203B35] shadow-sm"
              >
                <div className="flex items-start sm:items-center gap-2.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#4E9F76] mt-0.5 sm:mt-0" />
                  <span>
                    {previewNotice ||
                      "Local preview active — edits stay in browser memory only."}
                  </span>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {hasLocalEdits && (
                    <button
                      type="button"
                      onClick={handleResetEdits}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Preview</span>
                    </button>
                  )}
                  {previewNotice && (
                    <button
                      type="button"
                      onClick={() => setPreviewNotice(null)}
                      aria-label="Dismiss preview notice"
                      className="rounded-full p-1 text-[#5D635F] hover:text-[#203B35]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Profile Cover, Avatar, Headline, Actions & Summary */}
          <ProfileHeroSection
            profile={displayedProfile}
            perspective={effectivePerspective}
            projectsCount={dbProjects.length}
            publishedServicesCount={publishedServicesCount}
            postsCount={visiblePostsCount}
            ideasCount={visibleIdeasCount}
            isFollowing={isFollowing}
            copiedLink={copiedLink}
            onOpenEditModal={() => setEditModalOpen(true)}
            onToggleFollow={handleToggleFollow}
            onCopyShareLink={handleCopyShareLink}
            onPerspectiveChange={handlePerspectiveChange}
            onSelectShowcaseTab={handleSelectShowcaseTab}
            onOpenSocialModal={(tab) => setSocialModalTab(tab)}
          />

          {/* Works, Services, Posts, Ideas & About Sections */}
          <ProfileShowcaseTabs
            activeTab={activeTab}
            onTabChange={setActiveTab}
            perspective={effectivePerspective}
            profile={displayedProfile}
            projects={dbProjects}
            projectsLoading={false}
            projectsError={portfolioError}
            onRetryProjects={() => router.refresh()}
            publishedServicesCount={publishedServicesCount}
            likedProjectIds={likedProjectIds}
            savedProjectIds={savedProjectIds}
            likedPostIds={likedPostIds}
            savedPostIds={savedPostIds}
            onToggleProjectLike={handleToggleProjectLike}
            onToggleProjectSave={handleToggleProjectSave}
            onSelectProject={setSelectedProject}
            onSelectService={handleSelectService}
            onTogglePostLike={handleTogglePostLike}
            onTogglePostSave={handleTogglePostSave}
            onAddPostComment={handleAddPostComment}
            onAddLocalPost={handleAddLocalPost}
            onOpenEditModal={() => setEditModalOpen(true)}
            onOpenSocialModal={(tab) => setSocialModalTab(tab)}
            currentUserId={initialPortfolio?.viewerId}
            onRefreshIdeas={() => router.refresh()}
          />
        </main>

        {/* Profile Footer */}
        <ProfileFooter />

        {/* Profile Interactive Modals */}
        <EditProfileModal
          isOpen={editModalOpen}
          profile={profile}
          onClose={() => setEditModalOpen(false)}
          onApplyChanges={handleApplyProfileEdits}
        />

        <SocialNetworkModal
          isOpen={Boolean(socialModalTab)}
          initialTab={socialModalTab || "followers"}
          displayName={profile.displayName}
          followers={profile.followersList}
          following={profile.followingList}
          onClose={() => setSocialModalTab(null)}
        />

        <ProjectDetailModal
          project={selectedProject}
          relatedProjects={dbProjects}
          creatorFallback={{
            id: profile.id,
            username: profile.username,
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl,
            bio: profile.bio,
            disciplines: profile.disciplines,
          }}
          perspective={effectivePerspective}
          onSelectRelatedProject={(nextProject) => setSelectedProject(nextProject)}
          onClose={() => setSelectedProject(null)}
        />

        <ServiceDetailModal
          service={selectedService}
          providerName={displayedProfile.displayName}
          providerUsername={displayedProfile.username}
          perspective={effectivePerspective}
          initialMode={serviceInitialMode}
          onClose={() => setSelectedService(null)}
        />
      </div>
    </MotionConfig>
  );
}
