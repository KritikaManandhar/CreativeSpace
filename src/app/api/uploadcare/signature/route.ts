import { getCurrentUser } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { createUploadcareSignedParams } from "@/lib/uploadcare";

export const dynamic = "force-dynamic";

/**
 * POST /api/uploadcare/signature
 * Issues short-lived HMAC-SHA256 signed upload parameters for authenticated creators.
 */
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError(
        "UNAUTHORIZED",
        "Authentication required to upload media",
        401
      );
    }

    const signed = createUploadcareSignedParams(1800);
    const response = apiSuccess(signed);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
