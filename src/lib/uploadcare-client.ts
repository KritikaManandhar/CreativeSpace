"use client";

const DEFAULT_UPLOADCARE_CDN_BASE = "https://ucarecdn.com";
const DEFAULT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_MEDIA_BYTES = 50 * 1024 * 1024;

export interface UploadcareUploadResult {
  uuid: string;
  url: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

export interface UploadcareUploadOptions {
  kind?: "image" | "media";
  maxBytes?: number;
}

interface SignatureApiResponse {
  success?: boolean;
  data?: {
    publicKey: string;
    signature: string;
    expire: string;
    cdnBase?: string;
    uploadUrl?: string;
  };
  error?: {
    message?: string;
  };
}

export function getClientUploadcareCdnBase(): string {
  const raw = process.env.NEXT_PUBLIC_UPLOADCARE_CDN_BASE?.trim();
  if (!raw) return DEFAULT_UPLOADCARE_CDN_BASE;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProtocol.replace(/\/+$/, "");
}

export function isUploadcareCdnUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host === "ucarecdn.com" ||
      host.endsWith(".ucarecdn.com") ||
      host === "ucarecd.net" ||
      host.endsWith(".ucarecd.net")
    );
  } catch {
    return false;
  }
}

/**
 * Uploads a public creative media file directly from the browser to Uploadcare
 * using server-minted HMAC-SHA256 signed upload parameters.
 */
export async function uploadPublicFileToUploadcare(
  file: File,
  options: UploadcareUploadOptions = {}
): Promise<UploadcareUploadResult> {
  const kind = options.kind ?? "image";
  const maxBytes =
    options.maxBytes ??
    (kind === "image" ? DEFAULT_MAX_IMAGE_BYTES : DEFAULT_MAX_MEDIA_BYTES);

  if (file.size <= 0) {
    throw new Error("Selected file is empty.");
  }
  if (file.size > maxBytes) {
    const mb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`File "${file.name}" exceeds the ${mb} MB size limit.`);
  }

  if (kind === "image") {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
      throw new Error("Please select a PNG, JPG, GIF, WebP, or AVIF image file.");
    }
  }

  const sigRes = await fetch("/api/uploadcare/signature", {
    method: "POST",
    credentials: "include",
  });
  const sigJson: SignatureApiResponse | null = await sigRes
    .json()
    .catch(() => null);

  if (!sigRes.ok || !sigJson?.data?.publicKey || !sigJson.data.signature || !sigJson.data.expire) {
    throw new Error(
      sigJson?.error?.message || "Unable to authorize image upload. Please try again."
    );
  }

  const {
    publicKey,
    signature,
    expire,
    cdnBase = getClientUploadcareCdnBase(),
    uploadUrl = "https://upload.uploadcare.com/base/",
  } = sigJson.data;

  const formData = new FormData();
  formData.append("UPLOADCARE_PUB_KEY", publicKey);
  formData.append("UPLOADCARE_STORE", "1");
  formData.append("signature", signature);
  formData.append("expire", expire);
  formData.append("file", file, file.name);

  const ucRes = await fetch(uploadUrl, {
    method: "POST",
    body: formData,
  });

  const ucJson = await ucRes.json().catch(() => null);
  const uuid = typeof ucJson?.file === "string" ? ucJson.file.trim() : "";

  if (!ucRes.ok || !uuid) {
    const detail =
      typeof ucJson?.error?.content === "string"
        ? ucJson.error.content
        : typeof ucJson?.error === "string"
        ? ucJson.error
        : `Uploadcare upload failed (HTTP ${ucRes.status})`;
    throw new Error(detail);
  }

  const cleanBase = cdnBase.replace(/\/+$/, "");
  const url = `${cleanBase}/${uuid}/`;

  return {
    uuid,
    url,
    storagePath: `uploadcare/${uuid}`,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    fileSize: file.size,
  };
}
