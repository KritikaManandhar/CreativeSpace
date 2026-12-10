import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const CategoryCreateSchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(50),
  description: z.string().trim().max(240).optional().nullable(),
  isActive: z.boolean().optional(),
});

// GET /api/admin/categories - List all categories with usage metrics
export async function GET() {
  try {
    const [categories, ideaCounts, projectCounts, serviceCounts] = await Promise.all([
      prisma.category.findMany({
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      prisma.idea.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
      prisma.project.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
      prisma.creatorService.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
    ]);

    const normalizeKey = (val: string) => val.trim().toLowerCase();
    const ideaMap = new Map<string, number>();
    const projectMap = new Map<string, number>();
    const serviceMap = new Map<string, number>();

    for (const row of ideaCounts) {
      const key = normalizeKey(row.category);
      ideaMap.set(key, (ideaMap.get(key) || 0) + row._count._all);
    }
    for (const row of projectCounts) {
      const key = normalizeKey(row.category);
      projectMap.set(key, (projectMap.get(key) || 0) + row._count._all);
    }
    for (const row of serviceCounts) {
      const key = normalizeKey(row.category);
      serviceMap.set(key, (serviceMap.get(key) || 0) + row._count._all);
    }

    const enriched = categories.map((cat) => {
      const key = normalizeKey(cat.name);
      const ideas = ideaMap.get(key) || 0;
      const projects = projectMap.get(key) || 0;
      const services = serviceMap.get(key) || 0;
      return {
        ...cat,
        usageCount: {
          ideas,
          projects,
          services,
          total: ideas + projects + services,
        },
      };
    });

    return apiSuccess(enriched);
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/admin/categories - Create category (Admin only)
export async function POST(req: NextRequest) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const body = await req.json();
    const parsed = CategoryCreateSchema.parse(body);
    const trimmedName = parsed.name.trim();

    const existing = await prisma.category.findFirst({
      where: { name: { equals: trimmedName, mode: "insensitive" } },
    });
    if (existing) {
      return apiError("CONFLICT", `Category "${existing.name}" already exists`, 409);
    }

    const category = await prisma.category.create({
      data: {
        name: trimmedName,
        description: parsed.description?.trim() || null,
        isActive: parsed.isActive ?? true,
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "CATEGORY_CREATED",
      targetType: "Category",
      targetId: category.id,
      summary: `Created category "${category.name}"`,
      metadata: {
        categoryName: category.name,
        description: category.description,
        isActive: category.isActive,
      },
    });

    return apiSuccess(
      {
        ...category,
        usageCount: { ideas: 0, projects: 0, services: 0, total: 0 },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
