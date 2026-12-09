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
    const query = (searchParams.get("q") || "").trim();

    const [
      totalIdeas,
      totalProjects,
      totalPosts,
      totalServices,
      ideas,
      projects,
      posts,
      services,
    ] = await Promise.all([
      prisma.idea.count(),
      prisma.project.count(),
      prisma.post.count(),
      prisma.creatorService.count(),
      prisma.idea.findMany({
        where: query ? { title: { contains: query, mode: "insensitive" } } : undefined,
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          createdAt: true,
          owner: { select: { id: true, username: true, displayName: true } },
          _count: { select: { roles: true, applications: true, participants: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.project.findMany({
        where: query ? { title: { contains: query, mode: "insensitive" } } : undefined,
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          visibility: true,
          createdAt: true,
          creator: { select: { id: true, username: true, displayName: true } },
          _count: { select: { assets: true, versions: true, likes: true, comments: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.post.findMany({
        where: query ? { title: { contains: query, mode: "insensitive" } } : undefined,
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          visibility: true,
          category: true,
          createdAt: true,
          creator: { select: { id: true, username: true, displayName: true } },
          _count: { select: { likes: true, comments: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.creatorService.findMany({
        where: query ? { title: { contains: query, mode: "insensitive" } } : undefined,
        select: {
          id: true,
          title: true,
          category: true,
          pricingModel: true,
          priceInMinorUnits: true,
          currency: true,
          isActive: true,
          createdAt: true,
          creator: { select: { id: true, username: true, displayName: true } },
          _count: { select: { bookings: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
    ]);

    return apiSuccess({
      summary: {
        totalIdeas,
        totalProjects,
        totalPosts,
        totalServices,
      },
      ideas,
      projects,
      posts,
      services: services.map((s) => ({
        ...s,
        priceInMinorUnits: Number(s.priceInMinorUnits),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
