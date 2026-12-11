"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  FileArchive,
  FileCode,
  FileText,
  Film,
  FolderKanban,
  Globe,
  Heart,
  Layers,
  Lightbulb,
  Maximize2,
  Music,
  Play,
  Sparkles,
  Tag,
  Target,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { FeedAvatar } from "@/components/ui/FeedAvatar";
import { deriveInitials, type ProfilePerspective } from "@/data/mockProfiles";
import { isSafePublicPreviewUrl } from "@/lib/activity";
import {
  extractYouTubeId,
  getYouTubeThumbnail,
  getYouTubeEmbedUrl,
  isSoundCloudUrl,
  getSoundCloudEmbedUrl,
  isDefaultPlaceholderCover,
} from "@/lib/media-embeds";
import {
  formatFileSize,
  getAssetMediaType,
  type AssetMediaType,
  type ProjectAsset,
} from "@/lib/features/assets";
import { sanitizeExternalUrl } from "@/lib/features/profile";
import {
  fetchProjectWithAssets,
  type ProjectDetailData,
} from "@/lib/features/project-detail";
import {
  resolveSafeCardMediaUrl,
  type ProfileDisplayProject,
} from "./ProfileProjectCard";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";

interface ProjectDetailModalProps {
  project: ProfileDisplayProject | null;
  relatedProjects?: ProfileDisplayProject[];
  creatorFallback?: {
    id?: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    disciplines?: string[];
  };
  perspective: ProfilePerspective;
  onSelectRelatedProject?: (project: ProfileDisplayProject) => void;
  onClose: () => void;
}

interface ResolvedGalleryAsset extends ProjectAsset {
  mediaType: AssetMediaType;
  mediaUrl: string | null;
  posterUrl: string | null;
  caption?: string | null;
}

interface CreditEntry {
  key: string;
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  role: string;
  url?: string | null;
  urlLabel?: string;
}

function resolveCreditLinkLabel(
  url: string,
  role?: string,
  customLabel?: string | null
): string {
  if (customLabel && customLabel.trim()) return customLabel.trim();
  const lowerUrl = url.toLowerCase();
  const lowerRole = (role || "").toLowerCase();

  if (
    lowerUrl.includes("portfolio") ||
    lowerUrl.includes("behance") ||
    lowerUrl.includes("dribbble") ||
    lowerUrl.includes("artstation") ||
    lowerRole.includes("design") ||
    lowerRole.includes("art") ||
    lowerRole.includes("illustrat")
  ) {
    return "View Portfolio";
  }

  if (
    lowerUrl.includes("github") ||
    lowerUrl.includes("gitlab") ||
    lowerUrl.includes("commit") ||
    lowerUrl.includes("pull") ||
    lowerUrl.includes("contribution") ||
    lowerRole.includes("developer") ||
    lowerRole.includes("engineer")
  ) {
    return "View Contribution";
  }

  return "View Website";
}

function isSafeResolvedUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const external = sanitizeExternalUrl(trimmed);
  if (external) return external;

  if (isSafePublicPreviewUrl(trimmed)) return trimmed;

  return null;
}

function pickMetadataString(
  meta: Record<string, unknown> | null | undefined,
  keys: string[]
): string | null {
  if (!meta || typeof meta !== "object") return null;
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

function pickMetadataTextOrList(
  meta: Record<string, unknown> | null | undefined,
  keys: string[]
): string | string[] | null {
  if (!meta || typeof meta !== "object") return null;
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
    if (Array.isArray(val)) {
      const cleaned = val
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  }
  return null;
}

function extractDelimitedTokens(
  meta: Record<string, unknown> | null | undefined,
  keys: string[]
): string[] {
  if (!meta || typeof meta !== "object") return [];
  const results: string[] = [];
  for (const key of keys) {
    const val = meta[key];
    if (Array.isArray(val)) {
      for (const entry of val) {
        if (typeof entry === "string" && entry.trim()) {
          results.push(entry.trim());
        }
      }
    } else if (typeof val === "string" && val.trim()) {
      const parts = val
        .split(/,|(?:\s+&\s+)|(?:\s*;\s*)/)
        .map((part) => part.trim())
        .filter(Boolean);
      results.push(...parts);
    }
  }
  return results;
}

function formatDisplayDate(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatStatusLabel(status: string | null | undefined): string | null {
  switch (status) {
    case "Completed":
      return "Completed";
    case "InProgress":
      return "In Progress";
    case "InReview":
      return "In Review";
    case "Idea":
      return "Concept";
    case "Archived":
      return "Archived";
    default:
      return status || null;
  }
}

function formatRoleLabel(role: string): string {
  switch (role) {
    case "ClientReviewer":
      return "Client Reviewer";
    case "Collaborator":
      return "Collaborator";
    case "Owner":
      return "Creator";
    default:
      return role;
  }
}

function resolveDocumentBadge(asset: ProjectAsset): {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const mime = (asset.mimeType || "").toLowerCase();
  const ext = asset.fileName?.split(".").pop()?.toLowerCase() || "";

  if (mime === "application/pdf" || ext === "pdf") {
    return { label: "PDF", Icon: FileText };
  }
  if (mime.includes("zip") || ext === "zip" || ext === "rar") {
    return { label: "Archive", Icon: FileArchive };
  }
  if (mime === "application/json" || ext === "json") {
    return { label: "JSON", Icon: FileCode };
  }
  if (mime === "text/markdown" || ext === "md") {
    return { label: "Markdown", Icon: FileText };
  }
  if (mime.includes("word") || ext === "doc" || ext === "docx") {
    return { label: "Document", Icon: FileText };
  }
  return { label: ext ? ext.toUpperCase() : "File", Icon: FileText };
}

function inferGalleryMimeType(mediaType: AssetMediaType, url?: string | null): string {
  if (mediaType === "video") return "video/mp4";
  if (mediaType === "audio") return "audio/mpeg";
  if (mediaType === "document") {
    if (url?.toLowerCase().endsWith(".pdf")) return "application/pdf";
    return "application/octet-stream";
  }
  return "image/jpeg";
}

function extractDisplayHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function ProjectDetailModal({
  project,
  creatorFallback,
  perspective,
  onClose,
}: ProjectDetailModalProps) {
  const isOpen = Boolean(project);
  const titleId = useId();
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const [detail, setDetail] = useState<ProjectDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [isPlayingHeaderVideo, setIsPlayingHeaderVideo] = useState(false);
  const [activePlayingVideoId, setActivePlayingVideoId] = useState<string | null>(null);

  // Scroll-position-preserving body lock
  useEffect(() => {
    if (!isOpen) return;

    const savedScrollY = window.scrollY;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      if (Math.abs(window.scrollY - savedScrollY) > 1) {
        window.scrollTo({ top: savedScrollY, behavior: "auto" });
      }
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  // Escape handling (lightbox first, then modal)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxIndex !== null) {
          e.stopPropagation();
          setLightboxIndex(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, lightboxIndex, onClose]);

  // Fetch full DB project + signed storage assets when project opens
  useEffect(() => {
    if (!project?.id) {
      setDetail(null);
      setDetailError(null);
      setLoadingDetail(false);
      setLightboxIndex(null);
      return;
    }

    let cancelled = false;
    setDetail(null);
    setDetailError(null);
    setLoadingDetail(true);
    setLightboxIndex(null);
    setFailedImageIds({});

    modalBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setIsPlayingHeaderVideo(false);
    setActivePlayingVideoId(null);

    fetchProjectWithAssets(project.id)
      .then((data) => {
        if (cancelled) return;
        if (perspective === "visitor" && data.visibility !== "Public") {
          setDetailError("This project is not publicly visible.");
          setDetail(null);
          return;
        }
        setDetail(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (!project) {
          const msg =
            err instanceof Error ? err.message : "Failed to load project details";
          setDetailError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [project?.id, perspective]);

  // Merge authorized DB assets + metadata.galleryAssets (including external YouTube/SoundCloud/URL entries)
  const publishedAssets = useMemo<ResolvedGalleryAsset[]>(() => {
    const meta = (detail?.metadata || project?.metadata || {}) as Record<string, unknown>;
    const rawYoutube =
      (typeof meta.youtubeUrl === "string" && meta.youtubeUrl) ||
      (typeof project?.youtubeUrl === "string" && project.youtubeUrl) ||
      null;
    const rawSoundCloud =
      (typeof meta.soundCloudUrl === "string" && meta.soundCloudUrl) ||
      (typeof project?.soundCloudUrl === "string" && project.soundCloudUrl) ||
      null;

    type RawGalleryItem = {
      id?: string;
      assetId?: string;
      fileName?: string;
      mediaType?: AssetMediaType;
      mediaUrl?: string | null;
      downloadUrl?: string | null;
      posterUrl?: string | null;
      caption?: string | null;
      fileSize?: number;
      mimeType?: string;
      youtubeId?: string | null;
      soundCloudUrl?: string | null;
    };

    const metaGallery: RawGalleryItem[] = Array.isArray(meta.galleryAssets)
      ? (meta.galleryAssets as RawGalleryItem[])
      : Array.isArray(project?.galleryAssets)
      ? (project.galleryAssets as RawGalleryItem[])
      : [];

    if (!detail) {
      const localResolved: ResolvedGalleryAsset[] = [];
      for (let i = 0; i < metaGallery.length; i++) {
        const item = metaGallery[i];
        const candidateUrl = item?.mediaUrl || item?.downloadUrl || null;
        if (!candidateUrl) continue;
        const safeUrl =
          extractYouTubeId(candidateUrl) || isSoundCloudUrl(candidateUrl)
            ? candidateUrl
            : isSafeResolvedUrl(candidateUrl);
        if (!safeUrl) continue;

        const mediaType = item.mediaType || "image";
        localResolved.push({
          id: item.assetId || item.id || `local-asset-${i}`,
          projectId: project?.id || "",
          versionId: null,
          fileName: item.fileName || `Asset ${i + 1}`,
          mimeType: item.mimeType || inferGalleryMimeType(mediaType, safeUrl),
          fileSize: item.fileSize || 0,
          thumbnailPath: null,
          downloadUrl: safeUrl,
          createdAt: "",
          mediaType,
          mediaUrl: safeUrl,
          posterUrl:
            item.posterUrl || (mediaType === "image" ? safeUrl : null),
          caption: item.caption || null,
        });
      }

      if (
        rawYoutube &&
        !localResolved.some(
          (a) =>
            a.mediaUrl === rawYoutube ||
            (extractYouTubeId(a.mediaUrl) &&
              extractYouTubeId(a.mediaUrl) === extractYouTubeId(rawYoutube))
        )
      ) {
        const yId = extractYouTubeId(rawYoutube);
        localResolved.push({
          id: `yt-${project?.id || "video"}`,
          projectId: project?.id || "",
          versionId: null,
          fileName: `${project?.title || "Video"} (YouTube Video)`,
          mimeType: "video/mp4",
          fileSize: 0,
          thumbnailPath: yId ? getYouTubeThumbnail(yId, "hq") : null,
          downloadUrl: rawYoutube,
          createdAt: "",
          mediaType: "video",
          mediaUrl: rawYoutube,
          posterUrl: yId ? getYouTubeThumbnail(yId, "hq") : null,
        });
      }

      if (
        rawSoundCloud &&
        isSoundCloudUrl(rawSoundCloud) &&
        !localResolved.some((a) => a.mediaUrl === rawSoundCloud)
      ) {
        localResolved.push({
          id: `sc-${project?.id || "audio"}`,
          projectId: project?.id || "",
          versionId: null,
          fileName: `${project?.title || "Audio"} (SoundCloud Track)`,
          mimeType: "audio/mpeg",
          fileSize: 0,
          thumbnailPath: null,
          downloadUrl: rawSoundCloud,
          createdAt: "",
          mediaType: "audio",
          mediaUrl: rawSoundCloud,
          posterUrl: null,
        });
      }

      return localResolved;
    }

    // Build authorized DB asset lookup (strictly Approved/Final version assets OR explicit cover/preview)
    const metaDetail = (detail.metadata || {}) as Record<string, unknown>;
    const previewAssetIds = new Set(
      [metaDetail.coverAssetId, metaDetail.previewAssetId].filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0
      )
    );
    const publishedVersionIds = new Set(
      (detail.versions || [])
        .filter((v) => v.status === "Approved" || v.status === "Final")
        .map((v) => v.id)
    );

    const rawAssetById = new Map<string, ProjectAsset>();
    for (const a of detail.assets || []) {
      rawAssetById.set(a.id, a);
    }
    for (const v of detail.versions || []) {
      for (const va of v.assets || []) {
        const existing = rawAssetById.get(va.id);
        rawAssetById.set(va.id, {
          ...va,
          downloadUrl: existing?.downloadUrl || va.downloadUrl || null,
          thumbnailPath: existing?.thumbnailPath || va.thumbnailPath || null,
        });
      }
    }

    const authorizedById = new Map<string, ResolvedGalleryAsset>();
    for (const asset of Array.from(rawAssetById.values())) {
      const isPublishedVersion = Boolean(
        asset.versionId && publishedVersionIds.has(asset.versionId)
      );
      const isExplicitPreview = Boolean(
        previewAssetIds.has(asset.id) &&
          (!asset.versionId || publishedVersionIds.has(asset.versionId))
      );

      if (!isPublishedVersion && !isExplicitPreview) continue;

      const mediaUrl =
        isSafeResolvedUrl(asset.downloadUrl) ||
        (asset.thumbnailPath && isSafePublicPreviewUrl(asset.thumbnailPath)
          ? asset.thumbnailPath.trim()
          : null);

      const posterUrl =
        asset.thumbnailPath && isSafePublicPreviewUrl(asset.thumbnailPath)
          ? asset.thumbnailPath.trim()
          : null;

      authorizedById.set(asset.id, {
        ...asset,
        mediaType: getAssetMediaType(asset),
        mediaUrl,
        posterUrl,
      });
    }

    const resolved: ResolvedGalleryAsset[] = [];
    const consumedAssetIds = new Set<string>();

    // Preserve creator gallery ordering & external URL items
    for (let i = 0; i < metaGallery.length; i++) {
      const item = metaGallery[i];
      if (!item || typeof item !== "object") continue;

      if (item.assetId) {
        const authorized = authorizedById.get(item.assetId);
        if (!authorized) continue; // Strictly hide unapproved/unversioned storage assets
        consumedAssetIds.add(item.assetId);
        resolved.push({
          ...authorized,
          fileName: item.fileName || authorized.fileName,
          caption: item.caption || null,
        });
        continue;
      }

      const candidateUrl =
        item.soundCloudUrl ||
        item.mediaUrl ||
        item.downloadUrl ||
        (item.youtubeId ? `https://www.youtube.com/watch?v=${item.youtubeId}` : null);
      if (!candidateUrl) continue;

      const isYt = Boolean(extractYouTubeId(candidateUrl));
      const isSc = isSoundCloudUrl(candidateUrl);
      const safeUrl = isYt || isSc ? candidateUrl : isSafeResolvedUrl(candidateUrl);
      if (!safeUrl) continue;

      const mediaType: AssetMediaType = isYt
        ? "video"
        : isSc
        ? "audio"
        : item.mediaType || "image";
      const yId = isYt ? extractYouTubeId(safeUrl) : null;

      resolved.push({
        id: item.id || `gallery-url-${i}`,
        projectId: detail.id,
        versionId: null,
        fileName: item.fileName || `Asset ${i + 1}`,
        mimeType: item.mimeType || inferGalleryMimeType(mediaType, safeUrl),
        fileSize: item.fileSize || 0,
        thumbnailPath: yId ? getYouTubeThumbnail(yId, "hq") : null,
        downloadUrl: safeUrl,
        createdAt: "",
        mediaType,
        mediaUrl: safeUrl,
        posterUrl:
          item.posterUrl ||
          (yId ? getYouTubeThumbnail(yId, "hq") : mediaType === "image" ? safeUrl : null),
        caption: item.caption || null,
      });
    }

    // Append any authorized DB assets not referenced in meta.galleryAssets
    for (const [assetId, asset] of Array.from(authorizedById.entries())) {
      if (!consumedAssetIds.has(assetId)) {
        resolved.push(asset);
      }
    }

    if (
      rawYoutube &&
      !resolved.some(
        (a) =>
          a.mediaUrl === rawYoutube ||
          (extractYouTubeId(a.mediaUrl) &&
            extractYouTubeId(a.mediaUrl) === extractYouTubeId(rawYoutube))
      )
    ) {
      const yId = extractYouTubeId(rawYoutube);
      resolved.push({
        id: `yt-${detail.id}`,
        projectId: detail.id,
        versionId: null,
        fileName: `${detail.title || "Video"} (YouTube Video)`,
        mimeType: "video/mp4",
        fileSize: 0,
        thumbnailPath: yId ? getYouTubeThumbnail(yId, "hq") : null,
        downloadUrl: rawYoutube,
        createdAt: "",
        mediaType: "video",
        mediaUrl: rawYoutube,
        posterUrl: yId ? getYouTubeThumbnail(yId, "hq") : null,
      });
    }

    if (
      rawSoundCloud &&
      isSoundCloudUrl(rawSoundCloud) &&
      !resolved.some((a) => a.mediaUrl === rawSoundCloud)
    ) {
      resolved.push({
        id: `sc-${detail.id}`,
        projectId: detail.id,
        versionId: null,
        fileName: `${detail.title || "Audio"} (SoundCloud Track)`,
        mimeType: "audio/mpeg",
        fileSize: 0,
        thumbnailPath: null,
        downloadUrl: rawSoundCloud,
        createdAt: "",
        mediaType: "audio",
        mediaUrl: rawSoundCloud,
        posterUrl: null,
      });
    }

    return resolved;
  }, [detail, project]);

  const images = useMemo(
    () =>
      publishedAssets.filter(
        (a) => a.mediaType === "image" && Boolean(a.mediaUrl) && !failedImageIds[a.id]
      ),
    [publishedAssets, failedImageIds]
  );

  const videos = useMemo(
    () => publishedAssets.filter((a) => a.mediaType === "video"),
    [publishedAssets]
  );

  const audios = useMemo(
    () => publishedAssets.filter((a) => a.mediaType === "audio"),
    [publishedAssets]
  );

  const documents = useMemo(
    () => publishedAssets.filter((a) => a.mediaType === "document"),
    [publishedAssets]
  );

  // Header cover media resolution (respects custom cover asset/URL first, then YouTube, then gallery images, then preset)
  const headerCover = useMemo(() => {
    const meta = (detail?.metadata || project?.metadata || {}) as Record<string, unknown>;
    const explicitId =
      pickMetadataString(meta, ["coverAssetId", "previewAssetId"]) || null;

    if (explicitId) {
      const explicitAsset = publishedAssets.find(
        (a) =>
          a.id === explicitId &&
          (a.mediaType === "image" || a.mediaType === "video") &&
          Boolean(a.mediaUrl) &&
          !failedImageIds[a.id]
      );
      if (explicitAsset) return explicitAsset;
    }

    const customCoverCandidate = resolveSafeCardMediaUrl(
      pickMetadataString(meta, ["coverUrl"]) || project?.coverUrl || null
    );

    if (
      customCoverCandidate &&
      !isDefaultPlaceholderCover(customCoverCandidate) &&
      !failedImageIds["summary-cover"]
    ) {
      const matchedImage = images.find((img) => img.mediaUrl === customCoverCandidate);
      if (matchedImage) return matchedImage;
      return {
        id: "summary-cover",
        projectId: project?.id || "",
        versionId: null,
        fileName:
          pickMetadataString(meta, ["coverAlt"]) || project?.title || "Project cover",
        mimeType: "image/jpeg",
        fileSize: 0,
        mediaType: "image" as const,
        mediaUrl: customCoverCandidate,
        posterUrl: customCoverCandidate,
        createdAt: project?.createdAt || "",
      };
    }

    if (images[0]) return images[0];

    const firstPlayableVideo = videos.find((v) => Boolean(v.mediaUrl));
    if (firstPlayableVideo) return firstPlayableVideo;

    if (customCoverCandidate && !failedImageIds["summary-cover"]) {
      return {
        id: "summary-cover",
        projectId: project?.id || "",
        versionId: null,
        fileName:
          pickMetadataString(meta, ["coverAlt"]) || project?.title || "Project cover",
        mimeType: "image/jpeg",
        fileSize: 0,
        mediaType: "image" as const,
        mediaUrl: customCoverCandidate,
        posterUrl: customCoverCandidate,
        createdAt: project?.createdAt || "",
      };
    }

    return null;
  }, [detail?.metadata, project, publishedAssets, images, videos, failedImageIds]);

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null || images.length <= 1) return;
    const onArrow = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % images.length
        );
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + images.length) % images.length
        );
      }
    };
    window.addEventListener("keydown", onArrow);
    return () => window.removeEventListener("keydown", onArrow);
  }, [lightboxIndex, images.length]);

  if (!project) return null;

  const meta = (detail?.metadata || project.metadata || {}) as Record<string, unknown>;

  const displayTitle = detail?.title || project.title;
  const displayCategory = detail?.category || project.discipline;
  const displayStatus = formatStatusLabel(detail?.status || project.status);
  const projectType = pickMetadataString(meta, ["projectType", "type"]);
  const versionTag =
    pickMetadataString(meta, ["versionTag"]) ||
    project.versionTag ||
    null;

  const shortDescription = (detail?.description || project.description || "").trim();
  const explicitTagline = pickMetadataString(meta, [
    "tagline",
    "subtitle",
    "shortIntro",
    "introduction",
    "summary",
  ]);
  const fullDesc = pickMetadataString(meta, [
    "fullDescription",
    "fullOverview",
    "longDescription",
  ]);

  // Header intro shows explicit tagline or shortDescription (never lost even when fullDesc exists!)
  const headerIntro = explicitTagline || shortDescription || "";
  // Overview body shows fullDescription, or falls back to shortDescription only if not already identical to headerIntro
  const overviewNarrative = (
    fullDesc || (headerIntro ? "" : shortDescription)
  ).trim();

  const publicationDate = formatDisplayDate(
    pickMetadataString(meta, ["publishedAt", "publicationDate"]) ||
      detail?.createdAt ||
      project.createdAt
  );

  const creator = {
    id: detail?.creator?.id || project.creator?.id || creatorFallback?.id || "",
    username:
      detail?.creator?.username ||
      project.creator?.username ||
      creatorFallback?.username ||
      "",
    displayName:
      detail?.creator?.displayName ||
      project.creator?.displayName ||
      creatorFallback?.displayName ||
      "Creator",
    avatarUrl:
      detail?.creator?.avatarUrl ??
      project.creator?.avatarUrl ??
      creatorFallback?.avatarUrl ??
      null,
    bio: detail?.creator?.bio ?? project.creator?.bio ?? creatorFallback?.bio ?? null,
    disciplines:
      project.creator?.disciplines || creatorFallback?.disciplines || [],
  };

  const backgroundText = pickMetadataTextOrList(meta, [
    "background",
    "context",
    "backgroundContext",
    "projectBackground",
  ]);
  const objectivesValue = pickMetadataTextOrList(meta, [
    "objectives",
    "goals",
    "projectObjectives",
  ]);
  const conceptText = pickMetadataTextOrList(meta, [
    "creativeApproach",
    "concept",
    "approach",
    "creativeConcept",
    "processNotes",
  ]);
  const hasOverview = Boolean(
    overviewNarrative || backgroundText || objectivesValue || conceptText
  );
  const overviewPillars = [
    backgroundText
      ? {
          key: "background",
          label: "Background & Context",
          iconBgClass: "bg-[#9DB5A5]/25 text-[#203B35]",
          Icon: Layers,
          value: backgroundText,
        }
      : null,
    objectivesValue
      ? {
          key: "objectives",
          label: "Objectives & Goals",
          iconBgClass: "bg-[#203B35]/10 text-[#203B35]",
          Icon: Target,
          value: objectivesValue,
        }
      : null,
    conceptText
      ? {
          key: "concept",
          label: "Creative Concept & Approach",
          iconBgClass: "bg-[#C8BDE0]/35 text-[#203B35]",
          Icon: Lightbulb,
          value: conceptText,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  // Project Details metadata rows
  const detailRows: Array<{ label: string; value: string }> = [
    { label: "Category", value: displayCategory },
  ];
  if (projectType) detailRows.push({ label: "Project Type", value: projectType });
  if (displayStatus) detailRows.push({ label: "Progress Status", value: displayStatus });
  if (versionTag) detailRows.push({ label: "Version", value: versionTag });

  const duration = pickMetadataString(meta, ["duration", "projectDuration", "timeline"]);
  if (duration) detailRows.push({ label: "Duration", value: duration });

  const completionDate = formatDisplayDate(
    pickMetadataString(meta, ["completionDate", "completedAt"])
  );
  if (completionDate) {
    detailRows.push({ label: "Completion Date", value: completionDate });
  }
  if (publicationDate) {
    detailRows.push({ label: "Published", value: publicationDate });
  }

  const technicalSpecs: Array<{ label: string; value: string | null }> = [
    { label: "Style", value: pickMetadataString(meta, ["style"]) },
    { label: "Medium", value: pickMetadataString(meta, ["medium"]) },
    { label: "Format", value: pickMetadataString(meta, ["format"]) },
    { label: "Genre", value: pickMetadataString(meta, ["genre"]) },
    { label: "Platform", value: pickMetadataString(meta, ["platform"]) },
    { label: "Technique", value: pickMetadataString(meta, ["technique"]) },
    { label: "Resolution", value: pickMetadataString(meta, ["resolution"]) },
    { label: "Aspect Ratio", value: pickMetadataString(meta, ["aspectRatio"]) },
    {
      label: "Frame Rate",
      value:
        meta.fps !== undefined && meta.fps !== null && String(meta.fps).trim()
          ? `${meta.fps} fps`
          : meta.frameRate !== undefined &&
            meta.frameRate !== null &&
            String(meta.frameRate).trim()
          ? `${meta.frameRate} fps`
          : null,
    },
    {
      label: "Tempo",
      value:
        meta.bpm !== undefined && meta.bpm !== null && String(meta.bpm).trim()
          ? `${meta.bpm} BPM`
          : null,
    },
    { label: "Musical Key", value: pickMetadataString(meta, ["key"]) },
    { label: "Time Signature", value: pickMetadataString(meta, ["timeSignature"]) },
    { label: "Camera", value: pickMetadataString(meta, ["camera", "cameraRig"]) },
    { label: "Lens", value: pickMetadataString(meta, ["lens"]) },
    { label: "Aperture", value: pickMetadataString(meta, ["aperture"]) },
    {
      label: "ISO",
      value:
        meta.iso !== undefined && meta.iso !== null && String(meta.iso).trim()
          ? `${meta.iso}`
          : null,
    },
    { label: "Shutter Speed", value: pickMetadataString(meta, ["shutterSpeed"]) },
    { label: "Focal Length", value: pickMetadataString(meta, ["focalLength"]) },
    {
      label: "Canvas Dimensions",
      value:
        pickMetadataString(meta, ["canvasDimensions", "dimensions"]) ||
        (meta.canvasWidth && meta.canvasHeight
          ? `${meta.canvasWidth} × ${meta.canvasHeight} px`
          : null),
    },
    {
      label: "Color Profile",
      value: pickMetadataString(meta, ["colorProfile", "colorSpace", "colorPalette"]),
    },
    { label: "Grid System", value: pickMetadataString(meta, ["gridSystem"]) },
    { label: "Typography", value: pickMetadataString(meta, ["typography"]) },
    { label: "Language", value: pickMetadataString(meta, ["language"]) },
    {
      label: "Word Count",
      value:
        meta.wordCount || meta.wordCountTarget
          ? Number(meta.wordCount || meta.wordCountTarget).toLocaleString()
          : null,
    },
  ];

  for (const spec of technicalSpecs) {
    if (spec.value) {
      detailRows.push({ label: spec.label, value: spec.value });
    }
  }

  // Skills & Tools deduplication
  const seenToolKeys = new Set<string>();
  const toolPills: string[] = [];
  for (const t of [
    ...extractDelimitedTokens(meta, [
      "tools",
      "software",
      "toolsUsed",
      "daw",
      "designTool",
      "typefaces",
    ]),
    ...(project.tools || []),
  ]) {
    const key = t.toLowerCase();
    if (!seenToolKeys.has(key)) {
      seenToolKeys.add(key);
      toolPills.push(t);
    }
  }

  const seenSkillKeys = new Set<string>();
  const skillPills: string[] = [];
  for (const s of [
    ...extractDelimitedTokens(meta, ["skills", "skillsDemonstrated"]),
    ...(project.skills || []),
  ]) {
    const key = s.toLowerCase();
    if (!seenSkillKeys.has(key) && !seenToolKeys.has(key)) {
      seenSkillKeys.add(key);
      skillPills.push(s);
    }
  }

  const tagPills: string[] = [];
  const seenTagKeys = new Set<string>();
  for (const tag of detail?.tags || project.tags || []) {
    const cleaned = tag.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seenTagKeys.has(key) && !seenSkillKeys.has(key) && !seenToolKeys.has(key)) {
      seenTagKeys.add(key);
      tagPills.push(cleaned);
    }
  }

  const hasSkillsAndTools =
    toolPills.length > 0 || skillPills.length > 0 || tagPills.length > 0;

  // Main external project link / deployed website
  const mainProjectLink = sanitizeExternalUrl(
    pickMetadataString(meta, [
      "externalUrl",
      "deployedUrl",
      "projectUrl",
      "liveUrl",
      "siteUrl",
      "demoUrl",
      "url",
      "link",
    ]) ||
      project.externalUrl ||
      project.deployedUrl ||
      ((detail as unknown as Record<string, unknown>)?.projectUrl as string) ||
      null
  );

  const mainProjectLinkLabel =
    pickMetadataString(meta, [
      "externalUrlLabel",
      "projectUrlLabel",
      "linkLabel",
    ]) ||
    project.externalUrlLabel ||
    "Visit Live Project";

  // Credits & Contributors
  const creditEntries: CreditEntry[] = [];
  const seenCreditKeys = new Set<string>();

  if (detail?.collaborators) {
    for (const c of detail.collaborators) {
      if (c.role === "Owner" && c.userId === creator.id) continue;
      if (c.status && c.status !== "Accepted") continue;
      const key = c.user.username.toLowerCase();
      if (seenCreditKeys.has(key)) continue;
      seenCreditKeys.add(key);

      const rawUrl =
        (c as unknown as Record<string, unknown>).url ||
        (c as unknown as Record<string, unknown>).website ||
        (c as unknown as Record<string, unknown>).portfolioUrl ||
        (c as unknown as Record<string, unknown>).link ||
        (c.user as unknown as Record<string, unknown>).website ||
        (c.user as unknown as Record<string, unknown>).url;
      const safeUrl = typeof rawUrl === "string" ? sanitizeExternalUrl(rawUrl) : null;
      const roleLabel = formatRoleLabel(c.role);

      creditEntries.push({
        key: c.id,
        name: c.user.displayName,
        username: c.user.username,
        avatarUrl: c.user.avatarUrl,
        role: roleLabel,
        url: safeUrl,
        urlLabel: safeUrl ? resolveCreditLinkLabel(safeUrl, roleLabel) : undefined,
      });
    }
  } else {
    for (const c of project.collaborators || []) {
      const key = c.username.toLowerCase();
      if (key === creator.username.toLowerCase()) continue;
      if (seenCreditKeys.has(key)) continue;
      seenCreditKeys.add(key);

      const rawUrl =
        (c as unknown as Record<string, unknown>).url ||
        (c as unknown as Record<string, unknown>).website ||
        (c as unknown as Record<string, unknown>).portfolioUrl ||
        (c as unknown as Record<string, unknown>).link ||
        (c as unknown as Record<string, unknown>).contributionUrl;
      const safeUrl = typeof rawUrl === "string" ? sanitizeExternalUrl(rawUrl) : null;
      const roleLabel = formatRoleLabel(c.role);
      const customLabel =
        typeof (c as unknown as Record<string, unknown>).urlLabel === "string"
          ? ((c as unknown as Record<string, unknown>).urlLabel as string).trim()
          : undefined;

      creditEntries.push({
        key: c.username,
        name: c.name,
        username: c.username,
        avatarUrl: c.avatarUrl,
        role: roleLabel,
        url: safeUrl,
        urlLabel: safeUrl
          ? resolveCreditLinkLabel(safeUrl, roleLabel, customLabel)
          : undefined,
      });
    }
  }

  const metaCredits = meta.credits ?? meta.contributors;
  if (Array.isArray(metaCredits)) {
    metaCredits.forEach((entry, idx) => {
      if (!entry || typeof entry !== "object") return;
      const rec = entry as Record<string, unknown>;
      const name = typeof rec.name === "string" ? rec.name.trim() : "";
      if (!name) return;
      const username = typeof rec.username === "string" ? rec.username.trim() : null;
      const role =
        typeof rec.role === "string" && rec.role.trim()
          ? rec.role.trim()
          : "Contributor";
      const dedupKey = username
        ? username.toLowerCase()
        : `${name.toLowerCase()}::${role.toLowerCase()}`;
      if (seenCreditKeys.has(dedupKey)) return;
      seenCreditKeys.add(dedupKey);

      const rawUrl =
        rec.url ||
        rec.website ||
        rec.portfolioUrl ||
        rec.link ||
        rec.contributionUrl ||
        rec.externalUrl ||
        rec.href;
      const safeUrl = typeof rawUrl === "string" ? sanitizeExternalUrl(rawUrl) : null;
      const customLabel =
        typeof rec.urlLabel === "string" && rec.urlLabel.trim()
          ? rec.urlLabel.trim()
          : undefined;

      creditEntries.push({
        key: `meta-credit-${idx}`,
        name,
        username,
        role,
        url: safeUrl,
        urlLabel: safeUrl
          ? resolveCreditLinkLabel(safeUrl, role, customLabel)
          : undefined,
      });
    });
  }

  // Gallery slices: avoid duplicating single hero asset when there is only 1 image total
  const galleryImages =
    images.length > 1
      ? images
      : images.filter((img) => img.id !== headerCover?.id);
  const galleryVideos = videos.filter((vid) => vid.id !== headerCover?.id);
  const hasGallerySection =
    galleryImages.length > 0 ||
    galleryVideos.length > 0 ||
    audios.length > 0 ||
    documents.length > 0;

  const isAudioHeroOnly = !headerCover && audios.length > 0;

  const openLightboxForAsset = (assetId: string) => {
    const idx = images.findIndex((i) => i.id === assetId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 lg:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Dimmed Backdrop */}
      <div
        className="fixed inset-0 bg-[#142622]/65 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Expanded Exhibition Modal Card */}
      <div className="relative z-10 flex w-full max-w-6xl max-h-[94dvh] sm:max-h-[92dvh] flex-col rounded-t-[26px] sm:rounded-[28px] border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A] shadow-[0_36px_96px_-20px_rgba(20,38,34,0.45)] overflow-hidden">
        {/* Sticky Top Exhibition Chrome */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#203B35]/10 bg-[#FAF8F3]/95 backdrop-blur-md px-5 sm:px-8 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#5D635F]">
            <CelestialSpark className="h-3.5 w-3.5 shrink-0 text-[#9DB5A5]" />
            <span className="truncate font-semibold text-[#203B35]">
              {displayCategory}
            </span>
            {projectType && (
              <>
                <span aria-hidden="true" className="text-[#203B35]/30">
                  ·
                </span>
                <span className="truncate">{projectType}</span>
              </>
            )}
            {displayStatus && (
              <>
                <span aria-hidden="true" className="text-[#203B35]/30">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECE2] px-2.5 py-0.5 text-[10px] font-medium text-[#203B35]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      displayStatus === "Completed"
                        ? "bg-[#4E9F76]"
                        : "bg-[#C98B2B]"
                    }`}
                  />
                  {displayStatus}
                </span>
              </>
            )}
            {versionTag && (
              <span className="hidden md:inline-flex items-center rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-2.5 py-0.5 text-[10px] text-[#5D635F]">
                {versionTag}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {perspective === "visitor" && (creator.id || creator.username) && (
              <ReportCreatorButton
                creatorId={creator.id || undefined}
                creatorUsername={creator.username || undefined}
                creatorDisplayName={creator.displayName}
                sourceContext={`Project card: ${displayTitle}`}
                variant="pill"
                className="!min-h-[34px] !px-3 !py-1.5 !text-[12px]"
              />
            )}
            {mainProjectLink && (
              <a
                href={mainProjectLink}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-1.5 text-[12px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
              >
                <Globe className="h-3.5 w-3.5 text-[#9DB5A5]" />
                <span>{mainProjectLinkLabel}</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project detail card"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1.5 text-[12.5px] font-medium text-[#203B35] hover:border-[#203B35]/35 hover:bg-[#EFECE2] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div
          ref={modalBodyRef}
          className="flex-1 overflow-y-auto overflow-x-hidden px-5 sm:px-8 lg:px-10 py-6 sm:py-9 space-y-8 sm:space-y-10"
        >
          {detailError && !detail && !project ? (
            <div className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-8 text-center space-y-3">
              <Layers className="mx-auto h-7 w-7 text-[#5D635F]" />
              <p className="font-serif text-2xl text-[#203B35]">
                Unable to load project details
              </p>
              <p className="text-[14px] text-[#5D635F] max-w-md mx-auto">
                {detailError}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
              >
                Return to Profile
              </button>
            </div>
          ) : (
            <>
              {/* =========================================================== */}
              {/* 1. EDITORIAL HERO HEADER                                    */}
              {/* =========================================================== */}
              <header className="space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-1">
                  <div className="space-y-3 max-w-3xl min-w-0 w-full">
                    {/* Metadata Pill Strip */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3 py-1 text-[11.5px] font-medium text-[#F6F3EB]">
                        {displayCategory}
                      </span>

                      {publicationDate && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1 font-mono text-[11px] text-[#5D635F]">
                          <Calendar className="h-3 w-3 text-[#9DB5A5]" />
                          <span>{publicationDate}</span>
                        </span>
                      )}

                      {project.likeCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1 font-mono text-[11px] text-[#5D635F]">
                          <Heart className="h-3 w-3 text-[#9DB5A5]" />
                          <span>{project.likeCount}</span>
                        </span>
                      )}
                    </div>

                    <h2
                      id={titleId}
                      className="font-serif text-3xl sm:text-[2.45rem] lg:text-[2.85rem] leading-[1.08] tracking-[-0.015em] text-[#203B35] break-words [overflow-wrap:anywhere]"
                    >
                      {displayTitle}
                    </h2>

                    {headerIntro && (
                      <p className="text-[15.5px] sm:text-[17px] leading-[1.65] text-[#282B2A]/80 whitespace-pre-line break-words [overflow-wrap:anywhere]">
                        {headerIntro}
                      </p>
                    )}
                  </div>

                  {/* Creator Attribution & Mobile External Link CTA */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {creator.username && (
                      <Link
                        href={`/profile/${encodeURIComponent(creator.username)}`}
                        onClick={onClose}
                        className="group inline-flex items-center gap-3 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] py-1.5 pl-1.5 pr-4 hover:border-[#203B35]/35 transition-colors"
                      >
                        <FeedAvatar
                          avatarUrl={creator.avatarUrl}
                          initials={deriveInitials(creator.displayName)}
                          tone="#203B35"
                          accent="#C8BDE0"
                          name={creator.displayName}
                          size="sm"
                        />
                        <div className="min-w-0 leading-tight">
                          <p className="text-[13px] font-medium text-[#203B35] group-hover:underline">
                            {creator.displayName}
                          </p>
                          <p className="font-mono text-[11px] text-[#5D635F]">
                            @{creator.username}
                          </p>
                        </div>
                      </Link>
                    )}

                    {mainProjectLink && (
                      <a
                        href={mainProjectLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sm:hidden inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
                      >
                        <Globe className="h-3.5 w-3.5 text-[#9DB5A5]" />
                        <span>{mainProjectLinkLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Large Framed Hero Media */}
                {headerCover && headerCover.mediaUrl ? (
                  <div className="relative overflow-hidden rounded-[20px] border border-[#203B35]/15 bg-[#EFECE2]/80 shadow-[0_18px_48px_-28px_rgba(32,59,53,0.35)]">
                    {headerCover.mediaType === "video" ? (
                      (() => {
                        const ytId = extractYouTubeId(headerCover.mediaUrl);
                        if (ytId) {
                          return isPlayingHeaderVideo ? (
                            <div className="aspect-video w-full bg-[#162A26]">
                              <iframe
                                src={getYouTubeEmbedUrl(ytId, true)!}
                                title={headerCover.fileName || displayTitle}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="h-full w-full border-0"
                              />
                            </div>
                          ) : (
                            <div
                              className="group relative flex aspect-video w-full items-center justify-center bg-[#162A26] cursor-pointer overflow-hidden"
                              onClick={() => setIsPlayingHeaderVideo(true)}
                            >
                              <img
                                src={
                                  headerCover.posterUrl ||
                                  getYouTubeThumbnail(ytId, "maxres") ||
                                  getYouTubeThumbnail(ytId, "hq") ||
                                  headerCover.mediaUrl
                                }
                                alt={headerCover.fileName || displayTitle}
                                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-black/35 group-hover:bg-black/45 transition-colors flex flex-col items-center justify-center gap-3">
                                <button
                                  type="button"
                                  aria-label="Play video directly inside CreativeSpace"
                                  className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-red-600 text-white shadow-2xl group-hover:scale-110 transition-transform"
                                >
                                  <Play className="h-8 w-8 fill-white ml-1" />
                                </button>
                                <span className="rounded-full bg-black/75 backdrop-blur-sm px-4 py-1.5 text-xs font-mono text-[#FAF8F3] border border-white/15">
                                  Click to play inside CreativeSpace
                                </span>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div className="bg-[#162A26]">
                            <video
                              src={headerCover.mediaUrl}
                              poster={headerCover.posterUrl || undefined}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full max-h-[540px] object-contain mx-auto"
                            />
                          </div>
                        );
                      })()
                    ) : (
                      <div className="group relative flex items-center justify-center bg-gradient-to-b from-[#EFECE2] to-[#E6E2D6]">
                        <img
                          src={headerCover.mediaUrl}
                          alt={headerCover.fileName || displayTitle}
                          onError={() =>
                            setFailedImageIds((prev) => ({
                              ...prev,
                              [headerCover.id]: true,
                            }))
                          }
                          className="w-full max-h-[520px] object-contain mx-auto"
                        />
                        {images.some((img) => img.id === headerCover.id) && (
                          <button
                            type="button"
                            onClick={() => openLightboxForAsset(headerCover.id)}
                            aria-label={`Inspect ${headerCover.fileName} fullscreen`}
                            className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#203B35]/90 backdrop-blur-md px-3.5 py-1.5 text-[12px] font-medium text-[#F6F3EB] border border-[#F6F3EB]/20 opacity-95 hover:bg-[#162A26] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F3EB]"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>Inspect Full Frame</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : isAudioHeroOnly ? (
                  <div className="rounded-[20px] border border-[#203B35]/15 bg-gradient-to-br from-[#203B35] via-[#1B322D] to-[#12221F] p-6 sm:p-8 text-[#FAF8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-[#9DB5A5]">
                        <Music className="h-7 w-7" />
                      </div>
                      <div>
                        <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#9DB5A5]">
                          Audio Release · {displayCategory}
                        </p>
                        <h3 className="font-serif text-xl sm:text-2xl text-[#FAF8F3] mt-0.5">
                          Listen directly inside CreativeSpace below
                        </h3>
                      </div>
                    </div>
                  </div>
                ) : null}
              </header>

              {/* =========================================================== */}
              {/* 2. BALANCED TWO-COLUMN EXHIBITION BODY                      */}
              {/* =========================================================== */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start">
                {/* Main Column (8 cols): Overview + Creative Gallery */}
                <div className="lg:col-span-8 min-w-0 space-y-8">
                  {/* Project Overview */}
                  {hasOverview && (
                    <section
                      aria-label="Project overview"
                      className="min-w-0 overflow-hidden rounded-[22px] border border-[#203B35]/12 bg-[#F6F3EB]/90 p-5 sm:p-7 space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#203B35]/12 bg-[#FAF8F3]">
                            <Compass className="h-4 w-4 text-[#203B35]" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#5D635F]">
                              Brief &amp; Narrative
                            </p>
                            <h3 className="font-serif text-xl sm:text-2xl leading-tight text-[#203B35]">
                              Project Overview
                            </h3>
                          </div>
                        </div>
                        <span className="rounded-full border border-[#203B35]/12 bg-[#FAF8F3] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                          {(overviewNarrative ? 1 : 0) + overviewPillars.length}{" "}
                          {(overviewNarrative ? 1 : 0) + overviewPillars.length === 1
                            ? "section"
                            : "sections"}
                        </span>
                      </div>

                      {overviewNarrative && (
                        <div className="min-w-0 rounded-2xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 sm:p-5 space-y-2.5">
                          <div className="flex items-center gap-2 border-b border-[#203B35]/8 pb-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EFECE2] text-[#203B35]">
                              <FileText className="h-3.5 w-3.5" />
                            </span>
                            <h4 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#203B35] font-semibold">
                              Full Description
                            </h4>
                          </div>
                          <p className="min-w-0 text-[14.5px] sm:text-[15px] leading-[1.78] text-[#282B2A] whitespace-pre-line break-words [overflow-wrap:anywhere]">
                            {overviewNarrative}
                          </p>
                        </div>
                      )}

                      {overviewPillars.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {overviewPillars.map((pillar, idx) => {
                            const PillarIcon = pillar.Icon;
                            const spanFull =
                              overviewPillars.length === 1 ||
                              (overviewPillars.length === 3 && idx === 2);
                            return (
                              <div
                                key={pillar.key}
                                className={`min-w-0 rounded-2xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 sm:p-5 space-y-2.5 flex flex-col ${
                                  spanFull ? "md:col-span-2" : ""
                                }`}
                              >
                                <div className="flex items-center gap-2 border-b border-[#203B35]/8 pb-2">
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${pillar.iconBgClass}`}
                                  >
                                    <PillarIcon className="h-3.5 w-3.5" />
                                  </span>
                                  <h4 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#203B35] font-semibold">
                                    {pillar.label}
                                  </h4>
                                </div>
                                {Array.isArray(pillar.value) ? (
                                  <ul className="list-disc pl-4 space-y-1.5 text-[14px] leading-relaxed text-[#282B2A]/90">
                                    {pillar.value.map((item) => (
                                      <li
                                        key={item}
                                        className="break-words [overflow-wrap:anywhere]"
                                      >
                                        {item}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="min-w-0 text-[14px] leading-[1.72] text-[#282B2A]/90 whitespace-pre-line break-words [overflow-wrap:anywhere]">
                                    {pillar.value}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Creative Gallery & Media */}
                  {loadingDetail ? (
                    <section aria-label="Loading creative gallery" className="space-y-3">
                      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#5D635F]">
                        <Sparkles className="h-3.5 w-3.5 text-[#9DB5A5]" />
                        <span>Loading published media &amp; project details...</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="h-48 rounded-2xl bg-[#EFECE2] animate-pulse border border-[#203B35]/10" />
                        <div className="h-48 rounded-2xl bg-[#EFECE2] animate-pulse border border-[#203B35]/10" />
                      </div>
                    </section>
                  ) : (
                    hasGallerySection && (
                      <section aria-label="Creative Gallery" className="space-y-6">
                        <div className="flex items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3">
                          <div>
                            <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#5D635F]">
                              Published Exhibition Media
                            </p>
                            <h3 className="font-serif text-2xl text-[#203B35] mt-0.5">
                              Creative Gallery
                            </h3>
                          </div>
                          <span className="rounded-full bg-[#EFECE2] px-3 py-1 font-mono text-[11px] text-[#203B35]">
                            {publishedAssets.length}{" "}
                            {publishedAssets.length === 1 ? "item" : "items"}
                          </span>
                        </div>

                        {/* Image Gallery */}
                        {galleryImages.length > 0 && (
                          <div
                            className={`grid gap-4 ${
                              galleryImages.length === 1
                                ? "grid-cols-1"
                                : "grid-cols-1 sm:grid-cols-2"
                            }`}
                          >
                            {galleryImages.map((imgAsset) => (
                              <figure
                                key={imgAsset.id}
                                className="group overflow-hidden rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/65 shadow-sm"
                              >
                                <button
                                  type="button"
                                  onClick={() => openLightboxForAsset(imgAsset.id)}
                                  className="relative block w-full overflow-hidden bg-[#EFECE2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
                                  aria-label={`Inspect ${imgAsset.fileName}`}
                                >
                                  <img
                                    src={imgAsset.mediaUrl!}
                                    alt={imgAsset.caption || imgAsset.fileName}
                                    loading="lazy"
                                    onError={() =>
                                      setFailedImageIds((prev) => ({
                                        ...prev,
                                        [imgAsset.id]: true,
                                      }))
                                    }
                                    className="h-64 sm:h-72 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                                  />
                                  <span className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35]/85 text-[#F6F3EB] opacity-0 group-hover:opacity-100 transition-opacity shadow-md">
                                    <Maximize2 className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                                <figcaption className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#FAF8F3] border-t border-[#203B35]/10">
                                  <span className="truncate text-[12.5px] font-medium text-[#203B35]">
                                    {imgAsset.caption || imgAsset.fileName}
                                  </span>
                                  {imgAsset.fileSize > 0 && (
                                    <span className="shrink-0 font-mono text-[10.5px] text-[#5D635F]">
                                      {formatFileSize(imgAsset.fileSize)}
                                    </span>
                                  )}
                                </figcaption>
                              </figure>
                            ))}
                          </div>
                        )}

                        {/* Video & Motion */}
                        {galleryVideos.length > 0 && (
                          <div className="space-y-3">
                            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                              <Film className="h-3.5 w-3.5 text-[#9DB5A5]" />
                              <span>Video &amp; Motion</span>
                            </p>
                            <div
                              className={`grid gap-4 ${
                                galleryVideos.length === 1
                                  ? "grid-cols-1"
                                  : "grid-cols-1 sm:grid-cols-2"
                              }`}
                            >
                              {galleryVideos.map((vid) => {
                                const ytId = extractYouTubeId(vid.mediaUrl);
                                const isPlayingThis = activePlayingVideoId === vid.id;

                                if (ytId) {
                                  return (
                                    <div
                                      key={vid.id}
                                      className="overflow-hidden rounded-2xl border border-[#203B35]/15 bg-[#162A26] shadow-sm"
                                    >
                                      {isPlayingThis ? (
                                        <div className="aspect-video w-full bg-[#162A26]">
                                          <iframe
                                            src={getYouTubeEmbedUrl(ytId, true)!}
                                            title={vid.fileName}
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                            allowFullScreen
                                            className="h-full w-full border-0"
                                          />
                                        </div>
                                      ) : (
                                        <div
                                          className="group relative aspect-video w-full cursor-pointer bg-[#162A26] overflow-hidden"
                                          onClick={() => setActivePlayingVideoId(vid.id)}
                                        >
                                          <img
                                            src={
                                              vid.posterUrl ||
                                              getYouTubeThumbnail(ytId, "hq") ||
                                              vid.mediaUrl ||
                                              "/images/landing/artwork-animation.jpg"
                                            }
                                            alt={vid.fileName}
                                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                          />
                                          <div className="absolute inset-0 bg-black/35 group-hover:bg-black/45 transition-colors flex items-center justify-center">
                                            <button
                                              type="button"
                                              aria-label={`Play ${vid.fileName} in CreativeSpace`}
                                              className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-xl group-hover:scale-110 transition-transform"
                                            >
                                              <Play className="h-6 w-6 fill-white ml-0.5" />
                                            </button>
                                          </div>
                                          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 flex items-center justify-between text-white">
                                            <span className="truncate text-xs font-medium max-w-[80%]">
                                              {vid.fileName}
                                            </span>
                                            <span className="font-mono text-[10px] bg-red-600 px-2 py-0.5 rounded-full font-bold">
                                              YouTube
                                            </span>
                                          </div>
                                        </div>
                                      )}
                                      <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[#203B35]/10 bg-[#FAF8F3]">
                                        <span className="truncate text-[13px] font-medium text-[#203B35]">
                                          {vid.fileName}
                                        </span>
                                        <span className="font-mono text-[10.5px] text-[#5D635F]">
                                          Plays inside CreativeSpace
                                        </span>
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={vid.id}
                                    className="overflow-hidden rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB]"
                                  >
                                    {vid.mediaUrl ? (
                                      <video
                                        src={vid.mediaUrl}
                                        poster={vid.posterUrl || undefined}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="w-full aspect-video bg-[#162A26]"
                                      />
                                    ) : (
                                      <div className="flex aspect-video items-center justify-center bg-[#EFECE2] p-6 text-center text-[13px] text-[#5D635F]">
                                        Video stream unavailable for preview
                                      </div>
                                    )}
                                    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[#203B35]/10 bg-[#FAF8F3]">
                                      <span className="truncate text-[13px] font-medium text-[#203B35]">
                                        {vid.fileName}
                                      </span>
                                      {vid.fileSize > 0 && (
                                        <span className="shrink-0 font-mono text-[10.5px] text-[#5D635F]">
                                          {formatFileSize(vid.fileSize)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Audio Tracks */}
                        {audios.length > 0 && (
                          <div className="space-y-3">
                            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                              <Music className="h-3.5 w-3.5 text-[#9DB5A5]" />
                              <span>Audio Tracks</span>
                            </p>
                            <div className="space-y-3">
                              {audios.map((audio) => {
                                const isSoundCloud = isSoundCloudUrl(audio.mediaUrl);
                                return (
                                  <div
                                    key={audio.id}
                                    className="rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4 sm:p-5 space-y-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#203B35] text-[#F6F3EB]">
                                          <Music className="h-4 w-4 text-[#C8BDE0]" />
                                        </div>
                                        <div className="min-w-0">
                                          <p className="truncate text-[14px] font-medium text-[#203B35]">
                                            {audio.fileName}
                                          </p>
                                          <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#5D635F]">
                                            {isSoundCloud
                                              ? "SoundCloud Audio Stream"
                                              : audio.mimeType || "Audio Track"}
                                          </p>
                                        </div>
                                      </div>
                                      {isSoundCloud && (
                                        <span className="font-mono text-[10.5px] font-semibold text-[#8E5A1C] bg-[#E5A93C]/20 px-2.5 py-1 rounded-full border border-[#E5A93C]/40">
                                          SoundCloud
                                        </span>
                                      )}
                                    </div>

                                    {isSoundCloud ? (
                                      <iframe
                                        width="100%"
                                        height="166"
                                        scrolling="no"
                                        frameBorder="no"
                                        allow="autoplay"
                                        src={getSoundCloudEmbedUrl(audio.mediaUrl, false)!}
                                        className="w-full rounded-xl border border-[#203B35]/10 shadow-sm"
                                        title={audio.fileName}
                                      />
                                    ) : audio.mediaUrl ? (
                                      <audio
                                        src={audio.mediaUrl}
                                        controls
                                        preload="metadata"
                                        className="w-full"
                                      />
                                    ) : (
                                      <p className="text-[12.5px] text-[#5D635F]">
                                        Audio file stream currently unavailable.
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Documents & Attachments */}
                        {documents.length > 0 && (
                          <div className="space-y-3">
                            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                              <FileText className="h-3.5 w-3.5 text-[#9DB5A5]" />
                              <span>Documents &amp; Attachments</span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                              {documents.map((doc) => {
                                const badge = resolveDocumentBadge(doc);
                                const DocIcon = badge.Icon;
                                return (
                                  <div
                                    key={doc.id}
                                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35]">
                                        <DocIcon className="h-4 w-4 text-[#203B35]" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-[13.5px] font-medium text-[#203B35]">
                                          {doc.fileName}
                                        </p>
                                        <p className="font-mono text-[10.5px] text-[#5D635F]">
                                          {badge.label}
                                          {doc.fileSize > 0
                                            ? ` · ${formatFileSize(doc.fileSize)}`
                                            : ""}
                                        </p>
                                      </div>
                                    </div>

                                    {doc.mediaUrl && (
                                      <a
                                        href={doc.mediaUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download={doc.fileName}
                                        aria-label={`Open or download ${doc.fileName}`}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-[12px] font-medium text-[#203B35] hover:border-[#203B35] hover:bg-[#EFECE2] transition-colors"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Open</span>
                                        <ExternalLink className="h-3 w-3 text-[#5D635F]" />
                                      </a>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </section>
                    )
                  )}
                </div>

                {/* Right Sidebar (4 cols): Details, Skills & Tools, External Link, Credits */}
                <aside className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:top-4">
                  {/* External Website / Live Deployment Card */}
                  {mainProjectLink && (
                    <div className="rounded-[20px] border border-[#203B35]/15 bg-gradient-to-br from-[#203B35] to-[#162A26] p-5 text-[#FAF8F3] shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#9DB5A5]">
                          <Globe className="h-3.5 w-3.5" />
                          <span>External Link</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-[#9DB5A5]" />
                      </div>
                      <p className="font-mono text-xs text-[#FAF8F3]/80 truncate">
                        {extractDisplayHostname(mainProjectLink)}
                      </p>
                      <a
                        href={mainProjectLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FAF8F3] px-4 py-2.5 text-[12.5px] font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                      >
                        <span>{mainProjectLinkLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}

                  {/* Project Specifications */}
                  {detailRows.length > 0 && (
                    <div className="rounded-[20px] border border-[#203B35]/15 bg-[#F6F3EB] p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b border-[#203B35]/10 pb-3">
                        <FolderKanban className="h-4 w-4 text-[#9DB5A5]" />
                        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#203B35] font-semibold">
                          Project Details
                        </h3>
                      </div>

                      <dl className="divide-y divide-[#203B35]/10 text-[13px]">
                        {detailRows.map((row) => (
                          <div
                            key={row.label}
                            className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                          >
                            <dt className="text-[#5D635F] shrink-0">{row.label}</dt>
                            <dd className="font-medium text-[#203B35] text-right break-words">
                              {row.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {/* Skills & Tools */}
                  {hasSkillsAndTools && (
                    <div className="rounded-[20px] border border-[#203B35]/15 bg-[#F6F3EB] p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b border-[#203B35]/10 pb-3">
                        <Wrench className="h-4 w-4 text-[#9DB5A5]" />
                        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#203B35] font-semibold">
                          Skills &amp; Tools
                        </h3>
                      </div>

                      <div className="space-y-4">
                        {toolPills.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11.5px] font-semibold text-[#5D635F]">
                              Tools &amp; Software
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {toolPills.map((tool) => (
                                <span
                                  key={tool}
                                  className="rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1 text-[12px] font-medium text-[#203B35]"
                                >
                                  {tool}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {skillPills.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11.5px] font-semibold text-[#5D635F]">
                              Skills Demonstrated
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {skillPills.map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-full border border-[#9DB5A5]/60 bg-[#9DB5A5]/20 px-3 py-1 text-[12px] font-medium text-[#203B35]"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {tagPills.length > 0 && (
                          <div className="space-y-2">
                            <p className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#5D635F]">
                              <Tag className="h-3 w-3" />
                              <span>Tags</span>
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {tagPills.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md border border-[#203B35]/10 bg-[#EFECE2] px-2.5 py-1 font-mono text-[11px] text-[#5D635F]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Credits & Contributors */}
                  {creditEntries.length > 0 && (
                    <div className="rounded-[20px] border border-[#203B35]/15 bg-[#F6F3EB] p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b border-[#203B35]/10 pb-3">
                        <Users className="h-4 w-4 text-[#9DB5A5]" />
                        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#203B35] font-semibold">
                          Credits &amp; Contributors
                        </h3>
                      </div>

                      <div className="space-y-2.5">
                        {creditEntries.map((credit) => (
                          <div
                            key={credit.key}
                            className="flex flex-col gap-2 rounded-2xl border border-[#203B35]/10 bg-[#FAF8F3] p-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FeedAvatar
                                avatarUrl={credit.avatarUrl}
                                initials={deriveInitials(credit.name)}
                                tone="#203B35"
                                accent="#9DB5A5"
                                name={credit.name}
                                size="xs"
                              />
                              <div className="min-w-0 leading-tight">
                                <p className="truncate text-[13px] font-semibold text-[#203B35]">
                                  {credit.name}
                                  {credit.username && (
                                    <span className="ml-1.5 font-mono text-[11px] font-normal text-[#5D635F]">
                                      @{credit.username}
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11.5px] text-[#5D635F] truncate">
                                  {credit.role}
                                </p>
                              </div>
                            </div>

                            {credit.url && (
                              <a
                                href={credit.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${credit.urlLabel || "View Link"} for ${credit.name}`}
                                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1 text-[11px] font-medium text-[#203B35] hover:border-[#203B35] hover:bg-[#EFECE2] transition-colors"
                              >
                                <span>{credit.urlLabel || "View Website"}</span>
                                <ExternalLink className="h-2.5 w-2.5 text-[#5D635F]" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </aside>
              </div>

              {/* =========================================================== */}
              {/* 3. ABOUT THE CREATOR                                        */}
              {/* =========================================================== */}
              {creator.username && (
                <section
                  aria-label="About the creator"
                  className="rounded-[22px] border border-[#203B35]/15 bg-gradient-to-br from-[#F6F3EB] via-[#FAF8F3] to-[#EFECE2]/80 p-5 sm:p-7"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-start gap-4 min-w-0">
                      <FeedAvatar
                        avatarUrl={creator.avatarUrl}
                        initials={deriveInitials(creator.displayName)}
                        tone="#203B35"
                        accent="#C8BDE0"
                        name={creator.displayName}
                        size="lg"
                      />
                      <div className="min-w-0 space-y-1.5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#5D635F]">
                          About the Creator
                        </p>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h3 className="font-serif text-xl sm:text-2xl text-[#203B35]">
                            {creator.displayName}
                          </h3>
                          <span className="font-mono text-[12px] text-[#5D635F]">
                            @{creator.username}
                          </span>
                        </div>
                        {creator.bio && (
                          <p className="text-[13.5px] leading-relaxed text-[#282B2A]/85 max-w-2xl">
                            {creator.bio}
                          </p>
                        )}
                        {Array.isArray(creator.disciplines) && creator.disciplines.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {creator.disciplines.slice(0, 4).map((disc) => (
                              <span
                                key={disc}
                                className="rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-0.5 font-mono text-[10.5px] text-[#203B35]"
                              >
                                {disc}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {perspective === "visitor" && (creator.id || creator.username) && (
                        <ReportCreatorButton
                          creatorId={creator.id || undefined}
                          creatorUsername={creator.username || undefined}
                          creatorDisplayName={creator.displayName}
                          sourceContext={`Project card: ${displayTitle}`}
                          variant="pill"
                        />
                      )}
                      <Link
                        href={`/profile/${encodeURIComponent(creator.username)}`}
                        onClick={onClose}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
                      >
                        <span>View Full Profile</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* FULL-SCREEN IMAGE LIGHTBOX OVERLAY                                  */}
      {/* =================================================================== */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#162A26]/95 backdrop-blur-md p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspecting ${images[lightboxIndex].fileName}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIndex(null);
          }}
        >
          <div className="flex w-full max-w-6xl items-center justify-between gap-4 pb-4 text-[#F6F3EB]">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium">
                {images[lightboxIndex].caption || images[lightboxIndex].fileName}
              </p>
              <p className="font-mono text-[11px] text-[#9DB5A5]">
                {lightboxIndex + 1} / {images.length}
                {images[lightboxIndex].fileSize > 0
                  ? ` · ${formatFileSize(images[lightboxIndex].fileSize)}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close image inspection"
              className="rounded-full border border-[#F6F3EB]/25 bg-[#203B35] p-2 text-[#F6F3EB] hover:bg-[#F6F3EB] hover:text-[#203B35] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative flex flex-1 w-full max-w-6xl items-center justify-center overflow-hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxIndex(null);
            }}
          >
            <img
              src={images[lightboxIndex].mediaUrl!}
              alt={images[lightboxIndex].fileName}
              className="max-h-[78dvh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + images.length) % images.length
                    )
                  }
                  aria-label="Previous image"
                  className="absolute left-2 sm:left-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#F6F3EB]/25 bg-[#203B35]/85 text-[#F6F3EB] hover:bg-[#FAF8F3] hover:text-[#203B35] transition-colors"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex + 1) % images.length)
                  }
                  aria-label="Next image"
                  className="absolute right-2 sm:right-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#F6F3EB]/25 bg-[#203B35]/85 text-[#F6F3EB] hover:bg-[#FAF8F3] hover:text-[#203B35] transition-colors"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
