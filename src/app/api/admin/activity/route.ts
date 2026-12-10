import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || "100");
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 100;
    const q = (searchParams.get("q") || "").trim();
    const action = (searchParams.get("action") || "").trim();
    const targetType = (searchParams.get("targetType") || "").trim();
    const dateRange = (searchParams.get("dateRange") || "").trim();

    const where: Prisma.AdminActivityWhereInput = {};

    if (action && action !== "ALL") {
      where.action = action;
    }

    if (targetType && targetType !== "ALL") {
      where.targetType = targetType;
    }

    if (dateRange === "24h" || dateRange === "7d" || dateRange === "30d") {
      const now = Date.now();
      const offsetMs =
        dateRange === "24h"
          ? 24 * 60 * 60 * 1000
          : dateRange === "7d"
            ? 7 * 24 * 60 * 60 * 1000
            : 30 * 24 * 60 * 60 * 1000;
      where.createdAt = { gte: new Date(now - offsetMs) };
    }

    if (q) {
      where.OR = [
        { summary: { contains: q, mode: "insensitive" } },
        { action: { contains: q, mode: "insensitive" } },
        { targetType: { contains: q, mode: "insensitive" } },
        { targetId: { contains: q, mode: "insensitive" } },
        {
          admin: {
            OR: [
              { displayName: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          },
        },
      ];
    }

    const [activities, distinctActions, distinctTargetTypes] = await Promise.all([
      prisma.adminActivity.findMany({
        where,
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
        take: limit,
      }),
      prisma.adminActivity.findMany({
        distinct: ["action"],
        select: { action: true },
        orderBy: { action: "asc" },
      }),
      prisma.adminActivity.findMany({
        distinct: ["targetType"],
        select: { targetType: true },
        orderBy: { targetType: "asc" },
      }),
    ]);

    return apiSuccess({
      activities,
      filters: {
        actions: distinctActions.map((item) => item.action).filter(Boolean),
        targetTypes: distinctTargetTypes.map((item) => item.targetType).filter(Boolean),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
