import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CreateIdeaRoleInputSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, revalidateIdeaPaths } from "@/lib/ideas";
import { IdeaActivityAction, Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// POST /api/ideas/[id]/roles - Add a role to an idea (Owner only)
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const idea = await prisma.idea.findUnique({
      where: { id },
      select: { ownerId: true, owner: { select: { username: true } } },
    });

    if (!idea) {
      return apiError("NOT_FOUND", "Idea not found", 404);
    }

    if (idea.ownerId !== user.id) {
      return apiError("FORBIDDEN", "Only the idea owner can add roles", 403);
    }

    const body = await req.json();
    const validated = CreateIdeaRoleInputSchema.parse(body);
    const trimmedTitle = validated.title.trim();

    const existingDuplicate = await prisma.ideaRole.findFirst({
      where: {
        ideaId: id,
        title: {
          equals: trimmedTitle,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });

    if (existingDuplicate) {
      return apiError(
        "DUPLICATE_ROLE",
        "A role with this title already exists on this Idea.",
        409
      );
    }

    const newRole = await prisma.ideaRole.create({
      data: {
        ideaId: id,
        title: trimmedTitle,
        description: validated.description ?? null,
        responsibilities: validated.responsibilities ?? null,
        skills: validated.skills,
        quantityNeeded: validated.quantityNeeded,
        compensationType: validated.compensationType,
        compensationAmount: validated.compensationAmount != null ? new Prisma.Decimal(validated.compensationAmount) : null,
        compensationCurrency: validated.compensationCurrency,
        compensationRateType: validated.compensationRateType,
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.RoleAdded, {
      roleId: newRole.id,
      title: newRole.title,
    });

    revalidateIdeaPaths(id, idea.owner?.username);

    return apiSuccess(
      {
        ...newRole,
        compensationAmount: newRole.compensationAmount ? Number(newRole.compensationAmount) : null,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
