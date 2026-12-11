import type { ProfileDisplayProject } from "@/components/profile/ProfileProjectCard";
import type { ProfileDisplayIdea } from "@/components/profile/ProfileIdeaCard";
import type {
  ProfileServiceItem,
  ServiceAvailabilityStatus,
} from "@/data/mockProfiles";
import { normalizeUploadcareCdnUrl } from "@/lib/media-embeds";

export type ExploreContentType =
  | "all"
  | "projects"
  | "ideas"
  | "services";

export type ExploreDiscipline =
  | "All"
  | "Illustration"
  | "Photography"
  | "Graphic Design"
  | "UI/UX Design"
  | "Digital Art"
  | "Animation"
  | "Writing"
  | "Ceramics & Print";

export const EXPLORE_DISCIPLINES: ExploreDiscipline[] = [
  "All",
  "Illustration",
  "Photography",
  "Graphic Design",
  "UI/UX Design",
  "Digital Art",
  "Animation",
  "Writing",
  "Ceramics & Print",
];

export const EXPLORE_CONTENT_TABS: Array<{
  id: ExploreContentType;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "projects", label: "Projects" },
  { id: "ideas", label: "Ideas" },
  { id: "services", label: "Services" },
];

export interface ExploreProjectItem {
  id: string;
  title: string;
  description?: string | null;
  discipline: string;
  coverUrl?: string | null;
  coverAlt?: string;
  tags?: string[];
  likesCount?: number;
  commentsCount?: number;
  versionTag?: string;
  isFeatured?: boolean;
  isPromoted?: boolean;
  promotionId?: string;
  promotionBadge?: string;
  promotionPriority?: number;
  creator: {
    id?: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    disciplines?: string[];
  };
  createdAt?: string;
  profileCardData: ProfileDisplayProject;
}

export interface ExploreCreatorItem {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  disciplines: string[];
  projectsCount?: number;
  followersCount?: number;
  servicesCount?: number;
  ideasCount?: number;
  isAvailableForWork?: boolean;
  location?: string | null;
}

export interface ExploreServiceItem {
  id: string;
  title: string;
  shortDescription: string;
  category: string;
  coverUrl?: string | null;
  coverAlt?: string;
  priceDisplay: string;
  pricingModel?: string;
  estimatedDuration: string;
  availabilityStatus: ServiceAvailabilityStatus;
  creatorId?: string;
  creatorUsername: string;
  creatorDisplayName: string;
  creatorAvatarUrl?: string | null;
  isPromoted?: boolean;
  promotionId?: string;
  promotionBadge?: string;
  promotionPriority?: number;
  createdAt?: string;
  profileCardData: ProfileServiceItem;
}

export interface ExploreIdeaRoleItem {
  id: string;
  title: string;
  skills?: string[];
  quantityNeeded: number;
  acceptedCount?: number;
  compensationType: string;
  compensationAmount?: number | null;
  compensationCurrency?: string;
  compensationRateType?: string;
}

export interface ExploreIdeaItem {
  id: string;
  title: string;
  description: string;
  category: string;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived" | string;
  coverUrl?: string | null;
  coverAlt?: string;
  objectives?: string | null;
  compensationSummary?: string | null;
  roles?: ExploreIdeaRoleItem[];
  rolesCount?: number;
  openRolesCount?: number;
  isPromoted?: boolean;
  promotionId?: string;
  promotionBadge?: string;
  promotionPriority?: number;
  tags?: string[];
  creator: {
    id?: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    disciplines?: string[];
  };
  createdAt?: string;
  updatedAt?: string;
  profileCardData: ProfileDisplayIdea;
}

export type ExploreFeedItem =
  | {
      kind: "project";
      id: string;
      createdAt: string;
      isPromoted: boolean;
      promotionPriority: number;
      promotionId?: string;
      promotionBadge?: string;
      item: ExploreProjectItem;
    }
  | {
      kind: "idea";
      id: string;
      createdAt: string;
      isPromoted: boolean;
      promotionPriority: number;
      promotionId?: string;
      promotionBadge?: string;
      item: ExploreIdeaItem;
    }
  | {
      kind: "service";
      id: string;
      createdAt: string;
      isPromoted: boolean;
      promotionPriority: number;
      promotionId?: string;
      promotionBadge?: string;
      item: ExploreServiceItem;
    };

export function compareExploreFeedItems(a: ExploreFeedItem, b: ExploreFeedItem): number {
  if (a.isPromoted !== b.isPromoted) {
    return a.isPromoted ? -1 : 1;
  }
  if (a.isPromoted && b.isPromoted) {
    const priorityDiff = (b.promotionPriority ?? 0) - (a.promotionPriority ?? 0);
    if (priorityDiff !== 0) return priorityDiff;
  }
  const timeDiff =
    (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0);
  if (timeDiff !== 0) return timeDiff;
  return a.id.localeCompare(b.id);
}

export function buildUnifiedExploreFeed(
  projects: ExploreProjectItem[],
  ideas: ExploreIdeaItem[],
  services: ExploreServiceItem[]
): ExploreFeedItem[] {
  const combined: ExploreFeedItem[] = [
    ...projects.map(
      (project): ExploreFeedItem => ({
        kind: "project",
        id: `project:${project.id}`,
        createdAt: project.createdAt || "",
        isPromoted: Boolean(project.isPromoted),
        promotionPriority: project.promotionPriority ?? 0,
        promotionId: project.promotionId,
        promotionBadge: project.promotionBadge,
        item: project,
      })
    ),
    ...ideas.map(
      (idea): ExploreFeedItem => ({
        kind: "idea",
        id: `idea:${idea.id}`,
        createdAt: idea.createdAt || idea.updatedAt || "",
        isPromoted: Boolean(idea.isPromoted),
        promotionPriority: idea.promotionPriority ?? 0,
        promotionId: idea.promotionId,
        promotionBadge: idea.promotionBadge,
        item: idea,
      })
    ),
    ...services.map(
      (service): ExploreFeedItem => ({
        kind: "service",
        id: `service:${service.id}`,
        createdAt: service.createdAt || "",
        isPromoted: Boolean(service.isPromoted),
        promotionPriority: service.promotionPriority ?? 0,
        promotionId: service.promotionId,
        promotionBadge: service.promotionBadge,
        item: service,
      })
    ),
  ];

  return combined.sort(compareExploreFeedItems);
}

/**
 * Validates image URLs before passing them to `next/image`.
 * Permits leading-slash paths (excluding protocol-relative `//`), `http:`/`https:` URLs,
 * and safe raster `data:image/...;base64,...` URIs while rejecting bare filenames.
 */
export function sanitizeExploreImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = normalizeUploadcareCdnUrl(raw.trim()) || "";
  if (!trimmed) return null;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (trimmed.includes("\\") || trimmed.includes("..")) return null;
    return trimmed;
  }

  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(trimmed)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return trimmed;
      }
    } catch {
      return null;
    }
  }

  return null;
}
