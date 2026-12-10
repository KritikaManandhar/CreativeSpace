import { NextRequest } from "next/server";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { getHomePromotedSpotlights } from "@/lib/promotions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limitParam = parseInt(searchParams.get("limit") || "9", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(18, Math.max(1, limitParam)) : 9;

    const items = await getHomePromotedSpotlights(limit);

    return apiSuccess({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
