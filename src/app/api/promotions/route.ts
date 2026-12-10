import { NextRequest } from "next/server";
import { IdeaStatus, PromotionTargetType, Visibility } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import {
  ensureDefaultPromotionPackages,
  syncExpiredPromotions,
} from "@/lib/promotions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await Promise.all([ensureDefaultPromotionPackages(), syncExpiredPromotions()]);

    const viewer = await getCurrentUser();
    const { searchParams } = new URL(req.url);
    const includeContent = searchParams.get("includeContent") !== "false";

    const packages = await prisma.promotionPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { priceNpr: "asc" }],
    });

    if (!viewer?.id) {
      return apiSuccess({
        packages,
        myPromotions: [],
        eligibleContent: {
          projects: [],
          ideas: [],
          services: [],
        },
      });
    }

    const [myPromotions, projects, ideas, services] = await Promise.all([
      prisma.promotion.findMany({
        where: { creatorId: viewer.id },
        include: {
          package: {
            select: {
              id: true,
              name: true,
              slug: true,
              priceNpr: true,
              durationDays: true,
              priorityWeight: true,
              badgeLabel: true,
              defaultPlacement: true,
            },
          },
          payments: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              pidx: true,
              purchaseOrderId: true,
              transactionId: true,
              amountNpr: true,
              status: true,
              createdAt: true,
              verifiedAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      includeContent
        ? prisma.project.findMany({
            where: {
              creatorId: viewer.id,
              visibility: Visibility.Public,
            },
            select: {
              id: true,
              title: true,
              category: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
      includeContent
        ? prisma.idea.findMany({
            where: {
              ownerId: viewer.id,
              status: {
                in: [IdeaStatus.Recruiting, IdeaStatus.InProgress, IdeaStatus.Completed],
              },
            },
            select: {
              id: true,
              title: true,
              category: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
      includeContent
        ? prisma.creatorService.findMany({
            where: {
              creatorId: viewer.id,
              isActive: true,
            },
            select: {
              id: true,
              title: true,
              category: true,
              priceInMinorUnits: true,
              currency: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ]);

    return apiSuccess({
      packages,
      myPromotions: myPromotions.map((p) => ({
        ...p,
        latestPayment: p.payments[0] ?? null,
      })),
      eligibleContent: {
        projects: projects.map((p) => ({
          id: p.id,
          targetType: PromotionTargetType.Project,
          title: p.title,
          category: p.category,
          status: p.status,
        })),
        ideas: ideas.map((i) => ({
          id: i.id,
          targetType: PromotionTargetType.Idea,
          title: i.title,
          category: i.category,
          status: i.status,
        })),
        services: services.map((s) => ({
          id: s.id,
          targetType: PromotionTargetType.Service,
          title: s.title,
          category: s.category,
          status: "Live",
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
