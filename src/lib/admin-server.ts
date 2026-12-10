import { BookingStatus, Prisma, PromotionStatus, ReportStatus, ReportTargetType } from "@prisma/client";
import { getCurrentUser, isAuthoritativeAdmin, type AuthenticatedSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { syncExpiredPromotions } from "@/lib/promotions";

export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PendingReview,
  BookingStatus.Selected,
  BookingStatus.AlternativeProposed,
  BookingStatus.Confirmed,
];

export const CANCELLED_OR_EXPIRED_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.DeclinedByCreator,
  BookingStatus.DeclinedAlternativeByClient,
  BookingStatus.Expired_RequestUnanswered,
  BookingStatus.Expired_AlternativeUnanswered,
  BookingStatus.CancelledByClient,
  BookingStatus.CancelledByCreator,
  BookingStatus.Cancelled_MutualAgreement,
];

export async function requireAdminApi(): Promise<
  | { authorized: true; user: AuthenticatedSessionUser }
  | { authorized: false; response: ReturnType<typeof apiError> }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      authorized: false,
      response: apiError("UNAUTHORIZED", "Authentication required", 401),
    };
  }
  if (!isAuthoritativeAdmin(user)) {
    return {
      authorized: false,
      response: apiError("FORBIDDEN", "Administrative privileges required", 403),
    };
  }
  return { authorized: true, user };
}

export async function logAdminActivity(params: {
  adminId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Prisma.InputJsonValue;
}) {
  try {
    await prisma.adminActivity.create({
      data: {
        adminId: params.adminId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        summary: params.summary,
        metadata: params.metadata ?? {},
      },
    });
  } catch (err) {
    console.warn("[admin-activity] Failed to record activity:", err);
  }
}

export type OverviewChartRange = "30d" | "6m";

interface BucketSpec {
  key: string;
  label: string;
  start: Date;
  end: Date;
}

function buildBuckets(range: OverviewChartRange, now: Date): BucketSpec[] {
  const buckets: BucketSpec[] = [];

  if (range === "30d") {
    // 6 buckets of 5 days each covering the last 30 days
    for (let i = 5; i >= 0; i--) {
      const end = new Date(now.getTime() - i * 5 * 24 * 60 * 60 * 1000);
      const start = new Date(end.getTime() - 5 * 24 * 60 * 60 * 1000);
      const label = end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      buckets.push({
        key: `${start.toISOString()}_${end.toISOString()}`,
        label,
        start,
        end,
      });
    }
    return buckets;
  }

  // 6 monthly buckets ending in current month
  for (let i = 5; i >= 0; i--) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1, 0, 0, 0, 0);
    const end =
      i === 0
        ? new Date(now.getTime() + 1000)
        : new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0, 23, 59, 59, 999);
    const label = monthDate.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    buckets.push({
      key: `${start.getFullYear()}-${start.getMonth() + 1}`,
      label,
      start,
      end,
    });
  }
  return buckets;
}

interface ReportTargetContext {
  targetTitle: string | null;
  targetSubtitle: string | null;
  targetHref: string | null;
}

/**
 * Batch-resolves human-readable titles, subtitles, and navigation links
 * for open moderation reports so overview reviewers see immediate context.
 */
async function enrichReportsWithTargetContext<
  T extends { targetType: ReportTargetType; targetId: string }
>(reports: T[]): Promise<Array<T & ReportTargetContext>> {
  if (reports.length === 0) return [];

  const byType: Record<ReportTargetType, string[]> = {
    [ReportTargetType.Project]: [],
    [ReportTargetType.User]: [],
    [ReportTargetType.Comment]: [],
    [ReportTargetType.Idea]: [],
    [ReportTargetType.Post]: [],
    [ReportTargetType.Service]: [],
    [ReportTargetType.Booking]: [],
  };

  for (const r of reports) {
    if (byType[r.targetType]) {
      byType[r.targetType].push(r.targetId);
    }
  }

  const [projects, users, comments, ideas, posts, services, bookings] = await Promise.all([
    byType[ReportTargetType.Project].length
      ? prisma.project.findMany({
          where: { id: { in: byType[ReportTargetType.Project] } },
          select: { id: true, title: true, category: true, creator: { select: { username: true } } },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.User].length
      ? prisma.user.findMany({
          where: { id: { in: byType[ReportTargetType.User] } },
          select: { id: true, username: true, displayName: true },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.Comment].length
      ? prisma.comment.findMany({
          where: { id: { in: byType[ReportTargetType.Comment] } },
          select: {
            id: true,
            content: true,
            projectId: true,
            project: { select: { title: true } },
            author: { select: { username: true } },
          },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.Idea].length
      ? prisma.idea.findMany({
          where: { id: { in: byType[ReportTargetType.Idea] } },
          select: { id: true, title: true, category: true },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.Post].length
      ? prisma.post.findMany({
          where: { id: { in: byType[ReportTargetType.Post] } },
          select: { id: true, title: true, type: true },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.Service].length
      ? prisma.creatorService.findMany({
          where: { id: { in: byType[ReportTargetType.Service] } },
          select: { id: true, title: true, category: true, creator: { select: { username: true } } },
        })
      : Promise.resolve([]),
    byType[ReportTargetType.Booking].length
      ? prisma.booking.findMany({
          where: { id: { in: byType[ReportTargetType.Booking] } },
          select: {
            id: true,
            projectTitle: true,
            service: { select: { title: true } },
            client: { select: { username: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const contextMap = new Map<string, ReportTargetContext>();
  for (const p of projects) {
    contextMap.set(`${ReportTargetType.Project}:${p.id}`, {
      targetTitle: p.title,
      targetSubtitle: `Project ? ${p.category} by @${p.creator?.username || "creator"}`,
      targetHref: `/projects/${p.id}`,
    });
  }
  for (const u of users) {
    contextMap.set(`${ReportTargetType.User}:${u.id}`, {
      targetTitle: `${u.displayName} (@${u.username})`,
      targetSubtitle: "Creator account",
      targetHref: `/profile/${u.username}`,
    });
  }
  for (const c of comments) {
    const snippet = c.content.length > 72 ? `${c.content.slice(0, 72)}...` : c.content;
    contextMap.set(`${ReportTargetType.Comment}:${c.id}`, {
      targetTitle: `"${snippet}"`,
      targetSubtitle: `Comment on ${c.project?.title || "project"} by @${c.author?.username || "user"}`,
      targetHref: c.projectId ? `/projects/${c.projectId}` : "/admin/moderation",
    });
  }
  for (const i of ideas) {
    contextMap.set(`${ReportTargetType.Idea}:${i.id}`, {
      targetTitle: i.title,
      targetSubtitle: `Idea ? ${i.category}`,
      targetHref: `/ideas/${i.id}`,
    });
  }
  for (const p of posts) {
    contextMap.set(`${ReportTargetType.Post}:${p.id}`, {
      targetTitle: p.title || "Community post",
      targetSubtitle: `Post ? ${p.type}`,
      targetHref: `/posts/${p.id}`,
    });
  }
  for (const s of services) {
    contextMap.set(`${ReportTargetType.Service}:${s.id}`, {
      targetTitle: s.title,
      targetSubtitle: `Service by @${s.creator?.username || "creator"} ? ${s.category}`,
      targetHref: "/admin/content",
    });
  }
  for (const b of bookings) {
    contextMap.set(`${ReportTargetType.Booking}:${b.id}`, {
      targetTitle: b.projectTitle || b.service?.title || "Service Booking",
      targetSubtitle: `Booking by @${b.client?.username || "client"}`,
      targetHref: "/admin/bookings",
    });
  }

  return reports.map((r) => {
    const ctx = contextMap.get(`${r.targetType}:${r.targetId}`);
    return {
      ...r,
      targetTitle: ctx?.targetTitle ?? `${r.targetType} #${r.targetId.slice(0, 8)}`,
      targetSubtitle: ctx?.targetSubtitle ?? "Reported item",
      targetHref: ctx?.targetHref ?? "/admin/moderation",
    };
  });
}

export async function getAdminOverviewPayload(range: OverviewChartRange = "6m") {
  await syncExpiredPromotions().catch(() => {});
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const buckets = buildBuckets(range, now);

  const firstBucketStart = buckets[0]?.start ?? thirtyDaysAgo;
  const statsWindowStartUtc = new Date(
    Date.UTC(
      firstBucketStart.getFullYear(),
      firstBucketStart.getMonth(),
      firstBucketStart.getDate()
    ) -
      24 * 60 * 60 * 1000
  );
  const statsWindowEndUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + 24 * 60 * 60 * 1000
  );

  const [
    allUsers,
    allIdeas,
    allProjects,
    allPosts,
    allServices,
    allBookings,
    allReports,
    allPromotions,
    promotionDailyStats,
    recentAdminActivities,
    categoriesCount,
    assetAggregate,
  ] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        isSuspended: true,
        suspendedAt: true,
        suspendedReason: true,
        disciplines: true,
        lastActiveAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.idea.findMany({
      select: { id: true, title: true, status: true, category: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.project.findMany({
      select: { id: true, title: true, status: true, category: true, visibility: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.post.findMany({
      select: { id: true, title: true, status: true, type: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.creatorService.findMany({
      select: { id: true, title: true, category: true, isActive: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.booking.findMany({
      select: {
        id: true,
        status: true,
        projectTitle: true,
        agreedPriceInMinorUnits: true,
        currency: true,
        scheduledDateLabel: true,
        timeSlotLabel: true,
        createdAt: true,
        completedAt: true,
        service: { select: { title: true } },
        creator: { select: { id: true, username: true, displayName: true } },
        client: { select: { id: true, username: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.report.findMany({
      include: {
        reporter: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.promotion.findMany({
      include: {
        createdBy: {
          select: { id: true, username: true, displayName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.promotionDailyStat.findMany({
      where: {
        date: {
          gte: statsWindowStartUtc,
          lte: statsWindowEndUtc,
        },
      },
      select: {
        promotionId: true,
        date: true,
        impressions: true,
        clicks: true,
        redemptions: true,
      },
    }),
    prisma.adminActivity.findMany({
      include: {
        admin: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.category.count(),
    prisma.asset.aggregate({ _sum: { fileSize: true }, _count: { id: true } }),
  ]);

  const standingActiveUsersList = allUsers.filter((u) => !u.isSuspended && !u.suspendedAt);
  const activeUsers7dCount = standingActiveUsersList.filter(
    (u) => u.lastActiveAt && u.lastActiveAt >= sevenDaysAgo
  ).length;
  const activeUsers30dCount = standingActiveUsersList.filter(
    (u) => u.lastActiveAt && u.lastActiveAt >= thirtyDaysAgo
  ).length;

  const suspendedUsersList = allUsers.filter((u) => u.isSuspended || Boolean(u.suspendedAt));
  const recentlyRegisteredUsers = allUsers.slice(0, 8);
  const newUsersLast30Days = allUsers.filter((u) => u.createdAt >= thirtyDaysAgo).length;
  const newUsersLast7Days = allUsers.filter((u) => u.createdAt >= sevenDaysAgo).length;

  const activeBookingsList = allBookings.filter((b) => ACTIVE_BOOKING_STATUSES.includes(b.status));
  const completedBookingsList = allBookings.filter((b) => b.status === BookingStatus.Completed);
  const closedBookingsList = allBookings.filter((b) =>
    CANCELLED_OR_EXPIRED_BOOKING_STATUSES.includes(b.status)
  );

  const pendingReportsList = allReports.filter((r) => r.status === ReportStatus.Open);
  const enrichedPendingReports = await enrichReportsWithTargetContext(
    pendingReportsList.slice(0, 8)
  );
  const resolvedReportsCount = allReports.filter((r) => r.status === ReportStatus.Resolved).length;
  const dismissedReportsCount = allReports.filter((r) => r.status === ReportStatus.Dismissed).length;

  const activePromotionsList = allPromotions.filter((p) => p.status === PromotionStatus.Active);

  const userGrowth = buckets.map((bucket) => {
    const newUsers = allUsers.filter(
      (u) => u.createdAt >= bucket.start && u.createdAt <= bucket.end
    ).length;
    const totalUpToBucket = allUsers.filter((u) => u.createdAt <= bucket.end).length;
    const activeUpToBucket = allUsers.filter(
      (u) => u.createdAt <= bucket.end && !u.isSuspended && !u.suspendedAt
    ).length;
    return {
      label: bucket.label,
      newUsers,
      totalUsers: totalUpToBucket,
      activeUsers: activeUpToBucket,
    };
  });

  const contentGrowth = buckets.map((bucket) => {
    const ideas = allIdeas.filter(
      (x) => x.createdAt >= bucket.start && x.createdAt <= bucket.end
    ).length;
    const projects = allProjects.filter(
      (x) => x.createdAt >= bucket.start && x.createdAt <= bucket.end
    ).length;
    const posts = allPosts.filter(
      (x) => x.createdAt >= bucket.start && x.createdAt <= bucket.end
    ).length;
    const services = allServices.filter(
      (x) => x.createdAt >= bucket.start && x.createdAt <= bucket.end
    ).length;
    return {
      label: bucket.label,
      ideas,
      projects,
      posts,
      services,
      total: ideas + projects + posts + services,
    };
  });

  const bookingActivity = buckets.map((bucket) => {
    const inBucket = allBookings.filter(
      (b) => b.createdAt >= bucket.start && b.createdAt <= bucket.end
    );
    const active = inBucket.filter((b) => ACTIVE_BOOKING_STATUSES.includes(b.status)).length;
    const completed = inBucket.filter((b) => b.status === BookingStatus.Completed).length;
    const other = inBucket.length - active - completed;
    return {
      label: bucket.label,
      total: inBucket.length,
      active,
      completed,
      other,
    };
  });

  const promotionActivity = buckets.map((bucket) => {
    const activeInBucket = allPromotions.filter((p) => {
      const startedBeforeEnd = p.startsAt <= bucket.end;
      const notEndedBeforeStart = !p.endsAt || p.endsAt >= bucket.start;
      return (
        startedBeforeEnd &&
        notEndedBeforeStart &&
        (p.status === PromotionStatus.Active || p.status === PromotionStatus.Ended)
      );
    });

    const bucketStartUtcDay =
      range === "30d"
        ? Date.UTC(bucket.end.getUTCFullYear(), bucket.end.getUTCMonth(), bucket.end.getUTCDate()) -
          4 * 24 * 60 * 60 * 1000
        : Date.UTC(bucket.start.getFullYear(), bucket.start.getMonth(), bucket.start.getDate());
    const bucketEndUtcDay =
      range === "30d"
        ? Date.UTC(bucket.end.getUTCFullYear(), bucket.end.getUTCMonth(), bucket.end.getUTCDate())
        : Date.UTC(bucket.end.getFullYear(), bucket.end.getMonth(), bucket.end.getDate());

    const statsInBucket = promotionDailyStats.filter((stat) => {
      const statMs = stat.date.getTime();
      return statMs >= bucketStartUtcDay && statMs <= bucketEndUtcDay;
    });

    const impressions = statsInBucket.reduce((acc, s) => acc + s.impressions, 0);
    const clicks = statsInBucket.reduce((acc, s) => acc + s.clicks, 0);
    const redemptions = statsInBucket.reduce((acc, s) => acc + s.redemptions, 0);

    return {
      label: bucket.label,
      activePromotions: activeInBucket.filter((p) => p.status === PromotionStatus.Active).length,
      impressions,
      clicks,
      redemptions,
    };
  });

  const latestUserPt = userGrowth[userGrowth.length - 1];
  const prevUserPt = userGrowth.length >= 2 ? userGrowth[userGrowth.length - 2] : null;
  const latestContentPt = contentGrowth[contentGrowth.length - 1];
  const prevContentPt = contentGrowth.length >= 2 ? contentGrowth[contentGrowth.length - 2] : null;
  const latestBookingPt = bookingActivity[bookingActivity.length - 1];
  const prevBookingPt = bookingActivity.length >= 2 ? bookingActivity[bookingActivity.length - 2] : null;
  const latestPromoPt = promotionActivity[promotionActivity.length - 1];
  const prevPromoPt = promotionActivity.length >= 2 ? promotionActivity[promotionActivity.length - 2] : null;

  const deltas = {
    bucketLabel: latestUserPt?.label ?? "",
    prevBucketLabel: prevUserPt?.label ?? null,
    newUsers: latestUserPt?.newUsers ?? 0,
    prevNewUsers: prevUserPt?.newUsers ?? 0,
    newContent: latestContentPt?.total ?? 0,
    prevNewContent: prevContentPt?.total ?? 0,
    newIdeas: latestContentPt?.ideas ?? 0,
    newProjects: latestContentPt?.projects ?? 0,
    newPosts: latestContentPt?.posts ?? 0,
    newServices: latestContentPt?.services ?? 0,
    newBookings: latestBookingPt?.total ?? 0,
    prevNewBookings: prevBookingPt?.total ?? 0,
    completedBookings: latestBookingPt?.completed ?? 0,
    prevCompletedBookings: prevBookingPt?.completed ?? 0,
    promoImpressions: latestPromoPt?.impressions ?? 0,
    prevPromoImpressions: prevPromoPt?.impressions ?? 0,
    promoRedemptions: latestPromoPt?.redemptions ?? 0,
    prevPromoRedemptions: prevPromoPt?.redemptions ?? 0,
  };

  const totalStorageBytes = assetAggregate._sum.fileSize || 0;
  const totalStorageMB = Math.round((totalStorageBytes / (1024 * 1024)) * 10) / 10;

  return {
    stats: {
      totalUsers: allUsers.length,
      activeUsers: standingActiveUsersList.length,
      standingActiveUsers: standingActiveUsersList.length,
      activeUsers7d: activeUsers7dCount,
      activeUsers30d: activeUsers30dCount,
      suspendedUsers: suspendedUsersList.length,
      recentUsersCount: newUsersLast7Days,
      newUsersLast30Days,
      totalIdeas: allIdeas.length,
      totalProjects: allProjects.length,
      totalPosts: allPosts.length,
      totalServices: allServices.length,
      activeServices: allServices.filter((s) => s.isActive).length,
      totalBookings: allBookings.length,
      activeBookings: activeBookingsList.length,
      completedBookings: completedBookingsList.length,
      closedBookings: closedBookingsList.length,
      pendingReports: pendingReportsList.length,
      resolvedReports: resolvedReportsCount,
      dismissedReports: dismissedReportsCount,
      totalReports: allReports.length,
      activePromotions: activePromotionsList.length,
      totalPromotions: allPromotions.length,
      totalCategories: categoriesCount,
      totalAssets: assetAggregate._count.id,
      totalStorageMB,
      deltas,
    },
    charts: {
      range,
      userGrowth,
      contentGrowth,
      bookingActivity,
      promotionActivity,
    },
    users: {
      activeCount: standingActiveUsersList.length,
      suspendedCount: suspendedUsersList.length,
      recent: recentlyRegisteredUsers,
      suspended: suspendedUsersList.slice(0, 8),
    },
    bookings: {
      active: activeBookingsList.slice(0, 6).map((b) => ({
        ...b,
        agreedPriceInMinorUnits: Number(b.agreedPriceInMinorUnits),
      })),
      completed: completedBookingsList.slice(0, 6).map((b) => ({
        ...b,
        agreedPriceInMinorUnits: Number(b.agreedPriceInMinorUnits),
      })),
    },
    moderation: {
      pendingReports: enrichedPendingReports,
      unresolvedCount: pendingReportsList.length,
    },
    promotions: {
      active: activePromotionsList.slice(0, 6),
      all: allPromotions.slice(0, 10),
    },
    recentAdminActivities,
  };
}
