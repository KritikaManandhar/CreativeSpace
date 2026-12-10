import { NextRequest } from "next/server";
import { PromotionPlacement, PromotionTargetType } from "@prisma/client";
import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";
import { ensureDefaultPromotionPackages } from "@/lib/promotions";

export const dynamic = "force-dynamic";

const CreatePackageSchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(80).optional(),
  tagline: z.string().max(160).optional().nullable(),
  description: z.string().max(600).optional().nullable(),
  priceNpr: z.number().int().min(10, "Minimum Khalti amount is NPR 10").max(500000),
  durationDays: z.number().int().min(1).max(365),
  priorityWeight: z.number().int().min(1).max(500),
  defaultPlacement: z
    .nativeEnum(PromotionPlacement)
    .default(PromotionPlacement.HomeAndExplore),
  supportedContentTypes: z
    .array(z.nativeEnum(PromotionTargetType))
    .min(1)
    .default([
      PromotionTargetType.Project,
      PromotionTargetType.Idea,
      PromotionTargetType.Service,
    ]),
  badgeLabel: z.string().min(2).max(40).default("Promoted"),
  features: z.array(z.string().max(140)).default([]),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(100).default(10),
});

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function GET() {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    await ensureDefaultPromotionPackages();

    const packages = await prisma.promotionPackage.findMany({
      include: {
        _count: {
          select: { promotions: true, payments: true },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { priceNpr: "asc" }],
    });

    return apiSuccess(packages);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const body = await req.json();
    const data = CreatePackageSchema.parse(body);

    const baseSlug = toSlug(data.slug || data.name) || `package-${Date.now()}`;
    const existingSlug = await prisma.promotionPackage.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });
    const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const created = await prisma.promotionPackage.create({
      data: {
        slug: finalSlug,
        name: data.name.trim(),
        tagline: data.tagline?.trim() || null,
        description: data.description?.trim() || null,
        priceNpr: data.priceNpr,
        durationDays: data.durationDays,
        priorityWeight: data.priorityWeight,
        defaultPlacement: data.defaultPlacement,
        supportedContentTypes: data.supportedContentTypes,
        badgeLabel: data.badgeLabel.trim(),
        features: data.features.map((f) => f.trim()).filter(Boolean),
        isActive: data.isActive,
        sortOrder: data.sortOrder,
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "PROMOTION_PACKAGE_CREATED",
      targetType: "PromotionPackage",
      targetId: created.id,
      summary: `Created promotion package "${created.name}" (NPR ${created.priceNpr}, ${created.durationDays}d)`,
      metadata: {
        priceNpr: created.priceNpr,
        durationDays: created.durationDays,
        priorityWeight: created.priorityWeight,
        defaultPlacement: created.defaultPlacement,
      },
    });

    return apiSuccess(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
