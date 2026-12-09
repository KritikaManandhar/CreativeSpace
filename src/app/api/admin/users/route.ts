import { NextRequest } from "next/server";
import { Prisma, ReportStatus, ReportTargetType, UserRole } from "@prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function parseDateBoundary(value: string | null, endOfDay: boolean): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
      : trimmed
  );
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const filter = (searchParams.get("status") || "all").toLowerCase();
    const dateRange = (searchParams.get("dateRange") || "all").toLowerCase();
    const registeredFrom = parseDateBoundary(searchParams.get("registeredFrom"), false);
    const registeredTo = parseDateBoundary(searchParams.get("registeredTo"), true);
    const query = (searchParams.get("q") || "").trim();

    const now = Date.now();
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const nonAdminWhere: Prisma.UserWhereInput = {
      role: { not: UserRole.ADMIN },
      isAdmin: false,
    };

    const userReports = await prisma.report.findMany({
      where: { targetType: ReportTargetType.User },
      select: {
        targetId: true,
        status: true,
      },
    });

    const reportStatsByUserId = new Map<string, { total: number; open: number }>();
    for (const report of userReports) {
      const entry = reportStatsByUserId.get(report.targetId) || { total: 0, open: 0 };
      entry.total += 1;
      if (report.status === ReportStatus.Open) {
        entry.open += 1;
      }
      reportStatsByUserId.set(report.targetId, entry);
    }

    const openReportedUserIds = Array.from(reportStatsByUserId.entries())
      .filter(([, counts]) => counts.open > 0)
      .map(([id]) => id);

    const andConditions: Prisma.UserWhereInput[] = [nonAdminWhere];

    if (filter === "active") {
      andConditions.push({ isSuspended: false, suspendedAt: null });
    } else if (filter === "suspended") {
      andConditions.push({ OR: [{ isSuspended: true }, { suspendedAt: { not: null } }] });
    } else if (filter === "recent") {
      andConditions.push({ createdAt: { gte: thirtyDaysAgo } });
    } else if (filter === "reported") {
      andConditions.push({ id: { in: openReportedUserIds } });
    }

    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (dateRange === "7d") {
      createdAtFilter.gte = new Date(now - 7 * 24 * 60 * 60 * 1000);
    } else if (dateRange === "30d") {
      createdAtFilter.gte = thirtyDaysAgo;
    } else if (dateRange === "90d") {
      createdAtFilter.gte = new Date(now - 90 * 24 * 60 * 60 * 1000);
    }
    if (registeredFrom && (!createdAtFilter.gte || registeredFrom > (createdAtFilter.gte as Date))) {
      createdAtFilter.gte = registeredFrom;
    }
    if (registeredTo) {
      createdAtFilter.lte = registeredTo;
    }
    if (createdAtFilter.gte || createdAtFilter.lte) {
      andConditions.push({ createdAt: createdAtFilter });
    }

    if (query) {
      andConditions.push({
        OR: [
          { id: { equals: query } },
          { id: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
          { username: { contains: query, mode: "insensitive" } },
          { displayName: { contains: query, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.UserWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const [
      users,
      filteredCount,
      totalUsers,
      activeUsers,
      suspendedUsers,
      recentUsers,
      openReportedUsersCount,
      moderationGroups,
    ] = await Promise.all([
      prisma.user.findMany({
        where,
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
          _count: {
            select: {
              createdProjects: true,
              createdIdeas: true,
              createdPosts: true,
              creatorServices: true,
              bookingsAsClient: true,
              bookingsAsCreator: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: nonAdminWhere }),
      prisma.user.count({ where: { ...nonAdminWhere, isSuspended: false, suspendedAt: null } }),
      prisma.user.count({
        where: {
          ...nonAdminWhere,
          OR: [{ isSuspended: true }, { suspendedAt: { not: null } }],
        },
      }),
      prisma.user.count({ where: { ...nonAdminWhere, createdAt: { gte: thirtyDaysAgo } } }),
      openReportedUserIds.length > 0
        ? prisma.user.count({ where: { ...nonAdminWhere, id: { in: openReportedUserIds } } })
        : Promise.resolve(0),
      prisma.adminActivity.groupBy({
        by: ["targetId"],
        where: {
          targetId: { not: null },
        },
        _count: { _all: true },
      }),
    ]);

    const moderationCountByTargetId = new Map<string, number>();
    for (const row of moderationGroups) {
      if (row.targetId) {
        moderationCountByTargetId.set(row.targetId, row._count._all);
      }
    }

    const normalizedUsers = users.map((user) => {
      const reportCounts = reportStatsByUserId.get(user.id) || { total: 0, open: 0 };
      return {
        ...user,
        role: user.role === UserRole.ADMIN ? "ADMIN" : "USER",
        openReportsCount: reportCounts.open,
        totalReportsCount: reportCounts.total,
        moderationHistoryCount: moderationCountByTargetId.get(user.id) || 0,
      };
    });

    return apiSuccess({
      summary: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        recentUsers,
        reportedUsers: openReportedUsersCount,
        openReportedUsers: openReportedUsersCount,
        filteredCount,
      },
      users: normalizedUsers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
