import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { generatePostUploadUrl } from "@/lib/storage-post";
import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { BUCKET_NAME } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to upload media", 401);
    }

    const body = await req.json();
    const fileName = String(body.fileName || "media");
    const mimeType = String(body.mimeType || "image/jpeg");
    const fileSize = Number(body.fileSize || 0);
    const postId = body.postId ? String(body.postId) : randomUUID();

    const uploadInfo = await generatePostUploadUrl(postId, fileName, mimeType, fileSize);

    // Also compute public/accessible preview URL
    const { data } = supabaseAdmin.storage
      .from(BUCKET_NAME)
      .getPublicUrl(uploadInfo.storagePath);

    return apiSuccess({
      uploadUrl: uploadInfo.uploadUrl,
      storagePath: uploadInfo.storagePath,
      fileUrl: data?.publicUrl || uploadInfo.storagePath,
      fileName,
      mimeType,
      fileSize,
      postId,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
