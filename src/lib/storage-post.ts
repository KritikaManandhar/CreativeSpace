import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { AppError } from "@/lib/api-response";
import {
  BUCKET_NAME,
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  ALLOWED_MIME_TYPES,
} from "@/lib/storage";

const SAFE_POST_ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const SAFE_STORAGE_FILENAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/;

export function validatePostStoragePath(postId: string, storagePath: string) {
  if (!postId || !SAFE_POST_ID_REGEX.test(postId)) {
    return { valid: false, reason: "Invalid postId for storage path validation" };
  }
  if (typeof storagePath !== "string" || storagePath.length === 0 || storagePath.length > 512) {
    return { valid: false, reason: "Storage path must be a non-empty string up to 512 characters" };
  }
  if (/[\s\u0000-\u001F\u007F\\]/.test(storagePath) || storagePath.includes("%")) {
    return { valid: false, reason: "Storage path contains disallowed characters or traversal sequences" };
  }
  const segments = storagePath.split("/");
  if (segments.length !== 3) {
    return { valid: false, reason: "Storage path must follow exact structure posts/<postId>/<filename>" };
  }
  const [namespace, pathPostId, fileName] = segments;
  if (namespace !== "posts" || pathPostId !== postId) {
    return { valid: false, reason: "Storage path does not match the authorized post namespace" };
  }
  if (!fileName || fileName.includes("..") || !SAFE_STORAGE_FILENAME_REGEX.test(fileName)) {
    return { valid: false, reason: "Storage path filename contains disallowed characters or traversal" };
  }
  return { valid: true };
}

export function buildSafePostStoragePath(postId: string, rawFileName: string): string {
  if (!postId || !SAFE_POST_ID_REGEX.test(postId)) {
    throw new Error("Invalid postId for storage path generation");
  }
  const baseName = rawFileName.split(/[\\/]/).pop() || "file";
  let sanitizedName = baseName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_")
    .replace(/^[._-]+/, "")
    .slice(0, 180);
  if (!sanitizedName) sanitizedName = "media";

  const uniqueSuffix = `${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const storagePath = `posts/${postId}/${uniqueSuffix}_${sanitizedName}`;

  const check = validatePostStoragePath(postId, storagePath);
  if (!check.valid) {
    throw new Error(check.reason || "Generated storage path failed validation");
  }
  return storagePath;
}

export async function generatePostUploadUrl(
  postId: string,
  fileName: string,
  mimeType: string,
  fileSize: number
) {
  if (fileSize > MAX_UPLOAD_SIZE_BYTES) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      `File size exceeds maximum allowed limit of ${MAX_UPLOAD_SIZE_MB}MB`,
      413
    );
  }
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      `File type "${mimeType}" is not supported. Supported: images, audio, video, documents`,
      415
    );
  }

  const storagePath = buildSafePostStoragePath(postId, fileName);
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET_NAME)
    .createSignedUploadUrl(storagePath, { upsert: false });

  if (error || !data) {
    console.error("Supabase Storage Post Upload URL Error:", error?.message || error);
    throw new AppError("STORAGE_ERROR", "Failed to generate signed upload URL for post media", 500);
  }

  return {
    uploadUrl: data.signedUrl,
    storagePath,
    token: data.token,
    expiresIn: 300,
  };
}
