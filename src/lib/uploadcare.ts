import { createHmac } from "crypto";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/api-response";

const DEFAULT_UPLOADCARE_CDN_BASE = "https://ucarecdn.com";
const UPLOADCARE_UPLOAD_ENDPOINT = "https://upload.uploadcare.com/base/";
const UPLOADCARE_REST_BASE = "https://api.uploadcare.com";
const UUID_SEGMENT_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getUploadcareCdnBase(): string {
  const raw = process.env.NEXT_PUBLIC_UPLOADCARE_CDN_BASE?.trim();
  if (!raw) return DEFAULT_UPLOADCARE_CDN_BASE;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return DEFAULT_UPLOADCARE_CDN_BASE;
    }
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return DEFAULT_UPLOADCARE_CDN_BASE;
  }
}

export function isUploadcareHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (
    host === "ucarecdn.com" ||
    host.endsWith(".ucarecdn.com") ||
    host === "ucarecd.net" ||
    host.endsWith(".ucarecd.net")
  ) {
    return true;
  }

  try {
    const configuredHost = new URL(getUploadcareCdnBase()).hostname.toLowerCase();
    return host === configuredHost;
  } catch {
    return false;
  }
}

/**
 * Extracts a canonical lowercase Uploadcare file UUID from an Uploadcare CDN URL
 * (e.g. https://ucarecdn.com/<uuid>/ or https://<sub>.ucarecd.net/<uuid>/-/preview/)
 * or an internal "uploadcare/<uuid>" reference. Returns null for non-Uploadcare values.
 */
export function extractUploadcareUuid(rawValue: unknown): string | null {
  if (typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("uploadcare/")) {
    const candidate = trimmed.slice("uploadcare/".length).split("/")[0] || "";
    return UUID_SEGMENT_REGEX.test(candidate) ? candidate.toLowerCase() : null;
  }

  if (!/^https?:\/\//i.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (!isUploadcareHostname(parsed.hostname)) return null;
    const segments = parsed.pathname.split("/").filter(Boolean);
    for (const seg of segments) {
      if (UUID_SEGMENT_REGEX.test(seg)) {
        return seg.toLowerCase();
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Recursively collects every Uploadcare URL / reference string found inside nested
 * JSON structures (such as Project.metadata, galleryAssets, supportingMedia arrays, etc.).
 */
export function collectUploadcareUrlsFromValue(
  value: unknown,
  out: Set<string> = new Set<string>()
): Set<string> {
  if (typeof value === "string") {
    if (extractUploadcareUuid(value)) {
      out.add(value.trim());
    }
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectUploadcareUrlsFromValue(item, out);
    }
    return out;
  }
  if (value && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      collectUploadcareUrlsFromValue(entry, out);
    }
  }
  return out;
}

export interface UploadcareSignedUploadParams {
  publicKey: string;
  signature: string;
  expire: string;
  cdnBase: string;
  uploadUrl: string;
}

/**
 * Generates server-signed upload parameters (HMAC-SHA256) using UPLOADCARE_SECRET_KEY.
 * Secret key never leaves the server.
 */
export function createUploadcareSignedParams(
  ttlSeconds = 1800
): UploadcareSignedUploadParams {
  const publicKey = process.env.NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY?.trim();
  const secretKey = process.env.UPLOADCARE_SECRET_KEY?.trim();

  if (!publicKey || !secretKey) {
    throw new AppError(
      "UPLOADCARE_NOT_CONFIGURED",
      "Uploadcare keys are not configured on the server. Ensure NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY and UPLOADCARE_SECRET_KEY are set.",
      503
    );
  }

  const safeTtl = Math.max(60, Math.min(3600, Math.floor(ttlSeconds)));
  const expire = String(Math.floor(Date.now() / 1000) + safeTtl);
  const signature = createHmac("sha256", secretKey)
    .update(expire)
    .digest("hex");

  return {
    publicKey,
    signature,
    expire,
    cdnBase: getUploadcareCdnBase(),
    uploadUrl: UPLOADCARE_UPLOAD_ENDPOINT,
  };
}

/**
 * Checks whether an Uploadcare file UUID is still referenced anywhere across
 * CreativeSpace's public media models. Fails closed (returns true) on unexpected
 * query errors so live media is never mistakenly deleted.
 */
export async function isUploadcareUuidReferenced(rawUuid: string): Promise<boolean> {
  const uuid = rawUuid.trim().toLowerCase();
  if (!UUID_SEGMENT_REGEX.test(uuid)) return true;

  try {
    const [
      userRefs,
      ideaCoverRefs,
      serviceRefs,
      assetRefs,
      uploadIntentRefs,
      postMediaRefs,
      pollOptionRefs,
    ] = await Promise.all([
      typeof (prisma.user as any)?.count === "function"
        ? prisma.user.count({
            where: { avatarUrl: { contains: uuid, mode: "insensitive" } },
          })
        : 0,
      typeof (prisma.idea as any)?.count === "function"
        ? prisma.idea.count({
            where: { coverImage: { contains: uuid, mode: "insensitive" } },
          })
        : 0,
      typeof (prisma.creatorService as any)?.count === "function"
        ? prisma.creatorService.count({
            where: { coverUrl: { contains: uuid, mode: "insensitive" } },
          })
        : 0,
      typeof (prisma.asset as any)?.count === "function"
        ? prisma.asset.count({
            where: {
              OR: [
                { storagePath: { contains: uuid, mode: "insensitive" } },
                { thumbnailPath: { contains: uuid, mode: "insensitive" } },
              ],
            },
          })
        : 0,
      typeof (prisma.uploadIntent as any)?.count === "function"
        ? prisma.uploadIntent.count({
            where: { storagePath: { contains: uuid, mode: "insensitive" } },
          })
        : 0,
      typeof (prisma.postMedia as any)?.count === "function"
        ? prisma.postMedia.count({
            where: {
              OR: [
                { fileUrl: { contains: uuid, mode: "insensitive" } },
                { storagePath: { contains: uuid, mode: "insensitive" } },
                { thumbnailUrl: { contains: uuid, mode: "insensitive" } },
              ],
            },
          })
        : 0,
      typeof (prisma.postPollOption as any)?.count === "function"
        ? prisma.postPollOption.count({
            where: { mediaUrl: { contains: uuid, mode: "insensitive" } },
          })
        : 0,
    ]);

    if (
      userRefs > 0 ||
      ideaCoverRefs > 0 ||
      serviceRefs > 0 ||
      assetRefs > 0 ||
      uploadIntentRefs > 0 ||
      postMediaRefs > 0 ||
      pollOptionRefs > 0
    ) {
      return true;
    }

    // Check JSON fields (projects.metadata and ideas.supportingMedia)
    if (typeof (prisma as any).$queryRaw === "function") {
      const pattern = `%${uuid}%`;
      const [projectJsonRows, ideaJsonRows] = await Promise.all([
        prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM projects WHERE metadata::text ILIKE ${pattern} LIMIT 1
        `,
        prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM ideas WHERE "supportingMedia"::text ILIKE ${pattern} LIMIT 1
        `,
      ]);
      if (
        (Array.isArray(projectJsonRows) && projectJsonRows.length > 0) ||
        (Array.isArray(ideaJsonRows) && ideaJsonRows.length > 0)
      ) {
        return true;
      }
    }

    return false;
  } catch (err) {
    console.warn("Uploadcare reference check skipped due to error:", err);
    return true;
  }
}

async function deleteUploadcareFileFromStorage(uuid: string): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY?.trim();
  const secretKey = process.env.UPLOADCARE_SECRET_KEY?.trim();
  if (!publicKey || !secretKey) return;

  try {
    const res = await fetch(`${UPLOADCARE_REST_BASE}/files/${uuid}/storage/`, {
      method: "DELETE",
      headers: {
        Accept: "application/vnd.uploadcare-v0.7+json",
        Authorization: `Uploadcare.Simple ${publicKey}:${secretKey}`,
      },
    });
    if (!res.ok && res.status !== 404 && res.status !== 410) {
      console.warn(`Uploadcare delete returned HTTP ${res.status} for file ${uuid}`);
    }
  } catch (err) {
    console.warn(`Uploadcare delete failed for file ${uuid}:`, err);
  }
}

/**
 * Deletes candidate Uploadcare files from Uploadcare storage ONLY AFTER confirming
 * zero remaining references exist anywhere in the database.
 */
export async function cleanupUnreferencedUploadcareFiles(
  candidates: Array<string | null | undefined> | Set<string>
): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY?.trim();
  const secretKey = process.env.UPLOADCARE_SECRET_KEY?.trim();
  if (!publicKey || !secretKey) return;

  const candidateList = Array.isArray(candidates) ? candidates : Array.from(candidates);
  const uuids = new Set<string>();
  for (const candidate of candidateList) {
    const uuid = extractUploadcareUuid(candidate);
    if (uuid) uuids.add(uuid);
  }

  if (uuids.size === 0) return;

  await Promise.allSettled(
    Array.from(uuids).map(async (uuid) => {
      const referenced = await isUploadcareUuidReferenced(uuid);
      if (!referenced) {
        await deleteUploadcareFileFromStorage(uuid);
      }
    })
  );
}
