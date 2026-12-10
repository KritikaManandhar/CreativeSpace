import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { recordPromotionMetric } from "@/lib/promotions";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const TrackSchema = z.object({
  metric: z.enum(["impression", "click", "redemption"]),
});

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { metric } = TrackSchema.parse(body);

    await recordPromotionMetric(id, metric).catch(() => null);

    return apiSuccess({ tracked: true, id, metric });
  } catch (error) {
    return handleApiError(error);
  }
}
