import { NextRequest } from "next/server";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const filter = (searchParams.get("status") || "all").toLowerCase();
    const query = (searchParams.get("q") || "").trim();

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const where: any = {};
    if (filter === "active") {
      where.isSuspended = false;
      where.suspendedAt = null;
    } else if (filter === "suspended") {
      where.OR = [{ isSuspended: true }, { suspendedAt: { not: null } }];
    } else if (filter === "recent") {
      where.createdAt = { gte: thirtyDaysAgo };
    }

    if (query) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { email: { contains: query, mode: "insensitive" } },
            { username: { contains: query, mode: "insensitive" } },
            { displayName: { contains: query, mode: "insensitive" } },
          ],
        },
      ];
    }

    const [users, totalUsers, activeUsers, suspendedUsers, recentUsers] = await Promise.all([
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
        take: 100,
      }),
      prisma.user.count(),
      prisma.user.count({ where: { isSuspended: false, suspendedAt: null } }),
      prisma.user.count({ where: { OR: [{ isSuspended: true }, { suspendedAt: { not: null } }] } }),
      prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    ]);

    return apiSuccess({
      summary: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        recentUsers,
      },
      users,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
