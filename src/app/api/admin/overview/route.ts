import { NextRequest } from "next/server";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import {
  getAdminOverviewPayload,
  requireAdminApi,
  type OverviewChartRange,
} from "@/lib/admin-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const rangeParam = searchParams.get("range");
    const range: OverviewChartRange = rangeParam === "30d" ? "30d" : "6m";

    const payload = await getAdminOverviewPayload(range);
    return apiSuccess(payload);
  } catch (error) {
    return handleApiError(error);
  }
}
