import {
  IdeaStatus,
  PromotionPaymentStatus,
  PromotionPlacement,
  PromotionStatus,
  PromotionTargetType,
  PromotionType,
  Visibility,
  VersionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { storageService } from "@/lib/storage";
import { normalizeUploadcareCdnUrl } from "@/lib/media-embeds";

export const DEFAULT_PROMOTION_PACKAGES = [
  {
    slug: "essential-boost",
    name: "Essential Boost",
    tagline: "Steady discovery lift across Explore feeds",
    description:
      "Boost your Project, Idea, or Service above standard organic listings in Explore search and category streams for 7 days.",
    priceNpr: 299,
    currency: "NPR",
    durationDays: 7,
    priorityWeight: 15,
    defaultPlacement: PromotionPlacement.Explore,
    supportedContentTypes: [
      PromotionTargetType.Project,
      PromotionTargetType.Idea,
      PromotionTargetType.Service,
    ],
    badgeLabel: "Promoted",
    features: [
      "7-day promoted visibility in Explore",
      "Standard priority boost (+15 weight)",
      "Promoted badge on Projects, Ideas & Services",
      "Real-time impression & click tracking",
    ],
    isActive: true,
    sortOrder: 1,
  },
  {
    slug: "studio-spotlight",
    name: "Studio Spotlight",
    tagline: "Dual Home & Explore visibility for 14 days",
    description:
      "Place your creative work, recruiting idea, or studio service across both the Home showcase and top Explore grids for 14 days.",
    priceNpr: 699,
    currency: "NPR",
    durationDays: 14,
    priorityWeight: 35,
    defaultPlacement: PromotionPlacement.HomeAndExplore,
    supportedContentTypes: [
      PromotionTargetType.Project,
      PromotionTargetType.Idea,
      PromotionTargetType.Service,
    ],
    badgeLabel: "Studio Spotlight",
    features: [
      "14-day dual placement on Home & Explore",
      "Elevated priority boost (+35 weight)",
      "Curated Studio Spotlight badge",
      "Conversion & engagement insights",
    ],
    isActive: true,
    sortOrder: 2,
  },
  {
    slug: "editorial-premier",
    name: "Editorial Premier",
    tagline: "Highest-priority flagship showcase for 30 days",
    description:
      "Maximum visibility priority across Home showcase and Explore top rows for an entire month to reach clients and collaborators.",
    priceNpr: 1499,
    currency: "NPR",
    durationDays: 30,
    priorityWeight: 70,
    defaultPlacement: PromotionPlacement.HomeAndExplore,
    supportedContentTypes: [
      PromotionTargetType.Project,
      PromotionTargetType.Idea,
      PromotionTargetType.Service,
    ],
    badgeLabel: "Premier Pick",
    features: [
      "30-day flagship Home & Explore priority",
      "Highest ranking priority (+70 weight)",
      "Editorial Premier Pick ribbon & accent",
      "Full 30-day analytics & priority review",
    ],
    isActive: true,
    sortOrder: 3,
  },
];

export async function ensureDefaultPromotionPackages() {
  const count = await prisma.promotionPackage.count();
  if (count > 0) return;

  for (const pkg of DEFAULT_PROMOTION_PACKAGES) {
    await prisma.promotionPackage.upsert({
      where: { slug: pkg.slug },
      update: {},
      create: pkg,
    });
  }
}

export async function syncExpiredPromotions() {
  const now = new Date();
  await prisma.promotion.updateMany({
    where: {
      status: PromotionStatus.Active,
      endsAt: { lte: now },
    },
    data: {
      status: PromotionStatus.Expired,
    },
  });
}

export interface EligibilityCheckItem {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export async function evaluatePromotionEligibility(params: {
  targetType: PromotionTargetType | null;
  targetId: string | null;
  creatorId: string | null;
  latestPaymentStatus?: PromotionPaymentStatus | null;
}): Promise<{
  eligible: boolean;
  targetTitle: string | null;
  targetHandle: string | null;
  targetHref: string | null;
  checks: EligibilityCheckItem[];
}> {
  const checks: EligibilityCheckItem[] = [];
  let targetTitle: string | null = null;
  let targetHandle: string | null = null;
  let targetHref: string | null = null;

  if (!params.targetType || !params.targetId) {
    checks.push({
      key: "target",
      label: "Platform Campaign",
      passed: true,
      detail: "Platform-wide administrative promotion",
    });
    return { eligible: true, targetTitle, targetHandle, targetHref, checks };
  }

  const creator = params.creatorId
    ? await prisma.user.findUnique({
        where: { id: params.creatorId },
        select: { id: true, username: true, displayName: true, isSuspended: true },
      })
    : null;

  checks.push({
    key: "creator_standing",
    label: "Creator Standing",
    passed: Boolean(creator && !creator.isSuspended),
    detail: creator
      ? creator.isSuspended
        ? "Creator account is currently suspended"
        : `Active creator (@${creator.username})`
      : "Creator record not found",
  });

  if (params.targetType === PromotionTargetType.Project) {
    const project = await prisma.project.findUnique({
      where: { id: params.targetId },
      select: {
        id: true,
        title: true,
        creatorId: true,
        visibility: true,
        status: true,
        isRemoved: true,
      },
    });
    targetTitle = project?.title ?? null;
    targetHandle = creator?.username ?? null;
    targetHref = project ? `/projects/${encodeURIComponent(project.id)}` : null;

    const ownerMatch = Boolean(project && (!params.creatorId || project.creatorId === params.creatorId));
    const isPublic = project?.visibility === Visibility.Public && !project?.isRemoved;

    checks.push({
      key: "content_exists",
      label: "Project Exists & Ownership",
      passed: ownerMatch,
      detail: project
        ? ownerMatch
          ? `Project "${project.title}" belongs to creator`
          : "Project belongs to another creator"
        : "Project not found or deleted",
    });
    checks.push({
      key: "content_visibility",
      label: "Public Visibility",
      passed: isPublic,
      detail: project
        ? project.isRemoved
          ? "Project was removed by moderation"
          : isPublic
          ? "Project is Public and discoverable"
          : `Project visibility is ${project.visibility} (must be Public)`
        : "Unavailable",
    });
  } else if (params.targetType === PromotionTargetType.Idea) {
    const idea = await prisma.idea.findUnique({
      where: { id: params.targetId },
      select: {
        id: true,
        title: true,
        ownerId: true,
        status: true,
        isRemoved: true,
      },
    });
    targetTitle = idea?.title ?? null;
    targetHandle = creator?.username ?? null;
    targetHref = idea ? `/ideas/${encodeURIComponent(idea.id)}` : null;

    const ownerMatch = Boolean(idea && (!params.creatorId || idea.ownerId === params.creatorId));
    const isPublished = Boolean(
      idea && !idea.isRemoved && idea.status !== IdeaStatus.Draft && idea.status !== IdeaStatus.Archived
    );

    checks.push({
      key: "content_exists",
      label: "Idea Exists & Ownership",
      passed: ownerMatch,
      detail: idea
        ? ownerMatch
          ? `Idea "${idea.title}" belongs to creator`
          : "Idea belongs to another creator"
        : "Idea not found or deleted",
    });
    checks.push({
      key: "content_visibility",
      label: "Recruiting / Open Status",
      passed: isPublished,
      detail: idea
        ? idea.isRemoved
          ? "Idea was removed by moderation"
          : isPublished
          ? `Idea status is ${idea.status}`
          : `Idea status is ${idea.status} (must not be Draft or Archived)`
        : "Unavailable",
    });
  } else if (params.targetType === PromotionTargetType.Service) {
    const service = await prisma.creatorService.findUnique({
      where: { id: params.targetId },
      select: {
        id: true,
        title: true,
        creatorId: true,
        isActive: true,
        isRemoved: true,
      },
    });
    targetTitle = service?.title ?? null;
    targetHandle = creator?.username ?? null;
    targetHref = creator
      ? `/profile/${encodeURIComponent(creator.username)}?tab=services`
      : null;

    const ownerMatch = Boolean(service && (!params.creatorId || service.creatorId === params.creatorId));
    const isActive = Boolean(service?.isActive && !service?.isRemoved);

    checks.push({
      key: "content_exists",
      label: "Service Exists & Ownership",
      passed: ownerMatch,
      detail: service
        ? ownerMatch
          ? `Service "${service.title}" belongs to creator`
          : "Service belongs to another creator"
        : "Service not found or deleted",
    });
    checks.push({
      key: "content_visibility",
      label: "Published Service",
      passed: isActive,
      detail: service
        ? isActive
          ? "Service is Live and open for bookings"
          : "Service is currently a Draft / inactive"
        : "Unavailable",
    });
  }

  if (params.latestPaymentStatus !== undefined) {
    const paid = params.latestPaymentStatus === PromotionPaymentStatus.Completed;
    checks.push({
      key: "khalti_payment",
      label: "Khalti Payment Verification",
      passed: paid,
      detail: paid
        ? "Khalti payment verified (Completed)"
        : `Payment status is ${params.latestPaymentStatus || "Pending"}`,
    });
  }

  const eligible = checks.every((c) => c.passed);
  return { eligible, targetTitle, targetHandle, targetHref, checks };
}

export interface ActivePromotionMeta {
  promotionId: string;
  targetType: PromotionTargetType;
  targetId: string;
  priorityScore: number;
  placementScope: PromotionPlacement;
  badgeLabel: string;
  packageName: string;
  endsAt: string | null;
}

export async function getActivePromotionsMap(
  placementFilter?: "Home" | "Explore"
): Promise<Map<string, ActivePromotionMeta>> {
  await syncExpiredPromotions();
  const now = new Date();

  const placements: PromotionPlacement[] =
    placementFilter === "Home"
      ? [PromotionPlacement.Home, PromotionPlacement.HomeAndExplore]
      : placementFilter === "Explore"
      ? [PromotionPlacement.Explore, PromotionPlacement.HomeAndExplore]
      : [
          PromotionPlacement.Home,
          PromotionPlacement.Explore,
          PromotionPlacement.HomeAndExplore,
        ];

  const rows = await prisma.promotion.findMany({
    where: {
      status: PromotionStatus.Active,
      isFeaturedPlacement: true,
      targetType: { not: null },
      targetId: { not: null },
      placementScope: { in: placements },
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    include: {
      package: {
        select: { name: true, badgeLabel: true, priorityWeight: true },
      },
    },
    orderBy: [{ priorityScore: "desc" }, { startsAt: "desc" }],
  });

  const map = new Map<string, ActivePromotionMeta>();
  for (const row of rows) {
    if (!row.targetType || !row.targetId) continue;
    const key = `${row.targetType}:${row.targetId}`;
    const existing = map.get(key);
    const priorityScore = row.priorityScore || row.package?.priorityWeight || 10;
    if (!existing || priorityScore > existing.priorityScore) {
      map.set(key, {
        promotionId: row.id,
        targetType: row.targetType,
        targetId: row.targetId,
        priorityScore,
        placementScope: row.placementScope,
        badgeLabel: row.package?.badgeLabel || "Promoted",
        packageName: row.package?.name || "Promoted Spotlight",
        endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      });
    }
  }

  return map;
}

export interface HomePromotedSpotlightItem {
  promotionId: string;
  targetType: PromotionTargetType;
  targetId: string;
  title: string;
  subtitle: string;
  category: string;
  coverUrl: string | null;
  href: string;
  badgeLabel: string;
  packageName: string;
  priorityScore: number;
  endsAt: string | null;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  priceLabel?: string;
  statusLabel?: string;
}

export async function getHomePromotedSpotlights(
  limit = 9
): Promise<HomePromotedSpotlightItem[]> {
  const activeMap = await getActivePromotionsMap("Home");
  if (activeMap.size === 0) return [];

  const entries = Array.from(activeMap.values()).sort(
    (a, b) => b.priorityScore - a.priorityScore
  );

  const projectIds = entries
    .filter((e) => e.targetType === PromotionTargetType.Project)
    .map((e) => e.targetId);
  const ideaIds = entries
    .filter((e) => e.targetType === PromotionTargetType.Idea)
    .map((e) => e.targetId);
  const serviceIds = entries
    .filter((e) => e.targetType === PromotionTargetType.Service)
    .map((e) => e.targetId);

  const [projects, ideas, services] = await Promise.all([
    projectIds.length > 0
      ? prisma.project.findMany({
          where: { id: { in: projectIds }, visibility: Visibility.Public, isRemoved: false },
          include: {
            creator: {
              select: { id: true, username: true, displayName: true, avatarUrl: true },
            },
            assets: {
              where: {
                version: {
                  status: { in: [VersionStatus.Approved, VersionStatus.Final] },
                },
              },
              take: 1,
              orderBy: { createdAt: "desc" },
            },
          },
        })
      : Promise.resolve([]),
    ideaIds.length > 0
      ? prisma.idea.findMany({
          where: {
            id: { in: ideaIds },
            isRemoved: false,
            status: { in: [IdeaStatus.Recruiting, IdeaStatus.InProgress, IdeaStatus.Completed] },
          },
          include: {
            owner: {
              select: { id: true, username: true, displayName: true, avatarUrl: true },
            },
            roles: {
              select: { id: true, title: true },
            },
          },
        })
      : Promise.resolve([]),
    serviceIds.length > 0
      ? prisma.creatorService.findMany({
          where: { id: { in: serviceIds }, isActive: true, isRemoved: false },
          include: {
            creator: {
              select: { id: true, username: true, displayName: true, avatarUrl: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const ideaById = new Map(ideas.map((i) => [i.id, i]));
  const serviceById = new Map(services.map((s) => [s.id, s]));

  const items: HomePromotedSpotlightItem[] = [];

  for (const meta of entries) {
    if (meta.targetType === PromotionTargetType.Project) {
      const p = projectById.get(meta.targetId);
      if (!p) continue;
      const pMeta = (p.metadata as Record<string, unknown>) || {};
      const rawCover =
        (typeof pMeta.coverImageUrl === "string" && pMeta.coverImageUrl) ||
        (typeof pMeta.coverUrl === "string" && pMeta.coverUrl) ||
        p.assets[0]?.thumbnailPath ||
        p.assets[0]?.storagePath ||
        null;
      const rawCoverUrl =
        rawCover && typeof rawCover === "string" && !rawCover.startsWith("http") && !rawCover.startsWith("/")
          ? await storageService.tryGetSignedDownloadUrl(rawCover, 3600).catch(() => null)
          : rawCover;
      const coverUrl = normalizeUploadcareCdnUrl(rawCoverUrl);

      items.push({
        promotionId: meta.promotionId,
        targetType: meta.targetType,
        targetId: p.id,
        title: p.title,
        subtitle: p.description || "Promoted creative project showcase",
        category: p.category,
        coverUrl: coverUrl || null,
        href: `/projects/${encodeURIComponent(p.id)}`,
        badgeLabel: meta.badgeLabel,
        packageName: meta.packageName,
        priorityScore: meta.priorityScore,
        endsAt: meta.endsAt,
        creator: {
          id: p.creator.id,
          username: p.creator.username,
          displayName: p.creator.displayName,
          avatarUrl: p.creator.avatarUrl,
        },
        statusLabel: p.status,
      });
    } else if (meta.targetType === PromotionTargetType.Idea) {
      const idea = ideaById.get(meta.targetId);
      if (!idea) continue;
      items.push({
        promotionId: meta.promotionId,
        targetType: meta.targetType,
        targetId: idea.id,
        title: idea.title,
        subtitle: idea.description,
        category: idea.category,
        coverUrl: idea.coverImage || null,
        href: `/ideas/${encodeURIComponent(idea.id)}`,
        badgeLabel: meta.badgeLabel,
        packageName: meta.packageName,
        priorityScore: meta.priorityScore,
        endsAt: meta.endsAt,
        creator: {
          id: idea.owner.id,
          username: idea.owner.username,
          displayName: idea.owner.displayName,
          avatarUrl: idea.owner.avatarUrl,
        },
        statusLabel:
          idea.roles.length > 0
            ? `${idea.status} · ${idea.roles.length} open role${idea.roles.length > 1 ? "s" : ""}`
            : idea.status,
      });
    } else if (meta.targetType === PromotionTargetType.Service) {
      const s = serviceById.get(meta.targetId);
      if (!s) continue;
      items.push({
        promotionId: meta.promotionId,
        targetType: meta.targetType,
        targetId: s.id,
        title: s.title,
        subtitle: s.shortDescription || s.description || "Bookable creator service",
        category: s.category,
        coverUrl: s.coverUrl || null,
        href: `/profile/${encodeURIComponent(s.creator.username)}?tab=services`,
        badgeLabel: meta.badgeLabel,
        packageName: meta.packageName,
        priorityScore: meta.priorityScore,
        endsAt: meta.endsAt,
        creator: {
          id: s.creator.id,
          username: s.creator.username,
          displayName: s.creator.displayName,
          avatarUrl: s.creator.avatarUrl,
        },
        priceLabel:
          s.priceInMinorUnits > BigInt(0)
            ? `${s.currency} ${Math.round(Number(s.priceInMinorUnits) / 100).toLocaleString()}`
            : "Custom Quote",
      });
    }

    if (items.length >= limit) break;
  }

  return items;
}

export async function recordPromotionMetric(
  promotionId: string,
  metric: "impression" | "click" | "redemption"
) {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const dataIncrement =
    metric === "impression"
      ? { impressions: { increment: 1 } }
      : metric === "click"
      ? { clicks: { increment: 1 } }
      : { redemptions: { increment: 1 } };

  const statCreate = {
    promotionId,
    date: todayUtc,
    impressions: metric === "impression" ? 1 : 0,
    clicks: metric === "click" ? 1 : 0,
    redemptions: metric === "redemption" ? 1 : 0,
  };

  await prisma.$transaction([
    prisma.promotion.update({
      where: { id: promotionId },
      data: dataIncrement,
    }),
    prisma.promotionDailyStat.upsert({
      where: {
        promotionId_date: {
          promotionId,
          date: todayUtc,
        },
      },
      create: statCreate,
      update: dataIncrement,
    }),
  ]);
}

export function mapTargetTypeToPromotionType(targetType: PromotionTargetType): PromotionType {
  switch (targetType) {
    case PromotionTargetType.Project:
      return PromotionType.CampaignBoost;
    case PromotionTargetType.Idea:
      return PromotionType.SpotlightChallenge;
    case PromotionTargetType.Service:
      return PromotionType.FeaturedCreator;
  }
}
