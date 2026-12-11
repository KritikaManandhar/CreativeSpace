import { Prisma, VersionStatus, Visibility } from "@prisma/client";
import { AppError } from "@/lib/api-response";
import { isSafePublicPreviewUrl } from "@/lib/activity";
import { sanitizeExternalUrl } from "@/lib/features/profile";
import {
  extractYouTubeId,
  getYouTubeThumbnail,
  isDefaultPlaceholderCover,
  isSoundCloudUrl,
  normalizeUploadcareCdnUrl,
} from "@/lib/media-embeds";
import { storageService } from "@/lib/storage";

export interface SanitizedGalleryAsset {
  id: string;
  assetId?: string | null;
  mediaType: "image" | "video" | "audio" | "document";
  mediaUrl?: string | null;
  downloadUrl?: string | null;
  fileName: string;
  fileSize?: number;
  mimeType?: string | null;
  posterUrl?: string | null;
  caption?: string | null;
  youtubeId?: string | null;
  soundCloudUrl?: string | null;
  isCover?: boolean;
  order: number;
}

export interface SanitizedContributor {
  id?: string;
  name: string;
  role: string;
  username?: string | null;
  url?: string | null;
  urlLabel?: string | null;
  avatarUrl?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

function isEphemeralSignedStorageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("/storage/v1/object/sign/") ||
    lower.includes("/storage/v1/object/authenticated/")
  );
}

/**
 * Accepts safe public http(s) URLs and allowlisted static app paths.
 * Rejects javascript:, data: base64 blobs, blob:, raw internal bucket paths,
 * and ephemeral Supabase signed URLs (when persisting into DB).
 */
export function sanitizePersistedProjectUrl(
  rawUrl: unknown,
  options: { allowExternalHttp?: boolean } = { allowExternalHttp: true }
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    isEphemeralSignedStorageUrl(trimmed)
  ) {
    return null;
  }

  if (options.allowExternalHttp) {
    const ext = sanitizeExternalUrl(trimmed);
    if (ext) return normalizeUploadcareCdnUrl(ext);
  }

  if (isSafePublicPreviewUrl(trimmed)) {
    return trimmed;
  }

  return null;
}

export function resolveProjectPublicationAndVisibility(
  input: {
    visibility?: Visibility;
    isPublished?: boolean;
    publicationStatus?: "Draft" | "Published";
    metadata?: Record<string, unknown>;
  },
  existing?: {
    visibility: Visibility;
    metadata?: unknown;
  } | null
): {
  visibility: Visibility;
  isPublished: boolean;
  publicationStatus: "Draft" | "Published";
} {
  const existingMeta =
    existing?.metadata && typeof existing.metadata === "object"
      ? (existing.metadata as Record<string, unknown>)
      : {};

  const explicitPubFlag =
    typeof input.isPublished === "boolean"
      ? input.isPublished
      : input.publicationStatus === "Draft"
      ? false
      : input.publicationStatus === "Published"
      ? true
      : typeof input.metadata?.isPublished === "boolean"
      ? (input.metadata.isPublished as boolean)
      : undefined;

  let visibility: Visibility;

  if (explicitPubFlag === false) {
    visibility = Visibility.Private;
  } else if (explicitPubFlag === true) {
    if (input.visibility && input.visibility !== Visibility.Private) {
      visibility = input.visibility;
    } else if (existing?.visibility === Visibility.CollaboratorsOnly) {
      visibility = Visibility.CollaboratorsOnly;
    } else {
      visibility = Visibility.Public;
    }
  } else if (input.visibility) {
    visibility = input.visibility;
  } else if (existing?.visibility) {
    visibility = existing.visibility;
  } else {
    visibility = Visibility.Private;
  }

  const isPublished =
    explicitPubFlag !== undefined
      ? explicitPubFlag && visibility !== Visibility.Private
      : visibility !== Visibility.Private &&
        existingMeta.publicationStatus !== "Draft";

  return {
    visibility,
    isPublished,
    publicationStatus: isPublished ? "Published" : "Draft",
  };
}

function normalizeStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return Array.from(
      new Set(
        val
          .filter((item): item is string => typeof item === "string")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }
  if (typeof val === "string" && val.trim()) {
    return Array.from(
      new Set(
        val
          .split(/,|(?:\s+&\s+)/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

function pickOptionalString(
  topLevel: unknown,
  metaVal: unknown,
  existingVal: unknown
): string | undefined {
  if (topLevel === null) return undefined;
  if (typeof topLevel === "string") {
    return topLevel.trim() || undefined;
  }
  if (metaVal === null) return undefined;
  if (typeof metaVal === "string") {
    return metaVal.trim() || undefined;
  }
  if (typeof existingVal === "string") {
    return existingVal.trim() || undefined;
  }
  return undefined;
}

export function buildSanitizedProjectMetadata(
  input: Record<string, any>,
  existingMetadata: unknown,
  pubState: { isPublished: boolean; publicationStatus: "Draft" | "Published" }
): Record<string, any> {
  const existing =
    existingMetadata && typeof existingMetadata === "object"
      ? ({ ...(existingMetadata as Record<string, any>) } as Record<string, any>)
      : {};
  const incomingMeta =
    input.metadata && typeof input.metadata === "object"
      ? ({ ...(input.metadata as Record<string, any>) } as Record<string, any>)
      : {};

  // Merge non-media arbitrary/discipline-specific keys first
  const merged: Record<string, any> = {
    ...existing,
    ...incomingMeta,
  };

  // Strip potentially unsafe ephemeral/internal keys that shouldn't persist blindly
  delete merged.storagePath;

  const fullDescription = pickOptionalString(
    input.fullDescription,
    incomingMeta.fullDescription,
    existing.fullDescription
  );
  const background = pickOptionalString(
    input.background,
    incomingMeta.background,
    existing.background
  );

  const objectives =
    input.objectives !== undefined
      ? input.objectives
      : incomingMeta.objectives !== undefined
      ? incomingMeta.objectives
      : existing.objectives;

  const creativeApproach =
    input.creativeApproach !== undefined
      ? input.creativeApproach
      : incomingMeta.creativeApproach !== undefined
      ? incomingMeta.creativeApproach
      : existing.creativeApproach;

  // Validate external / deployed link
  const rawExternal =
    input.externalUrl !== undefined
      ? input.externalUrl
      : input.deployedUrl !== undefined
      ? input.deployedUrl
      : incomingMeta.externalUrl !== undefined
      ? incomingMeta.externalUrl
      : incomingMeta.deployedUrl !== undefined
      ? incomingMeta.deployedUrl
      : incomingMeta.projectUrl !== undefined
      ? incomingMeta.projectUrl
      : existing.externalUrl || existing.deployedUrl || existing.projectUrl;

  let cleanExternalUrl: string | undefined;
  if (typeof rawExternal === "string" && rawExternal.trim()) {
    const safeExt = sanitizeExternalUrl(rawExternal.trim());
    if (!safeExt) {
      throw new AppError(
        "VALIDATION_ERROR",
        "External or deployed website URL must start with http:// or https://",
        422
      );
    }
    cleanExternalUrl = safeExt;
  }

  const externalUrlLabel = pickOptionalString(
    input.externalUrlLabel,
    incomingMeta.externalUrlLabel ?? incomingMeta.projectUrlLabel,
    existing.externalUrlLabel ?? existing.projectUrlLabel
  );

  // Validate YouTube URL
  const rawYoutube =
    input.youtubeUrl !== undefined
      ? input.youtubeUrl
      : incomingMeta.youtubeUrl !== undefined
      ? incomingMeta.youtubeUrl
      : existing.youtubeUrl;

  let cleanYoutubeUrl: string | undefined;
  let youtubeVideoId: string | undefined;
  let youtubeThumbnailUrl: string | undefined;

  if (typeof rawYoutube === "string" && rawYoutube.trim()) {
    const extractedId = extractYouTubeId(rawYoutube.trim());
    if (!extractedId) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid YouTube URL. Provide a valid youtube.com or youtu.be video link.",
        422
      );
    }
    youtubeVideoId = extractedId;
    cleanYoutubeUrl = `https://www.youtube.com/watch?v=${extractedId}`;
    youtubeThumbnailUrl = getYouTubeThumbnail(extractedId, "hq") || undefined;
  }

  // Validate SoundCloud URL
  const rawSoundCloud =
    input.soundCloudUrl !== undefined
      ? input.soundCloudUrl
      : incomingMeta.soundCloudUrl !== undefined
      ? incomingMeta.soundCloudUrl
      : existing.soundCloudUrl;

  let cleanSoundCloudUrl: string | undefined;
  if (typeof rawSoundCloud === "string" && rawSoundCloud.trim()) {
    const trimmedSc = rawSoundCloud.trim();
    if (!isSoundCloudUrl(trimmedSc)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid SoundCloud track URL. Provide a valid https://soundcloud.com/... URL.",
        422
      );
    }
    const safeSc = sanitizeExternalUrl(trimmedSc);
    if (!safeSc) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid SoundCloud track URL scheme.",
        422
      );
    }
    cleanSoundCloudUrl = safeSc;
  }

  // Normalize galleryAssets
  const rawGallery =
    input.galleryAssets !== undefined
      ? input.galleryAssets
      : incomingMeta.galleryAssets !== undefined
      ? incomingMeta.galleryAssets
      : existing.galleryAssets;

  const cleanGallery: SanitizedGalleryAsset[] = [];
  if (Array.isArray(rawGallery)) {
    for (let i = 0; i < rawGallery.length; i++) {
      const item = rawGallery[i];
      if (!item || typeof item !== "object") continue;

      const mediaType: SanitizedGalleryAsset["mediaType"] =
        item.mediaType === "video" ||
        item.mediaType === "audio" ||
        item.mediaType === "document"
          ? item.mediaType
          : "image";

      const assetId = isUuidString(item.assetId)
        ? item.assetId.trim()
        : isUuidString(item.id)
        ? item.id.trim()
        : null;

      let ytId =
        typeof item.youtubeId === "string" && item.youtubeId.trim()
          ? extractYouTubeId(item.youtubeId.trim())
          : null;

      let scUrl: string | null = null;
      let persistedMediaUrl: string | null = null;
      let posterUrl: string | null = sanitizePersistedProjectUrl(item.posterUrl);

      if (mediaType === "video" && typeof item.mediaUrl === "string" && item.mediaUrl.trim()) {
        const extracted = extractYouTubeId(item.mediaUrl.trim());
        if (extracted) {
          ytId = extracted;
          persistedMediaUrl = `https://www.youtube.com/watch?v=${extracted}`;
          posterUrl = posterUrl || getYouTubeThumbnail(extracted, "hq");
          if (!youtubeVideoId) {
            youtubeVideoId = extracted;
            cleanYoutubeUrl = persistedMediaUrl;
            youtubeThumbnailUrl = getYouTubeThumbnail(extracted, "hq") || undefined;
          }
        } else {
          persistedMediaUrl = sanitizePersistedProjectUrl(item.mediaUrl);
        }
      } else if (mediaType === "audio") {
        const rawAudioUrl =
          (typeof item.soundCloudUrl === "string" && item.soundCloudUrl.trim()) ||
          (typeof item.mediaUrl === "string" && item.mediaUrl.trim()) ||
          "";
        if (rawAudioUrl && isSoundCloudUrl(rawAudioUrl)) {
          scUrl = sanitizeExternalUrl(rawAudioUrl);
          persistedMediaUrl = scUrl;
          if (!cleanSoundCloudUrl && scUrl) {
            cleanSoundCloudUrl = scUrl;
          }
        } else if (rawAudioUrl) {
          persistedMediaUrl = sanitizePersistedProjectUrl(rawAudioUrl);
        }
      } else {
        persistedMediaUrl = sanitizePersistedProjectUrl(item.mediaUrl);
      }

      // Reject raw unuploaded data:/blob: URLs unless backed by a real Supabase Asset ID
      if (!assetId && !persistedMediaUrl) {
        if (
          typeof item.mediaUrl === "string" &&
          item.mediaUrl.trim().startsWith("data:")
        ) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Gallery item "${item.fileName || i + 1}" must be uploaded to Supabase Storage rather than embedded inline.`,
            422
          );
        }
        continue;
      }

      cleanGallery.push({
        id:
          (typeof item.id === "string" && item.id.trim()) ||
          assetId ||
          `media-${i + 1}`,
        assetId,
        mediaType,
        mediaUrl: persistedMediaUrl,
        fileName:
          (typeof item.fileName === "string" && item.fileName.trim()) ||
          `Asset ${i + 1}`,
        fileSize:
          typeof item.fileSize === "number" && Number.isFinite(item.fileSize)
            ? item.fileSize
            : undefined,
        mimeType:
          typeof item.mimeType === "string" && item.mimeType.trim()
            ? item.mimeType.trim()
            : undefined,
        posterUrl,
        caption:
          typeof item.caption === "string" && item.caption.trim()
            ? item.caption.trim()
            : undefined,
        youtubeId: ytId,
        soundCloudUrl: scUrl,
        isCover: Boolean(item.isCover),
        order: i,
      });
    }
  }

  // Cover asset & URL priority
  const rawCoverAssetId =
    input.coverAssetId !== undefined
      ? input.coverAssetId
      : input.previewAssetId !== undefined
      ? input.previewAssetId
      : incomingMeta.coverAssetId !== undefined
      ? incomingMeta.coverAssetId
      : incomingMeta.previewAssetId !== undefined
      ? incomingMeta.previewAssetId
      : existing.coverAssetId ?? existing.previewAssetId;

  const coverAssetId = isUuidString(rawCoverAssetId)
    ? rawCoverAssetId.trim()
    : undefined;

  const rawCoverUrl =
    input.coverUrl !== undefined
      ? input.coverUrl
      : incomingMeta.coverUrl !== undefined
      ? incomingMeta.coverUrl
      : existing.coverUrl;

  if (typeof rawCoverUrl === "string" && rawCoverUrl.trim().startsWith("data:")) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Cover image must be uploaded to Supabase Storage rather than submitted as a base64 data URI.",
      422
    );
  }

  let persistedCoverUrl = sanitizePersistedProjectUrl(rawCoverUrl);

  // Spec §4 & §7: If project has YouTube video and no custom cover image was chosen,
  // automatically use the YouTube thumbnail as coverUrl.
  const hasCustomUploadedCover = Boolean(coverAssetId);
  const hasCustomNonPlaceholderCoverUrl = Boolean(
    persistedCoverUrl && !isDefaultPlaceholderCover(persistedCoverUrl)
  );
  if (!hasCustomUploadedCover && !hasCustomNonPlaceholderCoverUrl && youtubeThumbnailUrl) {
    persistedCoverUrl = youtubeThumbnailUrl;
  }

  // Skills & Tools
  const skills = normalizeStringArray(
    input.skills !== undefined
      ? input.skills
      : incomingMeta.skills !== undefined
      ? incomingMeta.skills
      : existing.skills
  );
  const tools = normalizeStringArray(
    input.tools !== undefined
      ? input.tools
      : incomingMeta.tools !== undefined
      ? incomingMeta.tools
      : incomingMeta.software !== undefined
      ? incomingMeta.software
      : existing.tools ?? existing.software
  );

  // Contributors & Credits
  const rawContributors =
    input.contributors !== undefined
      ? input.contributors
      : incomingMeta.contributors !== undefined
      ? incomingMeta.contributors
      : incomingMeta.credits !== undefined
      ? incomingMeta.credits
      : existing.contributors ?? existing.credits;

  const cleanContributors: SanitizedContributor[] = [];
  if (Array.isArray(rawContributors)) {
    for (const c of rawContributors) {
      if (!c || typeof c !== "object" || typeof c.name !== "string" || !c.name.trim()) {
        continue;
      }
      const cleanUrl =
        typeof c.url === "string" && c.url.trim()
          ? sanitizeExternalUrl(c.url.trim())
          : undefined;
      if (typeof c.url === "string" && c.url.trim() && !cleanUrl) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Invalid link URL for contributor "${c.name.trim()}"`,
          422
        );
      }
      cleanContributors.push({
        id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : undefined,
        name: c.name.trim(),
        role:
          typeof c.role === "string" && c.role.trim()
            ? c.role.trim()
            : "Collaborator",
        username:
          typeof c.username === "string" && c.username.trim()
            ? c.username.trim()
            : undefined,
        url: cleanUrl || undefined,
        urlLabel:
          typeof c.urlLabel === "string" && c.urlLabel.trim()
            ? c.urlLabel.trim()
            : undefined,
        avatarUrl: sanitizePersistedProjectUrl(c.avatarUrl) || undefined,
      });
    }
  }

  const explicitSoftwareString =
    typeof incomingMeta.software === "string" && incomingMeta.software.trim()
      ? incomingMeta.software.trim()
      : typeof existing.software === "string" && existing.software.trim()
      ? existing.software.trim()
      : tools.length > 0
      ? tools.join(", ")
      : undefined;

  const hasExplicitFeatured =
    input.featured !== undefined ||
    incomingMeta.featured !== undefined ||
    existing.featured !== undefined;
  const featuredValue = hasExplicitFeatured
    ? input.featured !== undefined
      ? Boolean(input.featured)
      : incomingMeta.featured !== undefined
      ? Boolean(incomingMeta.featured)
      : Boolean(existing.featured)
    : undefined;

  const nextMeta: Record<string, any> = {
    ...merged,
    fullDescription,
    background,
    objectives,
    creativeApproach,
    coverAssetId: coverAssetId || undefined,
    previewAssetId: coverAssetId || undefined,
    coverUrl: persistedCoverUrl || undefined,
    coverAlt: pickOptionalString(
      input.coverAlt,
      incomingMeta.coverAlt,
      existing.coverAlt
    ),
    youtubeUrl: cleanYoutubeUrl,
    youtubeVideoId,
    youtubeThumbnailUrl,
    soundCloudUrl: cleanSoundCloudUrl,
    externalUrl: cleanExternalUrl,
    deployedUrl: cleanExternalUrl,
    projectUrl: cleanExternalUrl,
    externalUrlLabel,
    galleryAssets: cleanGallery.length > 0 ? cleanGallery : undefined,
    skills: skills.length > 0 ? skills : undefined,
    tools: tools.length > 0 ? tools : undefined,
    software: explicitSoftwareString,
    projectType:
      input.projectType ?? incomingMeta.projectType ?? existing.projectType,
    style: pickOptionalString(input.style, incomingMeta.style, existing.style),
    duration: pickOptionalString(
      input.duration,
      incomingMeta.duration,
      existing.duration
    ),
    completionDate: pickOptionalString(
      input.completionDate,
      incomingMeta.completionDate,
      existing.completionDate
    ),
    canvasDimensions: pickOptionalString(
      input.canvasDimensions,
      incomingMeta.canvasDimensions,
      existing.canvasDimensions
    ),
    colorProfile: pickOptionalString(
      input.colorProfile,
      incomingMeta.colorProfile,
      existing.colorProfile
    ),
    versionTag: pickOptionalString(
      input.versionTag,
      incomingMeta.versionTag,
      existing.versionTag
    ),
    featured: featuredValue,
    contributors: cleanContributors.length > 0 ? cleanContributors : undefined,
    credits: cleanContributors.length > 0 ? cleanContributors : undefined,
    isPublished: pubState.isPublished,
    publicationStatus: pubState.publicationStatus,
    publishedAt: pubState.isPublished
      ? existing.publishedAt || incomingMeta.publishedAt || new Date().toISOString()
      : undefined,
  };

  if (
    input.galleryAssets !== undefined ||
    incomingMeta.galleryAssets !== undefined
  ) {
    nextMeta.galleryAssets = cleanGallery;
  }
  if (input.skills !== undefined || incomingMeta.skills !== undefined) {
    nextMeta.skills = skills;
  }
  if (input.tools !== undefined || incomingMeta.tools !== undefined) {
    nextMeta.tools = tools;
  }
  if (
    input.contributors !== undefined ||
    incomingMeta.contributors !== undefined ||
    incomingMeta.credits !== undefined
  ) {
    nextMeta.contributors = cleanContributors;
    nextMeta.credits = cleanContributors;
  }

  // Remove undefined properties so JSON stays clean and compact
  for (const key of Object.keys(nextMeta)) {
    if (nextMeta[key] === undefined) {
      delete nextMeta[key];
    }
  }

  return nextMeta;
}

/**
 * Verifies ownership of referenced Supabase Asset IDs inside the transaction and,
 * when publishing a project, attaches unversioned showcase assets to an Approved showcase version
 * so public visitors can view published gallery images & download documents via expiring signed URLs
 * without weakening Phase 1/3.9 Draft/Rejected/Unversioned workspace security.
 */
export async function syncProjectShowcaseAssets(
  tx: any,
  params: {
    projectId: string;
    creatorId: string;
    isPublished: boolean;
    visibility: Visibility;
    metadata: Record<string, any>;
    showcaseAssetIds?: string[];
  }
): Promise<void> {
  if (!tx?.asset || typeof tx.asset.findMany !== "function") {
    return;
  }

  const referencedIds = new Set<string>();
  if (isUuidString(params.metadata.coverAssetId)) {
    referencedIds.add(params.metadata.coverAssetId);
  }
  if (isUuidString(params.metadata.previewAssetId)) {
    referencedIds.add(params.metadata.previewAssetId);
  }
  if (Array.isArray(params.metadata.galleryAssets)) {
    for (const item of params.metadata.galleryAssets) {
      if (isUuidString(item?.assetId)) {
        referencedIds.add(item.assetId);
      }
    }
  }
  if (Array.isArray(params.showcaseAssetIds)) {
    for (const id of params.showcaseAssetIds) {
      if (isUuidString(id)) {
        referencedIds.add(id);
      }
    }
  }

  if (referencedIds.size === 0) return;

  const ids = Array.from(referencedIds);
  const assets = await tx.asset.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      projectId: true,
      versionId: true,
    },
  });

  for (const asset of assets) {
    if (asset.projectId !== params.projectId) {
      throw new AppError(
        "FORBIDDEN",
        "Referenced media asset does not belong to this project",
        403
      );
    }
  }

  // Ensure missing coverAssetId doesn't dangle
  const existingAssetIds = new Set(assets.map((a: any) => a.id));
  if (params.metadata.coverAssetId && !existingAssetIds.has(params.metadata.coverAssetId)) {
    delete params.metadata.coverAssetId;
    delete params.metadata.previewAssetId;
  }

  // Only promote unversioned showcase assets to an Approved showcase version when published publicly
  if (!params.isPublished || params.visibility !== Visibility.Public) {
    return;
  }

  const unversionedIds = assets
    .filter((a: any) => !a.versionId)
    .map((a: any) => a.id as string);

  if (unversionedIds.length === 0 || !tx.version || typeof tx.version.create !== "function") {
    return;
  }

  if (typeof tx.$executeRaw === "function") {
    try {
      await tx.$executeRaw`SELECT id FROM projects WHERE id = ${params.projectId} FOR UPDATE`;
    } catch {
      // Mock transaction fallback
    }
  }

  const latestVersion =
    typeof tx.version.findFirst === "function"
      ? await tx.version.findFirst({
          where: { projectId: params.projectId },
          orderBy: { versionNumber: "desc" },
          select: { versionNumber: true },
        })
      : null;

  const nextVersionNumber = (latestVersion?.versionNumber ?? 0) + 1;

  const showcaseVersion = await tx.version.create({
    data: {
      projectId: params.projectId,
      versionNumber: nextVersionNumber,
      status: VersionStatus.Approved,
      createdById: params.creatorId,
    },
  });

  if (typeof tx.asset.updateMany === "function") {
    await tx.asset.updateMany({
      where: {
        id: { in: unversionedIds },
        projectId: params.projectId,
        versionId: null,
      },
      data: {
        versionId: showcaseVersion.id,
      },
    });
  }
}

/**
 * Normalizes, deduplicates, and links project tags inside an existing Prisma transaction
 * using minimal round trips so remote database transactions do not hit timeout or P2002 errors.
 */
export async function syncProjectTags(
  tx: any,
  projectId: string,
  rawTags: string[],
  options: { replaceExisting?: boolean } = {}
): Promise<void> {
  if (options.replaceExisting && typeof tx.projectTag?.deleteMany === "function") {
    await tx.projectTag.deleteMany({ where: { projectId } });
  }

  const normalizedTagNames = Array.from(
    new Set(
      rawTags
        .map((raw) => raw.toLowerCase().trim().replace(/[^a-z0-9-_]/g, ""))
        .filter(Boolean)
    )
  );

  if (normalizedTagNames.length === 0) return;

  if (
    typeof tx.tag?.createMany === "function" &&
    typeof tx.tag?.findMany === "function" &&
    typeof tx.projectTag?.createMany === "function"
  ) {
    await tx.tag.createMany({
      data: normalizedTagNames.map((name) => ({ name })),
      skipDuplicates: true,
    });

    const tags = await tx.tag.findMany({
      where: { name: { in: normalizedTagNames } },
      select: { id: true },
    });

    if (tags.length > 0) {
      await tx.projectTag.createMany({
        data: tags.map((tag: { id: string }) => ({
          projectId,
          tagId: tag.id,
        })),
        skipDuplicates: true,
      });
    }
    return;
  }

  // Fallback for lightweight unit-test transaction mocks without createMany/findMany
  for (const tagName of normalizedTagNames) {
    const tag = await tx.tag.upsert({
      where: { name: tagName },
      create: { name: tagName },
      update: {},
    });

    await tx.projectTag.create({
      data: {
        projectId,
        tagId: tag.id,
      },
    });
  }
}

export function stripStoragePathFromAsset<T extends { storagePath?: unknown }>(asset: T) {
  const { storagePath: _storagePath, ...safeAsset } = asset;
  return safeAsset;
}

/**
 * Resolves fresh signed Supabase Storage URLs onto visible project assets, coverUrl,
 * and galleryAssets for API & SSR responses while strictly hiding unauthorized Draft/Rejected/unversioned
 * media from non-members and NEVER leaking raw storagePath.
 */
export async function hydrateProjectMediaForViewer(
  project: any,
  options: { isMember: boolean }
): Promise<any> {
  const { isMember } = options;
  const meta =
    project?.metadata && typeof project.metadata === "object"
      ? ({ ...(project.metadata as Record<string, any>) } as Record<string, any>)
      : {};

  const previewAssetIds = [meta.previewAssetId, meta.coverAssetId].filter(
    (id): id is string => typeof id === "string" && id.length > 0
  );

  const rawAssets: any[] = Array.isArray(project?.assets) ? project.assets : [];
  const rawVersions: any[] = Array.isArray(project?.versions) ? project.versions : [];

  const publishedVersionIds = new Set(
    rawVersions
      .filter((v) => v?.status === "Approved" || v?.status === "Final")
      .map((v) => v.id)
  );

  const isAssetVisibleToViewer = (a: any): boolean => {
    if (isMember) return true;
    const verStatus = a?.version?.status;
    if (verStatus === "Approved" || verStatus === "Final") return true;
    if (a?.versionId && publishedVersionIds.has(a.versionId)) return true;
    if (!a?.versionId && previewAssetIds.includes(a.id)) return true;
    return false;
  };

  const signedUrlByAssetId = new Map<string, string>();
  const assetById = new Map<string, any>();

  const resolveAssetDownloadUrl = async (a: any): Promise<string | null> => {
    if (!a?.id) return null;
    if (signedUrlByAssetId.has(a.id)) {
      return signedUrlByAssetId.get(a.id) || null;
    }
    if (typeof a.downloadUrl === "string" && a.downloadUrl.trim()) {
      signedUrlByAssetId.set(a.id, a.downloadUrl.trim());
      return a.downloadUrl.trim();
    }
    if (typeof a.storagePath === "string" && a.storagePath.trim()) {
      const signed = await storageService.tryGetSignedDownloadUrl(a.storagePath, 3600);
      if (signed) {
        signedUrlByAssetId.set(a.id, signed);
        return signed;
      }
    }
    if (isSafePublicPreviewUrl(a.thumbnailPath)) {
      const thumb = a.thumbnailPath.trim();
      signedUrlByAssetId.set(a.id, thumb);
      return thumb;
    }
    return null;
  };

  const visibleAssets = [];
  for (const asset of rawAssets) {
    if (!isAssetVisibleToViewer(asset)) continue;
    assetById.set(asset.id, asset);
    const downloadUrl = await resolveAssetDownloadUrl(asset);
    const clean = stripStoragePathFromAsset(asset);
    visibleAssets.push(
      downloadUrl !== null && clean.downloadUrl === undefined
        ? { ...clean, downloadUrl }
        : clean
    );
  }

  // Also hydrate version assets if versions are present
  const hydratedVersions = await Promise.all(
    rawVersions
      .filter((v) => isMember || v.status !== "Rejected")
      .map(async (v) => {
        const allowAssets =
          isMember || v.status === "Approved" || v.status === "Final";
        if (!allowAssets || !Array.isArray(v.assets)) {
          return { ...v, assets: [] };
        }
        const vAssets = [];
        for (const va of v.assets) {
          assetById.set(va.id, va);
          const downloadUrl = await resolveAssetDownloadUrl(va);
          const clean = stripStoragePathFromAsset(va);
          vAssets.push(
            downloadUrl !== null && clean.downloadUrl === undefined
              ? { ...clean, downloadUrl }
              : clean
          );
        }
        return { ...v, assets: vAssets };
      })
  );

  // Hydrate galleryAssets
  const rawGallery: any[] = Array.isArray(meta.galleryAssets) ? meta.galleryAssets : [];
  const hydratedGallery: any[] = [];
  for (const item of rawGallery) {
    if (!item || typeof item !== "object") continue;
    if (isUuidString(item.assetId)) {
      const matchedAsset = assetById.get(item.assetId);
      if (!matchedAsset && !isMember) {
        // Asset either doesn't exist or is hidden (Draft/Rejected/Unversioned) for non-member
        continue;
      }
      const signed = matchedAsset ? signedUrlByAssetId.get(matchedAsset.id) || null : null;
      const fallbackMedia = signed || item.mediaUrl || null;
      hydratedGallery.push({
        ...item,
        mediaUrl: fallbackMedia,
        downloadUrl: signed || item.downloadUrl || fallbackMedia,
        posterUrl:
          item.mediaType === "image"
            ? fallbackMedia
            : item.posterUrl || null,
      });
    } else {
      hydratedGallery.push({
        ...item,
        ...(typeof item.mediaUrl === "string"
          ? { mediaUrl: normalizeUploadcareCdnUrl(item.mediaUrl) }
          : {}),
        ...(typeof item.downloadUrl === "string"
          ? { downloadUrl: normalizeUploadcareCdnUrl(item.downloadUrl) }
          : {}),
        ...(typeof item.posterUrl === "string"
          ? { posterUrl: normalizeUploadcareCdnUrl(item.posterUrl) }
          : {}),
      });
    }
  }

  // Cover priority resolution:
  // 1. Authorized uploaded coverAssetId (custom uploaded cover image)
  // 2. Non-placeholder custom coverUrl in metadata
  // 3. YouTube thumbnail fallback if YouTube video exists
  // 4. Preset coverUrl or first authorized image asset signed URL
  // 5. null (for audio placeholder or clean default)
  let resolvedCoverUrl: string | null = null;
  const coverAssetId = isUuidString(meta.coverAssetId)
    ? meta.coverAssetId
    : isUuidString(meta.previewAssetId)
    ? meta.previewAssetId
    : null;

  if (coverAssetId && signedUrlByAssetId.has(coverAssetId)) {
    resolvedCoverUrl = signedUrlByAssetId.get(coverAssetId) || null;
  }

  const rawMetaCover =
    typeof meta.coverUrl === "string" && meta.coverUrl.trim()
      ? normalizeUploadcareCdnUrl(meta.coverUrl.trim())
      : null;

  if (!resolvedCoverUrl && rawMetaCover && !isDefaultPlaceholderCover(rawMetaCover)) {
    resolvedCoverUrl = rawMetaCover;
  }

  const ytId =
    extractYouTubeId(meta.youtubeUrl) ||
    extractYouTubeId(meta.youtubeVideoId) ||
    hydratedGallery
      .map((g) => extractYouTubeId(g?.youtubeId || g?.mediaUrl))
      .find(Boolean) ||
    null;

  if (!resolvedCoverUrl && ytId) {
    resolvedCoverUrl = getYouTubeThumbnail(ytId, "hq");
  }

  if (!resolvedCoverUrl) {
    const explicitGalleryCover = hydratedGallery.find(
      (g) =>
        g?.isCover &&
        g?.mediaType === "image" &&
        typeof (g?.mediaUrl || g?.downloadUrl) === "string" &&
        (g.mediaUrl || g.downloadUrl)
    );
    const firstGalleryImage = hydratedGallery.find(
      (g) =>
        g?.mediaType === "image" &&
        typeof (g?.mediaUrl || g?.downloadUrl) === "string" &&
        (g.mediaUrl || g.downloadUrl)
    );
    const firstImageAsset = visibleAssets.find(
      (a) =>
        typeof a?.mimeType === "string" &&
        a.mimeType.startsWith("image/") &&
        typeof a?.downloadUrl === "string" &&
        a.downloadUrl
    );
    if (explicitGalleryCover) {
      resolvedCoverUrl = explicitGalleryCover.mediaUrl || explicitGalleryCover.downloadUrl;
    } else if (firstImageAsset?.downloadUrl) {
      resolvedCoverUrl = firstImageAsset.downloadUrl;
    } else if (firstGalleryImage) {
      resolvedCoverUrl = firstGalleryImage.mediaUrl || firstGalleryImage.downloadUrl;
    } else if (rawMetaCover) {
      resolvedCoverUrl = rawMetaCover;
    }
  }

  const isPublished =
    typeof meta.isPublished === "boolean"
      ? meta.isPublished && project.visibility !== Visibility.Private
      : project.visibility !== Visibility.Private;

  return {
    ...project,
    assets: visibleAssets,
    ...(Array.isArray(project?.versions) ? { versions: hydratedVersions } : {}),
    isPublished,
    publicationStatus: isPublished ? "Published" : "Draft",
    coverUrl: resolvedCoverUrl,
    metadata: {
      ...meta,
      ...(resolvedCoverUrl ? { coverUrl: resolvedCoverUrl } : {}),
      galleryAssets: hydratedGallery,
      isPublished,
      publicationStatus: isPublished ? "Published" : "Draft",
    },
  };
}
