import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const CategoryUpdateSchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(50).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  isActive: z.boolean().optional(),
  syncContentCategories: z.boolean().optional(),
});

// PATCH /api/admin/categories/[id] - Edit or toggle a category
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const categoryId = params.id;
    const existing = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!existing) {
      return apiError("NOT_FOUND", "Category not found", 404);
    }

    const body = await req.json();
    const parsed = CategoryUpdateSchema.parse(body);

    const nextName = parsed.name ? parsed.name.trim() : existing.name;
    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const conflict = await prisma.category.findFirst({
        where: {
          id: { not: categoryId },
          name: { equals: nextName, mode: "insensitive" },
        },
      });
      if (conflict) {
        return apiError("CONFLICT", `Category "${conflict.name}" already exists`, 409);
      }
    }

    const shouldRenameContent =
      parsed.syncContentCategories !== false && nextName !== existing.name;

    const updated = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id: categoryId },
        data: {
          name: nextName,
          description:
            parsed.description !== undefined
              ? parsed.description?.trim() || null
              : existing.description,
          isActive:
            typeof parsed.isActive === "boolean" ? parsed.isActive : existing.isActive,
        },
      });

      if (shouldRenameContent) {
        await Promise.all([
          tx.idea.updateMany({
            where: { category: { equals: existing.name, mode: "insensitive" } },
            data: { category: nextName },
          }),
          tx.project.updateMany({
            where: { category: { equals: existing.name, mode: "insensitive" } },
            data: { category: nextName },
          }),
          tx.creatorService.updateMany({
            where: { category: { equals: existing.name, mode: "insensitive" } },
            data: { category: nextName },
          }),
        ]);
      }

      return cat;
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "CATEGORY_UPDATED",
      targetType: "Category",
      targetId: updated.id,
      summary:
        nextName !== existing.name
          ? `Renamed category "${existing.name}" to "${updated.name}"`
          : `Updated category "${updated.name}" (${updated.isActive ? "Active" : "Inactive"})`,
      metadata: {
        previousName: existing.name,
        nextName: updated.name,
        isActive: updated.isActive,
        syncedContent: shouldRenameContent,
      },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/admin/categories/[id] - Delete a category
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const categoryId = params.id;
    const existing = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!existing) {
      return apiError("NOT_FOUND", "Category not found", 404);
    }

    await prisma.category.delete({ where: { id: categoryId } });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "CATEGORY_DELETED",
      targetType: "Category",
      targetId: existing.id,
      summary: `Deleted category "${existing.name}"`,
      metadata: { categoryName: existing.name },
    });

    return apiSuccess({ deleted: true, id: existing.id });
  } catch (error) {
    return handleApiError(error);
  }
}
