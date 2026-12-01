export type FeedPostKind =
  | "Studio Note"
  | "Process Log"
  | "Critique Request"
  | "Milestone"
  | "Project Update";

export type FeedDiscipline =
  | "Illustration"
  | "Photography"
  | "Graphic Design"
  | "UI/UX"
  | "Animation"
  | "Writing"
  | "Digital Art"
  | "Ceramics & Print";

export type FeedDisciplineFilter = "All" | FeedDiscipline;
export type FeedStreamTab = "for-you" | "following" | "explore" | "latest" | "critiques" | "saved";
export type FeedSortOption = "recent" | "appreciated";

export interface FeedReplyItem {
  id: string;
  authorName: string;
  authorHandle: string;
  initials: string;
  tone: string;
  accent: string;
  avatarUrl?: string | null;
  createdAt: string;
  content: string;
}

export interface FeedCommentItem {
  id: string;
  authorName: string;
  authorHandle: string;
  initials: string;
  tone: string;
  accent: string;
  avatarUrl?: string | null;
  createdAt: string;
  content: string;
  likeCount: number;
  replies: FeedReplyItem[];
}

export interface FeedCreatorSummary {
  id: string;
  username: string;
  displayName: string;
  headline: string;
  bio: string;
  initials: string;
  avatarTone: string;
  avatarAccent: string;
  avatarUrl: string | null;
  primaryDiscipline: FeedDiscipline;
  disciplines: FeedDiscipline[];
  location: string;
  followersCount: number;
  projectsCount: number;
  defaultFollowing: boolean;
}

export interface FeedPostItem {
  id: string;
  kind: FeedPostKind;
  discipline: FeedDiscipline;
  authorUsername: string;
  title?: string;
  content: string;
  createdAt: string;
  sortOrder: number;
  projectRef?: {
    id: string;
    title: string;
    versionTag?: string;
  };
  imageUrl?: string | null;
  imageAlt?: string;
  excerptQuote?: string;
  tags: string[];
  likeCount: number;
  comments: FeedCommentItem[];
}

export interface CommunityHighlightItem {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  creatorUsername: string;
  creatorLabel: string;
  discipline: FeedDiscipline;
  accentTone: "sage" | "lavender" | "forest";
}

export interface MediaPresetOption {
  id: string;
  label: string;
  discipline: FeedDiscipline;
  imageUrl: string;
  alt: string;
}

export const FEED_DISCIPLINES: FeedDisciplineFilter[] = [
  "All",
  "Illustration",
  "Photography",
  "Graphic Design",
  "UI/UX",
  "Animation",
  "Writing",
  "Digital Art",
  "Ceramics & Print",
];

export const FEED_POST_KINDS: FeedPostKind[] = [
  "Studio Note",
  "Process Log",
  "Critique Request",
  "Milestone",
  "Project Update",
];

export const COMPOSER_MEDIA_PRESETS: MediaPresetOption[] = [
  {
    id: "preset-illustration",
    label: "Botanical Gouache",
    discipline: "Illustration",
    imageUrl: "/images/landing/artwork-illustration.jpg",
    alt: "Botanical eucalyptus gouache illustration with crescent moon and orbital arcs",
  },
  {
    id: "preset-photography",
    label: "Travertine Court",
    discipline: "Photography",
    imageUrl: "/images/landing/artwork-photography.jpg",
    alt: "Medium-format architectural study of sunlit limestone arches over still water",
  },
  {
    id: "preset-graphic",
    label: "Solstice Riso",
    discipline: "Graphic Design",
    imageUrl: "/images/landing/artwork-graphic-design.jpg",
    alt: "Minimalist Swiss-editorial exhibition poster on warm linen",
  },
  {
    id: "preset-uiux",
    label: "Editorial Tablet UI",
    discipline: "UI/UX",
    imageUrl: "/images/landing/artwork-uiux.jpg",
    alt: "Clean editorial reader UI showcased on tablet over travertine stone",
  },
  {
    id: "preset-animation",
    label: "Glasshouse Dusk",
    discipline: "Animation",
    imageUrl: "/images/landing/artwork-animation.jpg",
    alt: "Painted twilight glass conservatory frame glowing with lantern light",
  },
  {
    id: "preset-writing",
    label: "Chapbook Spread",
    discipline: "Writing",
    imageUrl: "/images/landing/artwork-writing.jpg",
    alt: "Cloth-bound studio notebook open on oatmeal linen beside brass fountain pen",
  },
];

export const FEED_CREATORS: Record<string, FeedCreatorSummary> = {};

export const INITIAL_FEED_POSTS: FeedPostItem[] = [];

export const SUGGESTED_CREATOR_HANDLES: string[] = [];

export const COMMUNITY_HIGHLIGHTS: CommunityHighlightItem[] = [];
