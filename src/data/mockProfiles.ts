import { sanitizeExternalUrl } from "@/lib/features/profile";

export type ProfilePerspective = "owner" | "visitor";

export type CoverThemeId =
  | "conservatory"
  | "travertine"
  | "solstice"
  | "celestial"
  | "botanical";

export interface CoverPresetOption {
  id: CoverThemeId;
  label: string;
  subtitle: string;
  imageUrl: string | null;
  gradient: string;
}

export interface AvatarPresetOption {
  id: string;
  label: string;
  imageUrl: string | null;
}

export interface ProfileSocialUser {
  id: string;
  username: string;
  displayName: string;
  roleTitle: string;
  initials: string;
  avatarTone: string;
  avatarAccent: string;
  avatarUrl?: string | null;
  isFollowing: boolean;
}

export interface ProfileProjectVersion {
  version: string;
  label: string;
  date: string;
  status: "Draft" | "In Review" | "Approved" | "Final";
  note: string;
}

export interface ProjectGalleryAsset {
  id: string;
  projectId?: string;
  mediaType: "image" | "video" | "audio" | "document";
  mediaUrl: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  posterUrl?: string;
  caption?: string;
  youtubeId?: string;
  soundCloudUrl?: string;
  assetId?: string;
  downloadUrl?: string | null;
  isCover?: boolean;
}

export interface ProjectContributorItem {
  id?: string;
  name: string;
  role: string;
  username?: string;
  url?: string | null;
  urlLabel?: string | null;
  avatarUrl?: string | null;
}

export interface ProfileProjectItem {
  id: string;
  title: string;
  description: string;
  discipline: string;
  status: "Completed" | "InProgress" | "InReview";
  versionTag: string;
  featured: boolean;
  coverUrl: string;
  coverAlt: string;
  tags: string[];
  tools: string[];
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  collaborators: Array<{
    name: string;
    username: string;
    initials: string;
    tone: string;
    accent: string;
    role: string;
    url?: string | null;
    urlLabel?: string | null;
  }>;
  versions: ProfileProjectVersion[];
  // Structured creator management fields
  isPublished?: boolean;
  fullDescription?: string;
  background?: string;
  objectives?: string;
  creativeApproach?: string;
  galleryAssets?: ProjectGalleryAsset[];
  skills?: string[];
  projectType?: "Personal" | "Client" | "Academic";
  style?: string;
  duration?: string;
  completionDate?: string;
  canvasDimensions?: string;
  colorProfile?: string;
  externalUrl?: string;
  externalUrlLabel?: string;
  youtubeUrl?: string;
  soundCloudUrl?: string;
  deployedUrl?: string;
  contributors?: ProjectContributorItem[];
  metadata?: Record<string, unknown> | null;
}

export type PostKind = "Studio Note" | "Process Log" | "Critique Request" | "Milestone";

export interface ProfilePostComment {
  id: string;
  authorName: string;
  authorHandle: string;
  initials: string;
  tone: string;
  accent: string;
  createdAt: string;
  content: string;
}

export interface ProfilePostItem {
  id: string;
  kind: PostKind;
  title?: string;
  content: string;
  createdAt: string;
  projectRef?: {
    id: string;
    title: string;
    versionTag?: string;
  };
  imageUrl?: string | null;
  imageAlt?: string;
  tags: string[];
  likeCount: number;
  comments: ProfilePostComment[];
  status?: "Draft" | "Published" | "Archived";
  visibility?: "Public" | "FollowersOnly" | "CollaboratorsOnly" | "Private";
}

export type ServiceAvailabilityStatus = "Available" | "Limited Slots" | "Paused";
export type ServicePricingModel = "Starting at" | "Fixed price";

export interface ProfileServiceItem {
  id: string;
  title: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  coverUrl: string;
  coverAlt: string;
  pricingModel: ServicePricingModel;
  priceAmount: number;
  currency: string;
  estimatedDuration: string;
  availabilityStatus: ServiceAvailabilityStatus;
  availabilityDetail: string;
  sessionFormat: string;
  minNotice: string;
  revisionsIncluded: string;
  deliverables: string[];
  isPublished: boolean;
  durationMinutes?: number;
  bufferMinutes?: number;
  minNoticeHours?: number;
  maxAdvanceDays?: number;
  availabilitySlots?: string[];
}

export type ProfileIdeaStage =
  | "Spark"
  | "Concept & Moodboard"
  | "Active Production"
  | "Review & Polish"
  | "Completed";

export interface ProfileIdeaContributor {
  name: string;
  username: string;
  initials: string;
  tone: string;
  accent: string;
  role: string;
}

export interface ProfileIdeaItem {
  id: string;
  title: string;
  spark: string;
  discipline: string;
  stage: ProfileIdeaStage;
  stageProgress: number;
  leadName: string;
  leadUsername: string;
  contributors: ProfileIdeaContributor[];
  tags: string[];
  lastUpdate: string;
  nextMilestone: string;
}

export interface UserProfileRecord {
  id: string;
  username: string;
  displayName: string;
  headline: string;
  bio: string;
  location: string;
  timezone: string;
  joinedAt: string;
  openToCollab: boolean;
  studioStatus: string;
  avatarUrl: string | null;
  avatarInitials: string;
  avatarTone: string;
  avatarAccent: string;
  coverUrl: string | null;
  coverPreset: CoverThemeId;
  disciplines: string[];
  tools: string[];
  socialLinks: Record<string, string>;
  stats: {
    projects: number;
    services: number;
    posts: number;
    ideas: number;
    followers: number;
    following: number;
    totalLikes: number;
    collaborations: number;
  };
  defaultPerspective: ProfilePerspective;
  projects: ProfileProjectItem[];
  services: ProfileServiceItem[];
  posts: ProfilePostItem[];
  ideas: Array<ProfileIdeaItem | any>;
  followersList: ProfileSocialUser[];
  followingList: ProfileSocialUser[];
}

export const COVER_PRESETS: CoverPresetOption[] = [
  {
    id: "conservatory",
    label: "Conservatory",
    subtitle: "Painted twilight glasshouse",
    imageUrl: "/images/landing/artwork-animation.jpg",
    gradient: "linear-gradient(135deg, #203B35 0%, #304D45 52%, #504E63 100%)",
  },
  {
    id: "travertine",
    label: "Travertine Court",
    subtitle: "Sunlit stone arches",
    imageUrl: "/images/landing/artwork-photography.jpg",
    gradient: "linear-gradient(135deg, #3A4741 0%, #7C796E 55%, #C8BDE0 100%)",
  },
  {
    id: "solstice",
    label: "Solstice Grid",
    subtitle: "Editorial exhibition print",
    imageUrl: "/images/landing/artwork-graphic-design.jpg",
    gradient: "linear-gradient(135deg, #203B35 0%, #5B7365 55%, #C8BDE0 100%)",
  },
  {
    id: "celestial",
    label: "Celestial Orbit",
    subtitle: "Deep forest & lavender mist",
    imageUrl: null,
    gradient:
      "radial-gradient(circle at 78% 24%, rgba(200, 189, 224, 0.36) 0%, transparent 45%), radial-gradient(circle at 22% 80%, rgba(157, 181, 165, 0.32) 0%, transparent 48%), linear-gradient(135deg, #162A26 0%, #203B35 55%, #2D4942 100%)",
  },
  {
    id: "botanical",
    label: "Botanical Sage",
    subtitle: "Soft morning sage & linen",
    imageUrl: null,
    gradient:
      "radial-gradient(circle at 26% 30%, rgba(246, 243, 235, 0.25) 0%, transparent 46%), radial-gradient(circle at 82% 72%, rgba(200, 189, 224, 0.28) 0%, transparent 50%), linear-gradient(135deg, #2B4B43 0%, #4E6D61 52%, #7D9989 100%)",
  },
];

export const AVATAR_PRESETS: AvatarPresetOption[] = [
  {
    id: "monogram",
    label: "Monogram Crest",
    imageUrl: null,
  },
  {
    id: "illustration",
    label: "Botanical Orbit",
    imageUrl: "/images/landing/artwork-illustration.jpg",
  },
  {
    id: "ceramics",
    label: "Kiln & Print",
    imageUrl: "/images/landing/artwork-ceramics.jpg",
  },
  {
    id: "digital",
    label: "Celadon Orb",
    imageUrl: "/images/landing/artwork-digital-art.jpg",
  },
  {
    id: "photography",
    label: "Travertine Light",
    imageUrl: "/images/landing/artwork-photography.jpg",
  },
];

export const PROFILE_DISCIPLINE_OPTIONS = [
  "Illustration",
  "Photography",
  "Graphic Design",
  "UI/UX",
  "Digital Art",
  "Animation",
  "Writing",
  "Ceramics & Print",
  "Music & Audio",
  "Creative Direction",
] as const;

export const SOCIAL_LINK_FIELDS = [
  { key: "website", label: "Personal Website", placeholder: "https://your-studio.example" },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/handle" },
  { key: "twitter", label: "X / Twitter", placeholder: "https://x.com/handle" },
  { key: "behance", label: "Behance", placeholder: "https://behance.net/handle" },
  { key: "dribbble", label: "Dribbble", placeholder: "https://dribbble.com/handle" },
  { key: "github", label: "GitHub", placeholder: "https://github.com/handle" },
] as const;

/**
 * Validates image sources used in local preview state.
 * Permits local /images/... assets, browser blob:/data:image raster uploads,
 * and http:/https: URLs while blocking SVG data URIs or script protocols.
 */
export function sanitizePreviewImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/images/")) return trimmed;
  if (trimmed.startsWith("blob:")) return trimmed;
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed);
}

export function formatServicePrice(service: Pick<ProfileServiceItem, "priceAmount" | "currency">): string {
  const code = (service.currency || "USD").trim().toUpperCase() || "USD";
  const amount = Number(service.priceAmount) || 0;
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    }).format(amount);
  } catch {
    const formattedNumber = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    }).format(amount);
    return `${code} ${formattedNumber}`;
  }
}

export function deriveInitials(displayName: string): string {
  const words = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "CS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export const MOCK_PROFILES: Record<string, UserProfileRecord> = {};

export const SAMPLE_PROFILE_LINKS: ReadonlyArray<{
  username: string;
  label: string;
  discipline: string;
}> = [];

function formatDisplayNameFromUsername(username: string): string {
  const cleaned = username
    .replace(/^@+/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!cleaned) return "CreativeSpace Member";
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Resolves a registered user profile for any `/profile/[username]` route.
 * Synthesizes an empty default user profile structure when not backed by DB records.
 */
export function resolveMockProfile(rawUsername: string): UserProfileRecord {
  const decoded = decodeURIComponent(rawUsername || "creator")
    .trim()
    .replace(/^@+/, "");
  const key = decoded.toLowerCase();

  if (MOCK_PROFILES[key]) {
    return structuredClone(MOCK_PROFILES[key]);
  }

  const displayName = formatDisplayNameFromUsername(decoded);
  const initials = deriveInitials(displayName);
  const safeHandle = decoded.replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase() || "creator";

  return {
    id: `user-${safeHandle}`,
    username: safeHandle,
    displayName,
    headline: "",
    bio: "",
    location: "",
    timezone: "UTC",
    joinedAt: "",
    openToCollab: false,
    studioStatus: "",
    avatarUrl: null,
    avatarInitials: initials,
    avatarTone: "#203B35",
    avatarAccent: "#C8BDE0",
    coverUrl: "/images/landing/artwork-animation.jpg",
    coverPreset: "conservatory",
    disciplines: [],
    tools: [],
    socialLinks: {},
    stats: {
      projects: 0,
      services: 0,
      posts: 0,
      ideas: 0,
      followers: 0,
      following: 0,
      totalLikes: 0,
      collaborations: 0,
    },
    defaultPerspective: "owner",
    projects: [],
    services: [],
    posts: [],
    ideas: [],
    followersList: [],
    followingList: [],
  };
}

const PUBLIC_IDEA_STATUSES = new Set(["Recruiting", "InProgress", "Completed"]);

/**
 * Determines whether a post should be shown in the active profile perspective.
 * In Public View ("visitor"), only Published + Public posts appear (matching non-owner public queries).
 */
export function isPostVisibleForPerspective(
  post: Pick<ProfilePostItem, "status" | "visibility">,
  perspective: ProfilePerspective
): boolean {
  if (perspective === "owner") return true;
  const status = post.status ?? "Published";
  const visibility = post.visibility ?? "Public";
  return status === "Published" && visibility === "Public";
}

/**
 * Determines whether an idea should be shown in the active profile perspective.
 * In Public View ("visitor"), Draft/Archived ideas are excluded (matching non-owner DB queries).
 */
export function isIdeaVisibleForPerspective(
  idea: { status?: string | null },
  perspective: ProfilePerspective
): boolean {
  if (perspective === "owner") return true;
  if (!idea.status) return true;
  return PUBLIC_IDEA_STATUSES.has(idea.status);
}
