export type ExploreContentType =
  | "all"
  | "creators"
  | "projects"
  | "posts"
  | "services"
  | "ideas";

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
  { id: "all", label: "All Directory" },
  { id: "creators", label: "Creators" },
  { id: "projects", label: "Projects & Artwork" },
  { id: "posts", label: "Studio Posts" },
  { id: "services", label: "Services" },
  { id: "ideas", label: "Ideas & Collabs" },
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
  creator: {
    id?: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    disciplines?: string[];
  };
  createdAt?: string;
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

export interface ExplorePostItem {
  id: string;
  kind: "Process Log" | "Critique Request" | "Milestone" | "Studio Note" | string;
  title?: string;
  content: string;
  discipline?: string;
  coverUrl?: string | null;
  coverAlt?: string;
  tags?: string[];
  likesCount?: number;
  commentsCount?: number;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl?: string | null;
  createdAt?: string;
}

export interface ExploreServiceItem {
  id: string;
  title: string;
  shortDescription: string;
  category: string;
  coverUrl?: string | null;
  coverAlt?: string;
  priceDisplay: string;
  pricingModel?: "Fixed" | "Hourly" | "Starting At" | string;
  estimatedDuration: string;
  availabilityStatus: "Available" | "Limited Slots" | "Booked";
  creatorUsername: string;
  creatorDisplayName: string;
  creatorAvatarUrl?: string | null;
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
}

/**
 * Validates image URLs before passing them to `next/image`.
 * Permits leading-slash paths (excluding protocol-relative `//`), `http:`/`https:` URLs,
 * and safe raster `data:image/...;base64,...` URIs while rejecting bare filenames.
 */
export function sanitizeExploreImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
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
