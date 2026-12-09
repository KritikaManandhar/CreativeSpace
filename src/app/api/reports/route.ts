import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { createModerationReport } from "@/lib/report-service";

export const dynamic = "force-dynamic";

// POST /api/reports - Submit a moderation report (any authenticated creator/user)
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to submit a report", 401);
    }

    const body = await req.json();
    const result = await createModerationReport(user.id, body);
    if ("error" in result && result.error) {
      return result.error;
    }

    return apiSuccess(result.report, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
