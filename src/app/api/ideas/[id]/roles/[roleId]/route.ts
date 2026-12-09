import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CreateIdeaRoleInputSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity, revalidateIdeaPaths } from "@/lib/ideas";
import { IdeaActivityAction, IdeaParticipantStatus, Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; roleId: string }>;
}

// PATCH /api/ideas/[id]/roles/[roleId] - Update role details (Owner only)
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, roleId } = await params;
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
      return apiError("FORBIDDEN", "Only the idea owner can modify roles", 403);
    }

    const existingRole = await prisma.ideaRole.findUnique({
      where: { id: roleId },
      select: { id: true, ideaId: true },
    });

    if (!existingRole || existingRole.ideaId !== id) {
      return apiError("NOT_FOUND", "Role not found on this idea", 404);
    }

    const body = await req.json();
    const validated = CreateIdeaRoleInputSchema.partial().parse(body);

    const updatedRole = await prisma.ideaRole.update({
      where: { id: roleId },
      data: {
        title: validated.title?.trim(),
        description: validated.description !== undefined ? validated.description : undefined,
        responsibilities: validated.responsibilities !== undefined ? validated.responsibilities : undefined,
        skills: validated.skills,
        quantityNeeded: validated.quantityNeeded,
        compensationType: validated.compensationType,
        compensationAmount:
          validated.compensationAmount === null
            ? null
            : validated.compensationAmount !== undefined
            ? new Prisma.Decimal(validated.compensationAmount)
            : undefined,
        compensationCurrency: validated.compensationCurrency,
        compensationRateType: validated.compensationRateType,
      },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.RoleUpdated, {
      roleId: updatedRole.id,
      title: updatedRole.title,
    });

    revalidateIdeaPaths(id, idea.owner?.username);

    return apiSuccess({
      ...updatedRole,
      compensationAmount: updatedRole.compensationAmount ? Number(updatedRole.compensationAmount) : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// DELETE /api/ideas/[id]/roles/[roleId] - Remove a role (Owner only)
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, roleId } = await params;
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
      return apiError("FORBIDDEN", "Only the idea owner can remove roles", 403);
    }

    const role = await prisma.ideaRole.findUnique({
      where: { id: roleId },
      select: { id: true, ideaId: true, title: true },
    });

    if (!role || role.ideaId !== id) {
      return apiError("NOT_FOUND", "Role not found on this idea", 404);
    }

    // Check if role has active participants
    const activeParticipants = await prisma.ideaParticipant.count({
      where: { roleId, status: IdeaParticipantStatus.Active },
    });

    if (activeParticipants > 0) {
      return apiError(
        "INVALID_OPERATION",
        "Cannot remove a role that has active accepted participants. Please manage participants first.",
        400
      );
    }

    await prisma.ideaRole.delete({
      where: { id: roleId },
    });

    await logIdeaActivity(id, user.id, IdeaActivityAction.RoleRemoved, {
      roleId,
      title: role.title,
    });

    revalidateIdeaPaths(id, idea.owner?.username);

    return apiSuccess({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
