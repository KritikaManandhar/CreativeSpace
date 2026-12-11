/**
 * CreativeSpace Media & Embed Utilities
 *
 * Provides extraction, validation, and embed generation for external media:
 * - YouTube: video ID extraction, high-res thumbnail previews, privacy-enhanced embedded players.
 * - SoundCloud: track validation and responsive embed players with no autoplay on load.
 * - Live Website: deployed project URLs and customizable external links.
 */

export const DEFAULT_UPLOADCARE_CDN_BASE = "https://2pgeqowwl7.ucarecd.net";

const UPLOADCARE_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves the active Uploadcare CDN origin, falling back to the project's
 * Uploadcare subdomain when env configuration is missing or still points at the
 * legacy generic ucarecdn.com host.
 */
export function resolveUploadcareCdnBase(): string {
  const raw = process.env.NEXT_PUBLIC_UPLOADCARE_CDN_BASE?.trim();
  if (!raw) return DEFAULT_UPLOADCARE_CDN_BASE;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return DEFAULT_UPLOADCARE_CDN_BASE;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === "ucarecdn.com" || host === "www.ucarecdn.com") {
      return DEFAULT_UPLOADCARE_CDN_BASE;
    }
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return DEFAULT_UPLOADCARE_CDN_BASE;
  }
}

/**
 * Rewrites legacy generic `ucarecdn.com/<uuid>/...` URLs onto the active
 * project-specific Uploadcare CDN host so stored and hydrated images resolve reliably.
 */
export function normalizeUploadcareCdnUrl(rawUrl: string): string;
export function normalizeUploadcareCdnUrl(rawUrl: null | undefined): null;
export function normalizeUploadcareCdnUrl(rawUrl: string | null | undefined): string | null;
export function normalizeUploadcareCdnUrl(
  rawUrl: string | null | undefined
): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== "ucarecdn.com" && host !== "www.ucarecdn.com") {
      return trimmed;
    }
    const hasUuid = parsed.pathname
      .split("/")
      .filter(Boolean)
      .some((seg) => UPLOADCARE_UUID_REGEX.test(seg));
    if (!hasUuid) return trimmed;
    return `${resolveUploadcareCdnBase()}${parsed.pathname}${parsed.search}`;
  } catch {
    return trimmed;
  }
}

/**
 * Extract YouTube 11-character video ID from varied URL formats:
 * - https://www.youtube.com/watch?v=dQw4w9WgXcQ
 * - https://youtu.be/dQw4w9WgXcQ
 * - https://www.youtube.com/embed/dQw4w9WgXcQ
 * - https://www.youtube.com/shorts/dQw4w9WgXcQ
 * - https://m.youtube.com/watch?v=dQw4w9WgXcQ
 * - Plain video ID (11 chars)
 */
export function extractYouTubeId(urlOrId: string | null | undefined): string | null {
  if (!urlOrId || typeof urlOrId !== "string") return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;

  // If already a clean 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    // Regex matching standard YouTube patterns
    const regex = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?/\s]{11})/i;
    const match = trimmed.match(regex);
    if (match && match[1]) {
      return match[1];
    }

    // Secondary fallback using URL search params
    if (trimmed.includes("youtube.com")) {
      const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
      const v = parsed.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
        return v;
      }
    }
  } catch {
    // Malformed URL
    return null;
  }

  return null;
}

/**
 * Generate standard YouTube thumbnail URL for a given video ID or YouTube URL.
 */
export function getYouTubeThumbnail(
  urlOrId: string | null | undefined,
  quality: "hq" | "maxres" | "mq" = "hq"
): string | null {
  const videoId = extractYouTubeId(urlOrId);
  if (!videoId) return null;

  if (quality === "maxres") {
    return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
  }
  if (quality === "mq") {
    return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
  }
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * Generate privacy-enhanced YouTube embed player URL with no autoplay on load.
 * When user explicitly plays inside CreativeSpace, autoplay can be enabled on click.
 */
export function getYouTubeEmbedUrl(
  urlOrId: string | null | undefined,
  autoplay: boolean = false
): string | null {
  const videoId = extractYouTubeId(urlOrId);
  if (!videoId) return null;
  const autoplayParam = autoplay ? "1" : "0";
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=${autoplayParam}&rel=0&modestbranding=1`;
}

/**
 * Check if a URL belongs to SoundCloud.
 */
export function isSoundCloudUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim().toLowerCase();
  return (
    (trimmed.includes("soundcloud.com") || trimmed.includes("snd.sc")) &&
    /^https?:\/\//i.test(trimmed)
  );
}

/**
 * Generate embedded SoundCloud player URL.
 * Strictly defaults to auto_play=false to satisfy no autoplay requirements.
 */
export function getSoundCloudEmbedUrl(
  trackUrl: string | null | undefined,
  autoPlay: boolean = false
): string | null {
  if (!trackUrl || !isSoundCloudUrl(trackUrl)) return null;
  const encoded = encodeURIComponent(trackUrl.trim());
  return `https://w.soundcloud.com/player/?url=${encoded}&color=%23203b35&auto_play=${autoPlay}&hide_related=true&show_comments=true&show_user=true&show_reposts=false&show_teaser=false`;
}

/**
 * Validate deployed website URL for live web/application projects.
 */
export function isDeployedWebsiteUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Check if the cover image is a default placeholder or a custom user-chosen image.
 */
export function isDefaultPlaceholderCover(coverUrl: string | null | undefined): boolean {
  if (!coverUrl) return true;
  const lower = coverUrl.toLowerCase();
  return (
    lower.includes("artwork-illustration.jpg") ||
    lower.includes("artwork-animation.jpg") ||
    lower.includes("artwork-ceramics.jpg") ||
    lower.includes("artwork-3d.jpg") ||
    lower.includes("artwork-photography.jpg") ||
    lower.includes("artwork-writing.jpg")
  );
}

export interface ProjectPreviewMediaInfo {
  coverUrl: string | null;
  isYouTubeThumbnail: boolean;
  isAudioPlaceholder: boolean;
  hasYouTubeVideo: boolean;
  youtubeId: string | null;
  hasSoundCloud: boolean;
  soundCloudUrl: string | null;
  hasLiveWebsite: boolean;
  liveWebsiteUrl: string | null;
  liveWebsiteLabel: string;
}

/**
 * Resolve display media priority for project cards & modals:
 * 1. If custom cover image uploaded/chosen, prioritize it.
 * 2. If project has YouTube video & no custom cover image, automatically use YouTube thumbnail.
 * 3. If audio-only project with no cover image, flag for audio-themed placeholder.
 * 4. Detect live website presence.
 */
export function resolveProjectPreviewMedia(project: {
  coverUrl?: string | null;
  discipline?: string;
  externalUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  galleryAssets?: Array<{
    mediaType?: string;
    mediaUrl?: string; downloadUrl?: string | null; isCover?: boolean;
    posterUrl?: string;
  }>;
}): ProjectPreviewMediaInfo {
  const meta = (project.metadata || {}) as Record<string, unknown>;

  // Check for YouTube video in metadata, galleryAssets, or externalUrl
  let youtubeId: string | null = null;
  if (typeof meta.youtubeUrl === "string") {
    youtubeId = extractYouTubeId(meta.youtubeUrl);
  }
  if (!youtubeId && typeof meta.youtubeVideoId === "string") {
    youtubeId = extractYouTubeId(meta.youtubeVideoId);
  }
  if (!youtubeId && Array.isArray(project.galleryAssets)) {
    for (const a of project.galleryAssets) {
      if (a.mediaType === "video" && a.mediaUrl) {
        const extracted = extractYouTubeId(a.mediaUrl);
        if (extracted) {
          youtubeId = extracted;
          break;
        }
      }
    }
  }

  // Check for SoundCloud audio
  let soundCloudUrl: string | null = null;
  if (typeof meta.soundCloudUrl === "string" && isSoundCloudUrl(meta.soundCloudUrl)) {
    soundCloudUrl = meta.soundCloudUrl.trim();
  }
  if (!soundCloudUrl && Array.isArray(project.galleryAssets)) {
    for (const a of project.galleryAssets) {
      if (a.mediaType === "audio" && a.mediaUrl && isSoundCloudUrl(a.mediaUrl)) {
        soundCloudUrl = a.mediaUrl.trim();
        break;
      }
    }
  }

  // Check for Live Website URL
  const rawExternal =
    (typeof project.externalUrl === "string" && project.externalUrl) ||
    (typeof meta.externalUrl === "string" && meta.externalUrl) ||
    (typeof meta.projectUrl === "string" && meta.projectUrl) ||
    (typeof meta.deployedUrl === "string" && meta.deployedUrl) ||
    null;

  const hasLiveWebsite = Boolean(rawExternal && isDeployedWebsiteUrl(rawExternal));
  const rawLabel =
    (typeof meta.externalUrlLabel === "string" && meta.externalUrlLabel) ||
    (typeof meta.projectUrlLabel === "string" && meta.projectUrlLabel) ||
    "View Live Project";

  // Check audio only
  const isAudioDiscipline =
    project.discipline?.toLowerCase().includes("music") ||
    project.discipline?.toLowerCase().includes("audio") ||
    project.discipline?.toLowerCase().includes("sound");

  const hasOnlyAudioAssets =
    Boolean(soundCloudUrl) &&
    !youtubeId &&
    (!project.galleryAssets ||
      project.galleryAssets.every((a) => a.mediaType === "audio" || !a.mediaType));

  // Cover image determination
  const rawCover = normalizeUploadcareCdnUrl(project.coverUrl?.trim() || null);
  const isDefault = isDefaultPlaceholderCover(rawCover);
  const galleryCoverUrl =
    (Array.isArray(project.galleryAssets)
      ? project.galleryAssets.find(
          (a) =>
            a?.isCover &&
            a?.mediaType === "image" &&
            typeof (a?.mediaUrl || a?.downloadUrl) === "string" &&
            !isDefaultPlaceholderCover(a?.mediaUrl || a?.downloadUrl)
        ) ||
        project.galleryAssets.find(
          (a) =>
            a?.mediaType === "image" &&
            typeof (a?.mediaUrl || a?.downloadUrl) === "string" &&
            !isDefaultPlaceholderCover(a?.mediaUrl || a?.downloadUrl)
        )
      : undefined) || null;
  const resolvedGalleryCover = normalizeUploadcareCdnUrl(
    galleryCoverUrl?.mediaUrl || galleryCoverUrl?.downloadUrl || null
  );

  let finalCoverUrl: string | null = rawCover;
  let isYouTubeThumbnail = false;
  let isAudioPlaceholder = false;

  if (rawCover && !isDefault) {
    // Creator explicitly uploaded / set a custom cover image -> highest priority!
    finalCoverUrl = rawCover;
  } else if (youtubeId) {
    // Creator provided a YouTube video without a custom cover -> use YouTube thumbnail!
    finalCoverUrl = getYouTubeThumbnail(youtubeId, "hq");
    isYouTubeThumbnail = true;
  } else if (resolvedGalleryCover) { finalCoverUrl = resolvedGalleryCover; } else if (rawCover) {
    // Keep preset cover
    finalCoverUrl = rawCover;
  } else if (isAudioDiscipline || hasOnlyAudioAssets) {
    // Audio-themed placeholder
    isAudioPlaceholder = true;
    finalCoverUrl = null;
  }

  return {
    coverUrl: finalCoverUrl,
    isYouTubeThumbnail,
    isAudioPlaceholder,
    hasYouTubeVideo: Boolean(youtubeId),
    youtubeId,
    hasSoundCloud: Boolean(soundCloudUrl),
    soundCloudUrl,
    hasLiveWebsite,
    liveWebsiteUrl: hasLiveWebsite ? rawExternal : null,
    liveWebsiteLabel: rawLabel,
  };
}
