import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";
import { BUCKET_NAME } from "@/lib/storage";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

const MAX_COVER_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const SAFE_COVER_PATH_REGEX =
  /^(services|posts)\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/;

function inferImageContentType(fileNameOrPath: string, fallback = "image/jpeg"): string {
  const lower = fileNameOrPath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return fallback;
}

function sanitizeImageFilename(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() || "cover.jpg";
  let cleaned = baseName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_")
    .replace(/^[._-]+/, "")
    .slice(0, 160);
  if (!cleaned) cleaned = "cover.jpg";
  return cleaned;
}

function validateCoverStoragePath(storagePath: string): boolean {
  if (!storagePath || storagePath.length > 512) return false;
  if (/[\s\u0000-\u001F\u007F\\]/.test(storagePath) || storagePath.includes("%") || storagePath.includes("..")) {
    return false;
  }
  return SAFE_COVER_PATH_REGEX.test(storagePath);
}

/**
 * POST /api/services/cover
 * Uploads a service cover image directly to private Supabase Storage and returns
 * a persistent application cover URL served via GET /api/services/cover?path=...
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to upload cover artwork", 401);
    }

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof Blob)) {
      return apiError("VALIDATION_ERROR", "Missing image file payload", 400);
    }

    const fileName =
      typeof (fileEntry as File).name === "string" && (fileEntry as File).name
        ? (fileEntry as File).name
        : "cover.jpg";
    const resolvedMime =
      fileEntry.type && ALLOWED_IMAGE_MIME_TYPES.has(fileEntry.type)
        ? fileEntry.type
        : inferImageContentType(fileName, "");

    if (!ALLOWED_IMAGE_MIME_TYPES.has(resolvedMime)) {
      return apiError(
        "UNSUPPORTED_MEDIA_TYPE",
        "Cover artwork must be a JPG, PNG, WebP, or GIF image.",
        415
      );
    }

    if (fileEntry.size <= 0) {
      return apiError("VALIDATION_ERROR", "Uploaded image file is empty", 400);
    }
    if (fileEntry.size > MAX_COVER_BYTES) {
      return apiError("PAYLOAD_TOO_LARGE", "Cover image must be under 8 MB.", 413);
    }

    const sanitizedName = sanitizeImageFilename(fileName);
    const uniquePrefix = `${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const storagePath = `services/${user.id}/${uniquePrefix}_${sanitizedName}`;

    if (!validateCoverStoragePath(storagePath)) {
      return apiError("VALIDATION_ERROR", "Generated cover path failed validation", 400);
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const { error } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: resolvedMime,
        upsert: false,
      });

    if (error) {
      console.error("Supabase Service Cover Upload Error:", error.message || error);
      return apiError(
        "STORAGE_ERROR",
        error.message || "Failed to store cover artwork",
        500
      );
    }

    const coverUrl = `/api/services/cover?path=${encodeURIComponent(storagePath)}`;
    return apiSuccess({ coverUrl, storagePath }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * GET /api/services/cover?path=...
 * Streams authorized service cover images stored in the private Supabase bucket.
 */
export async function GET(req: NextRequest) {
  try {
    const rawPath = req.nextUrl.searchParams.get("path") || "";
    const storagePath = rawPath.trim();

    if (!validateCoverStoragePath(storagePath)) {
      return apiError("VALIDATION_ERROR", "Invalid cover image path", 400);
    }

    const canonicalCoverUrl = `/api/services/cover?path=${encodeURIComponent(storagePath)}`;
    const service = await prisma.creatorService.findFirst({
      where: {
        OR: [
          { coverUrl: canonicalCoverUrl },
          { coverUrl: { endsWith: `/${storagePath}` } },
        ],
      },
      select: {
        id: true,
        creatorId: true,
        isActive: true,
      },
    });

    if (service) {
      if (!service.isActive) {
        const user = await getCurrentUser();
        if (!user || user.id !== service.creatorId) {
          return apiError("FORBIDDEN", "Draft service cover is restricted to its creator", 403);
        }
      }
    } else {
      // Allow immediate modal preview for the authenticated uploader before saving the service
      const user = await getCurrentUser();
      if (!user || !storagePath.startsWith(`services/${user.id}/`)) {
        return apiError("NOT_FOUND", "Cover artwork not found", 404);
      }
    }

    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .download(storagePath);

    if (error || !data) {
      console.error("Supabase Service Cover Download Error:", error?.message || error);
      return apiError("NOT_FOUND", "Cover artwork could not be loaded", 404);
    }

    const buffer = await data.arrayBuffer();
    const contentType = inferImageContentType(
      storagePath,
      data.type && data.type.startsWith("image/") ? data.type : "image/jpeg"
    );

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": service?.isActive ? "public, max-age=300" : "private, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
