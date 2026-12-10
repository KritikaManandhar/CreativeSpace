import { NextRequest } from "next/server";
import {
  IdeaStatus,
  PromotionStatus,
  ReportStatus,
  ReportTargetType,
  Visibility,
} from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type ContentTypeValue = "Idea" | "Project" | "Service";
type ContentVisibilityValue = "Public" | "Private" | "CollaboratorsOnly";

function extractProjectPublishedAt(
  metadata: unknown,
  visibility: Visibility,
  createdAt: Date
): string | null {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const raw = (metadata as Record<string, unknown>).publishedAt;
    if (typeof raw === "string" && raw.trim()) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
  }
  return visibility !== Visibility.Private ? createdAt.toISOString() : null;
}

const ModerateContentSchema = z.object({
  targetType: z.enum(["Idea", "Project", "Service"]),
  targetId: z.string().min(1),
  action: z.enum(["remove", "restore"]),
  reason: z.string().trim().max(500).optional(),
  resolveOpenReports: z.boolean().optional(),
});

// GET /api/admin/content - Content directory, moderation overview, and audit history
export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const query = (searchParams.get("q") || "").trim();
    const typeFilter = (searchParams.get("type") || "ALL") as "ALL" | ContentTypeValue;
    const visibilityFilter = (searchParams.get("visibility") || "ALL") as
      | "ALL"
      | ContentVisibilityValue;
    const statusFilter = (searchParams.get("status") || "ALL").trim();
    const categoryFilter = (searchParams.get("category") || "ALL").trim();

    const searchWhere = query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" as const } },
            { category: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : undefined;

    const [
      totalIdeas,
      removedIdeas,
      totalProjects,
      publicProjects,
      removedProjects,
      totalServices,
      activeServices,
      removedServices,
      openContentReports,
      ideas,
      projects,
      services,
      reportGroups,
      moderationActivities,
    ] = await Promise.all([
      prisma.idea.count(),
      prisma.idea.count({ where: { isRemoved: true } }),
      prisma.project.count(),
      prisma.project.count({ where: { visibility: Visibility.Public, isRemoved: false } }),
      prisma.project.count({ where: { isRemoved: true } }),
      prisma.creatorService.count(),
      prisma.creatorService.count({ where: { isActive: true, isRemoved: false } }),
      prisma.creatorService.count({ where: { isRemoved: true } }),
      prisma.report.count({
        where: {
          status: ReportStatus.Open,
          targetType: {
            in: [ReportTargetType.Idea, ReportTargetType.Project, ReportTargetType.Service],
          },
        },
      }),
      typeFilter === "ALL" || typeFilter === "Idea"
        ? prisma.idea.findMany({
            where: query
              ? {
                  OR: [
                    ...(searchWhere?.OR || []),
                    { owner: { username: { contains: query, mode: "insensitive" } } },
                    { owner: { displayName: { contains: query, mode: "insensitive" } } },
                    { owner: { email: { contains: query, mode: "insensitive" } } },
                  ],
                }
              : undefined,
            select: {
              id: true,
              title: true,
              description: true,
              category: true,
              coverImage: true,
              status: true,
              publishedAt: true,
              isRemoved: true,
              removedAt: true,
              removedReason: true,
              removedById: true,
              restoredAt: true,
              createdAt: true,
              updatedAt: true,
              owner: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  email: true,
                  avatarUrl: true,
                  isSuspended: true,
                },
              },
              _count: {
                select: { roles: true, applications: true, participants: true },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "Project"
        ? prisma.project.findMany({
            where: query
              ? {
                  OR: [
                    ...(searchWhere?.OR || []),
                    { creator: { username: { contains: query, mode: "insensitive" } } },
                    { creator: { displayName: { contains: query, mode: "insensitive" } } },
                    { creator: { email: { contains: query, mode: "insensitive" } } },
                  ],
                }
              : undefined,
            select: {
              id: true,
              title: true,
              description: true,
              category: true,
              status: true,
              visibility: true,
              metadata: true,
              isRemoved: true,
              removedAt: true,
              removedReason: true,
              removedById: true,
              restoredAt: true,
              createdAt: true,
              updatedAt: true,
              creator: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  email: true,
                  avatarUrl: true,
                  isSuspended: true,
                },
              },
              _count: {
                select: { assets: true, versions: true, likes: true, comments: true },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      typeFilter === "ALL" || typeFilter === "Service"
        ? prisma.creatorService.findMany({
            where: query
              ? {
                  OR: [
                    ...(searchWhere?.OR || []),
                    { creator: { username: { contains: query, mode: "insensitive" } } },
                    { creator: { displayName: { contains: query, mode: "insensitive" } } },
                    { creator: { email: { contains: query, mode: "insensitive" } } },
                  ],
                }
              : undefined,
            select: {
              id: true,
              title: true,
              shortDescription: true,
              description: true,
              coverUrl: true,
              category: true,
              pricingModel: true,
              priceInMinorUnits: true,
              currency: true,
              durationMinutes: true,
              availabilityStatus: true,
              isActive: true,
              publishedAt: true,
              isRemoved: true,
              removedAt: true,
              removedReason: true,
              removedById: true,
              restoredAt: true,
              createdAt: true,
              updatedAt: true,
              creator: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  email: true,
                  avatarUrl: true,
                  isSuspended: true,
                },
              },
              _count: {
                select: { bookings: true },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      prisma.report.groupBy({
        by: ["targetType", "targetId", "status"],
        where: {
          targetType: {
            in: [ReportTargetType.Idea, ReportTargetType.Project, ReportTargetType.Service],
          },
        },
        _count: { _all: true },
      }),
      prisma.adminActivity.findMany({
        where: {
          OR: [
            {
              action: {
                in: [
                  "CONTENT_REMOVED",
                  "CONTENT_RESTORED",
                  "REPORT_RESOLVED",
                  "REPORT_DISMISSED",
                  "CATEGORY_CREATED",
                  "CATEGORY_UPDATED",
                  "CATEGORY_DELETED",
                ],
              },
            },
            {
              targetType: { in: ["Idea", "Project", "Service", "Category"] },
            },
          ],
        },
        include: {
          admin: {
            select: { id: true, username: true, displayName: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
    ]);

    const openReportsMap = new Map<string, number>();
    const totalReportsMap = new Map<string, number>();
    for (const row of reportGroups) {
      const key = `${row.targetType}:${row.targetId}`;
      totalReportsMap.set(key, (totalReportsMap.get(key) || 0) + row._count._all);
      if (row.status === ReportStatus.Open) {
        openReportsMap.set(key, (openReportsMap.get(key) || 0) + row._count._all);
      }
    }

    const normalizedIdeas = ideas.map((idea) => {
      const visibility: ContentVisibilityValue =
        idea.status === IdeaStatus.Draft ? "Private" : "Public";
      const publishedAt =
        idea.publishedAt?.toISOString() ??
        (idea.status !== IdeaStatus.Draft ? idea.createdAt.toISOString() : null);
      const key = `Idea:${idea.id}`;
      return {
        id: idea.id,
        contentType: "Idea" as const,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        coverImage: idea.coverImage,
        visibility,
        status: idea.status,
        isRemoved: idea.isRemoved,
        removedAt: idea.removedAt?.toISOString() ?? null,
        removedReason: idea.removedReason ?? null,
        removedById: idea.removedById ?? null,
        restoredAt: idea.restoredAt?.toISOString() ?? null,
        createdAt: idea.createdAt.toISOString(),
        publishedAt,
        updatedAt: idea.updatedAt.toISOString(),
        owner: idea.owner,
        publicHref: `/ideas/${idea.id}`,
        openReportsCount: openReportsMap.get(key) || 0,
        totalReportsCount: totalReportsMap.get(key) || 0,
        metrics: {
          primaryLabel: "Applications",
          primaryValue: idea._count.applications,
          secondaryLabel: "Open Roles",
          secondaryValue: idea._count.roles,
        },
      };
    });

    const normalizedProjects = projects.map((project) => {
      const meta =
        project.metadata && typeof project.metadata === "object" && !Array.isArray(project.metadata)
          ? (project.metadata as Record<string, unknown>)
          : null;
      const coverUrl =
        typeof meta?.coverImage === "string"
          ? meta.coverImage
          : typeof meta?.coverUrl === "string"
          ? meta.coverUrl
          : null;
      const key = `Project:${project.id}`;
      return {
        id: project.id,
        contentType: "Project" as const,
        title: project.title,
        description: project.description,
        category: project.category,
        coverImage: coverUrl,
        visibility: project.visibility as ContentVisibilityValue,
        status: project.status,
        isRemoved: project.isRemoved,
        removedAt: project.removedAt?.toISOString() ?? null,
        removedReason: project.removedReason ?? null,
        removedById: project.removedById ?? null,
        restoredAt: project.restoredAt?.toISOString() ?? null,
        createdAt: project.createdAt.toISOString(),
        publishedAt: extractProjectPublishedAt(
          project.metadata,
          project.visibility,
          project.createdAt
        ),
        updatedAt: project.updatedAt.toISOString(),
        owner: project.creator,
        publicHref: `/projects/${project.id}`,
        openReportsCount: openReportsMap.get(key) || 0,
        totalReportsCount: totalReportsMap.get(key) || 0,
        metrics: {
          primaryLabel: "Likes",
          primaryValue: project._count.likes,
          secondaryLabel: "Assets",
          secondaryValue: project._count.assets,
        },
      };
    });

    const normalizedServices = services.map((service) => {
      const visibility: ContentVisibilityValue = service.isActive ? "Public" : "Private";
      const key = `Service:${service.id}`;
      return {
        id: service.id,
        contentType: "Service" as const,
        title: service.title,
        description: service.shortDescription || service.description,
        category: service.category,
        coverImage: service.coverUrl,
        visibility,
        status: service.isActive ? "Active" : "Paused",
        isRemoved: service.isRemoved,
        removedAt: service.removedAt?.toISOString() ?? null,
        removedReason: service.removedReason ?? null,
        removedById: service.removedById ?? null,
        restoredAt: service.restoredAt?.toISOString() ?? null,
        createdAt: service.createdAt.toISOString(),
        publishedAt:
          service.publishedAt?.toISOString() ??
          (service.isActive ? service.createdAt.toISOString() : null),
        updatedAt: service.updatedAt.toISOString(),
        owner: service.creator,
        publicHref: `/profile/${service.creator.username}?tab=services`,
        openReportsCount: openReportsMap.get(key) || 0,
        totalReportsCount: totalReportsMap.get(key) || 0,
        metrics: {
          primaryLabel: "Bookings",
          primaryValue: service._count.bookings,
          secondaryLabel: "Rate",
          secondaryValue: `${service.currency} ${Math.round(
            Number(service.priceInMinorUnits) / 100
          ).toLocaleString()}`,
        },
      };
    });

    const allItems = [...normalizedIdeas, ...normalizedProjects, ...normalizedServices]
      .filter((item) => {
        if (visibilityFilter !== "ALL" && item.visibility !== visibilityFilter) {
          return false;
        }
        if (
          categoryFilter !== "ALL" &&
          item.category.toLowerCase() !== categoryFilter.toLowerCase()
        ) {
          return false;
        }
        if (statusFilter !== "ALL") {
          if (statusFilter === "Removed") return item.isRemoved;
          if (statusFilter === "Live") return !item.isRemoved && item.visibility === "Public";
          if (statusFilter === "Reported") return item.openReportsCount > 0;
          if (item.isRemoved) return false;
          return item.status === statusFilter;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return apiSuccess({
      summary: {
        totalIdeas,
        activeIdeas: Math.max(0, totalIdeas - removedIdeas),
        removedIdeas,
        totalProjects,
        publicProjects,
        removedProjects,
        totalServices,
        activeServices,
        removedServices,
        totalRemoved: removedIdeas + removedProjects + removedServices,
        openContentReports,
      },
      items: allItems,
      ideas,
      projects,
      services: services.map((s) => ({
        ...s,
        priceInMinorUnits: Number(s.priceInMinorUnits),
      })),
      moderationHistory: moderationActivities.map((entry) => ({
        ...entry,
        createdAt: entry.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/admin/content - Remove violating content or restore removed content
export async function PATCH(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const body = await req.json();
    const parsed = ModerateContentSchema.parse(body);

    if (parsed.action === "remove" && (!parsed.reason || parsed.reason.length < 3)) {
      return apiError(
        "VALIDATION_ERROR",
        "Please provide a clear policy reason (minimum 3 characters) when removing content",
        400
      );
    }

    const now = new Date();
    const reasonText = parsed.reason?.trim() || null;

    let itemTitle = "";
    let ownerId = "";
    let ownerUsername = "";

    if (parsed.targetType === "Idea") {
      const idea = await prisma.idea.findUnique({
        where: { id: parsed.targetId },
        select: {
          id: true,
          title: true,
          owner: { select: { id: true, username: true } },
        },
      });
      if (!idea) return apiError("NOT_FOUND", "Idea not found", 404);
      itemTitle = idea.title;
      ownerId = idea.owner.id;
      ownerUsername = idea.owner.username;

      await prisma.idea.update({
        where: { id: idea.id },
        data:
          parsed.action === "remove"
            ? {
                isRemoved: true,
                removedAt: now,
                removedReason: reasonText,
                removedById: guard.user.id,
              }
            : {
                isRemoved: false,
                restoredAt: now,
              },
      });
    } else if (parsed.targetType === "Project") {
      const project = await prisma.project.findUnique({
        where: { id: parsed.targetId },
        select: {
          id: true,
          title: true,
          creator: { select: { id: true, username: true } },
        },
      });
      if (!project) return apiError("NOT_FOUND", "Project not found", 404);
      itemTitle = project.title;
      ownerId = project.creator.id;
      ownerUsername = project.creator.username;

      await prisma.project.update({
        where: { id: project.id },
        data:
          parsed.action === "remove"
            ? {
                isRemoved: true,
                removedAt: now,
                removedReason: reasonText,
                removedById: guard.user.id,
              }
            : {
                isRemoved: false,
                restoredAt: now,
              },
      });
    } else {
      const service = await prisma.creatorService.findUnique({
        where: { id: parsed.targetId },
        select: {
          id: true,
          title: true,
          creator: { select: { id: true, username: true } },
        },
      });
      if (!service) return apiError("NOT_FOUND", "Service not found", 404);
      itemTitle = service.title;
      ownerId = service.creator.id;
      ownerUsername = service.creator.username;

      await prisma.creatorService.update({
        where: { id: service.id },
        data:
          parsed.action === "remove"
            ? {
                isRemoved: true,
                removedAt: now,
                removedReason: reasonText,
                removedById: guard.user.id,
              }
            : {
                isRemoved: false,
                restoredAt: now,
              },
      });
    }

    if (parsed.action === "remove") {
      await prisma.promotion.updateMany({
        where: {
          targetType: parsed.targetType,
          targetId: parsed.targetId,
          status: PromotionStatus.Active,
        },
        data: {
          status: PromotionStatus.Paused,
          eligibilityNotes: reasonText
            ? `Paused automatically due to content removal: ${reasonText}`
            : "Paused automatically due to content removal",
        },
      });

      if (parsed.resolveOpenReports !== false) {
        await prisma.report.updateMany({
          where: {
            targetType: parsed.targetType,
            targetId: parsed.targetId,
            status: ReportStatus.Open,
          },
          data: {
            status: ReportStatus.Resolved,
            resolutionNote: reasonText
              ? `Content removed by admin: ${reasonText}`
              : "Content removed by admin",
            resolvedById: guard.user.id,
            resolvedAt: now,
          },
        });
      }
    }

    await logAdminActivity({
      adminId: guard.user.id,
      action: parsed.action === "remove" ? "CONTENT_REMOVED" : "CONTENT_RESTORED",
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      summary:
        parsed.action === "remove"
          ? `Removed ${parsed.targetType.toLowerCase()} "${itemTitle}" (@${ownerUsername})`
          : `Restored ${parsed.targetType.toLowerCase()} "${itemTitle}" (@${ownerUsername})`,
      metadata: {
        contentTitle: itemTitle,
        ownerId,
        ownerUsername,
        reason: reasonText,
      },
    });

    return apiSuccess({
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      isRemoved: parsed.action === "remove",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
