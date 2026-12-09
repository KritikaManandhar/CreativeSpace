import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: { id: string };
}

const UpdateAdminUserSchema = z.object({
  action: z.enum(["suspend", "unsuspend", "set_role"]),
  reason: z.string().max(500).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
});

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const targetId = params.id;
    const body = await req.json();
    const parsed = UpdateAdminUserSchema.parse(body);

    const target = await prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        isSuspended: true,
        suspendedAt: true,
      },
    });

    if (!target) {
      return apiError("NOT_FOUND", "User not found", 404);
    }

    if (target.id === guard.user.id && parsed.action === "suspend") {
      return apiError("BAD_REQUEST", "You cannot suspend your own administrator account", 400);
    }

    if (target.id === guard.user.id && parsed.action === "set_role" && parsed.role !== "ADMIN") {
      return apiError("BAD_REQUEST", "You cannot remove your own administrative privileges", 400);
    }

    if (parsed.action === "suspend") {
      const reason = parsed.reason?.trim() || "Suspended by platform administrator";
      const updated = await prisma.user.update({
        where: { id: targetId },
        data: {
          isSuspended: true,
          suspendedAt: new Date(),
          suspendedReason: reason,
        },
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          role: true,
          isSuspended: true,
          suspendedAt: true,
          suspendedReason: true,
          createdAt: true,
        },
      });

      await logAdminActivity({
        adminId: guard.user.id,
        action: "USER_SUSPENDED",
        targetType: "User",
        targetId,
        summary: `Suspended @${target.username} (${target.email})`,
        metadata: { reason },
      });

      return apiSuccess(updated);
    }

    if (parsed.action === "unsuspend") {
      const updated = await prisma.user.update({
        where: { id: targetId },
        data: {
          isSuspended: false,
          suspendedAt: null,
          suspendedReason: null,
        },
        select: {
          id: true,
          email: true,
          username: true,
          displayName: true,
          role: true,
          isSuspended: true,
          suspendedAt: true,
          suspendedReason: true,
          createdAt: true,
        },
      });

      await logAdminActivity({
        adminId: guard.user.id,
        action: "USER_REACTIVATED",
        targetType: "User",
        targetId,
        summary: `Reinstated @${target.username} (${target.email})`,
      });

      return apiSuccess(updated);
    }

    const nextRole = parsed.role === "ADMIN" ? UserRole.ADMIN : UserRole.USER;
    const updated = await prisma.user.update({
      where: { id: targetId },
      data: {
        role: nextRole,
        isAdmin: nextRole === UserRole.ADMIN,
      },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        isSuspended: true,
        suspendedAt: true,
        suspendedReason: true,
        createdAt: true,
      },
    });

    await logAdminActivity({
      adminId: guard.user.id,
      action: "USER_ROLE_UPDATED",
      targetType: "User",
      targetId,
      summary: `Updated role for @${target.username} to ${nextRole}`,
      metadata: { previousRole: target.role, nextRole },
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
