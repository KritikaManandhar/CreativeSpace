import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function parseTargetType(raw: string): "Idea" | "Project" | "Service" | null {
  const lower = raw.trim().toLowerCase();
  if (lower === "idea") return "Idea";
  if (lower === "project") return "Project";
  if (lower === "service") return "Service";
  return null;
}

// GET /api/admin/content/[type]/[id] - Inspect single content item with ownership, dates, reports, and moderation history
export async function GET(
  _req: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const targetType = parseTargetType(params.type);
    if (!targetType) {
      return apiError("VALIDATION_ERROR", "Invalid content type", 400);
    }

    const targetId = params.id;

    const [reports, moderationHistory] = await Promise.all([
      prisma.report.findMany({
        where: { targetType, targetId },
        include: {
          reporter: {
            select: { id: true, username: true, displayName: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.adminActivity.findMany({
        where: { targetType, targetId },
        include: {
          admin: {
            select: { id: true, username: true, displayName: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    if (targetType === "Idea") {
      const idea = await prisma.idea.findUnique({
        where: { id: targetId },
        include: {
          owner: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
              avatarUrl: true,
              isSuspended: true,
              createdAt: true,
            },
          },
          roles: {
            select: {
              id: true,
              title: true,
              quantityNeeded: true,
              compensationType: true,
            },
          },
          _count: {
            select: { roles: true, applications: true, participants: true },
          },
        },
      });
      if (!idea) return apiError("NOT_FOUND", "Idea not found", 404);

      return apiSuccess({
        item: {
          id: idea.id,
          contentType: "Idea",
          title: idea.title,
          description: idea.description,
          category: idea.category,
          objectives: idea.objectives,
          guidelines: idea.guidelines,
          coverImage: idea.coverImage,
          visibility: idea.status === "Draft" ? "Private" : "Public",
          status: idea.status,
          isRemoved: idea.isRemoved,
          removedAt: idea.removedAt?.toISOString() ?? null,
          removedReason: idea.removedReason ?? null,
          restoredAt: idea.restoredAt?.toISOString() ?? null,
          createdAt: idea.createdAt.toISOString(),
          publishedAt:
            idea.publishedAt?.toISOString() ??
            (idea.status !== "Draft" ? idea.createdAt.toISOString() : null),
          updatedAt: idea.updatedAt.toISOString(),
          owner: {
            ...idea.owner,
            createdAt: idea.owner.createdAt.toISOString(),
          },
          publicHref: `/ideas/${idea.id}`,
          details: {
            roles: idea.roles,
            counts: idea._count,
          },
        },
        reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        moderationHistory: moderationHistory.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    }

    if (targetType === "Project") {
      const project = await prisma.project.findUnique({
        where: { id: targetId },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
              avatarUrl: true,
              isSuspended: true,
              createdAt: true,
            },
          },
          _count: {
            select: { assets: true, versions: true, likes: true, comments: true, collaborators: true },
          },
        },
      });
      if (!project) return apiError("NOT_FOUND", "Project not found", 404);

      const meta =
        project.metadata && typeof project.metadata === "object" && !Array.isArray(project.metadata)
          ? (project.metadata as Record<string, unknown>)
          : null;
      const publishedRaw = typeof meta?.publishedAt === "string" ? meta.publishedAt : null;
      const publishedAt =
        publishedRaw && !Number.isNaN(new Date(publishedRaw).getTime())
          ? new Date(publishedRaw).toISOString()
          : project.visibility !== "Private"
          ? project.createdAt.toISOString()
          : null;

      return apiSuccess({
        item: {
          id: project.id,
          contentType: "Project",
          title: project.title,
          description: project.description,
          category: project.category,
          coverImage:
            typeof meta?.coverImage === "string"
              ? meta.coverImage
              : typeof meta?.coverUrl === "string"
              ? meta.coverUrl
              : null,
          visibility: project.visibility,
          status: project.status,
          isRemoved: project.isRemoved,
          removedAt: project.removedAt?.toISOString() ?? null,
          removedReason: project.removedReason ?? null,
          restoredAt: project.restoredAt?.toISOString() ?? null,
          createdAt: project.createdAt.toISOString(),
          publishedAt,
          updatedAt: project.updatedAt.toISOString(),
          owner: {
            ...project.creator,
            createdAt: project.creator.createdAt.toISOString(),
          },
          publicHref: `/projects/${project.id}`,
          details: {
            counts: project._count,
          },
        },
        reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        moderationHistory: moderationHistory.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    }

    const service = await prisma.creatorService.findUnique({
      where: { id: targetId },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
            avatarUrl: true,
            isSuspended: true,
            createdAt: true,
          },
        },
        _count: {
          select: { bookings: true },
        },
      },
    });
    if (!service) return apiError("NOT_FOUND", "Service not found", 404);

    return apiSuccess({
      item: {
        id: service.id,
        contentType: "Service",
        title: service.title,
        description: service.description,
        category: service.category,
        coverImage: service.coverUrl,
        visibility: service.isActive ? "Public" : "Private",
        status: service.isActive ? "Active" : "Paused",
        isRemoved: service.isRemoved,
        removedAt: service.removedAt?.toISOString() ?? null,
        removedReason: service.removedReason ?? null,
        restoredAt: service.restoredAt?.toISOString() ?? null,
        createdAt: service.createdAt.toISOString(),
        publishedAt:
          service.publishedAt?.toISOString() ??
          (service.isActive ? service.createdAt.toISOString() : null),
        updatedAt: service.updatedAt.toISOString(),
        owner: {
          ...service.creator,
          createdAt: service.creator.createdAt.toISOString(),
        },
        publicHref: `/profile/${service.creator.username}?tab=services`,
        details: {
          pricingModel: service.pricingModel,
          durationMinutes: service.durationMinutes,
          priceInMinorUnits: Number(service.priceInMinorUnits),
          currency: service.currency,
          availabilityStatus: service.availabilityStatus,
          sessionFormat: service.sessionFormat,
          counts: service._count,
        },
      },
      reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      moderationHistory: moderationHistory.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
