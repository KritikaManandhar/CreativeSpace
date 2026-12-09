import { NextRequest } from "next/server";
import { ReportTargetType, UserRole, Visibility } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAdminActivity, requireAdminApi } from "@/lib/admin-server";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { id: string };
}

// Strict schema ensures admin cannot submit password, impersonation, or arbitrary profile edits.
const UpdateAdminUserSchema = z
  .object({
    action: z.enum(["suspend", "unsuspend", "set_role"]),
    reason: z.string().max(500).optional(),
    role: z.enum(["USER", "ADMIN"]).optional(),
  })
  .strict();

const DeleteAdminUserSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "A policy justification (at least 5 characters) is required for permanent deletion")
      .max(500),
  })
  .strict();

export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const targetId = params.id;

    const user = await prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        bio: true,
        avatarUrl: true,
        disciplines: true,
        socialLinks: true,
        socialPrivacy: true,
        role: true,
        timezone: true,
        isAdmin: true,
        isSuspended: true,
        suspendedAt: true,
        suspendedReason: true,
        lastActiveAt: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            createdProjects: true,
            createdIdeas: true,
            createdPosts: true,
            creatorServices: true,
            bookingsAsClient: true,
            bookingsAsCreator: true,
            followers: true,
            following: true,
            reports: true,
          },
        },
        portfolio: {
          select: {
            id: true,
            customSlug: true,
            createdAt: true,
            portfolioProjects: {
              orderBy: [{ featured: "desc" }, { displayOrder: "asc" }],
              take: 12,
              select: {
                id: true,
                featured: true,
                displayOrder: true,
                project: {
                  select: {
                    id: true,
                    title: true,
                    description: true,
                    category: true,
                    status: true,
                    visibility: true,
                    createdAt: true,
                    _count: {
                      select: {
                        likes: true,
                        comments: true,
                        versions: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        createdProjects: {
          where: { visibility: Visibility.Public },
          orderBy: { createdAt: "desc" },
          take: 12,
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            status: true,
            visibility: true,
            createdAt: true,
            _count: {
              select: {
                likes: true,
                comments: true,
                versions: true,
              },
            },
          },
        },
        creatorServices: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            title: true,
            category: true,
            shortDescription: true,
            pricingModel: true,
            durationMinutes: true,
            priceInMinorUnits: true,
            currency: true,
            availabilityStatus: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return apiError("NOT_FOUND", "User not found", 404);
    }

    const [reportsAgainst, reportsSubmitted, moderationHistory] = await Promise.all([
      prisma.report.findMany({
        where: {
          targetType: ReportTargetType.User,
          targetId,
        },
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
      prisma.report.findMany({
        where: { reporterId: targetId },
        select: {
          id: true,
          targetType: true,
          targetId: true,
          reason: true,
          status: true,
          resolutionNote: true,
          resolvedAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.adminActivity.findMany({
        where: {
          targetId,
        },
        include: {
          admin: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    return apiSuccess({
      user: {
        ...user,
        role: user.role === UserRole.ADMIN ? "ADMIN" : "USER",
        creatorServices: user.creatorServices.map((service) => ({
          ...service,
          priceInMinorUnits: Number(service.priceInMinorUnits),
        })),
      },
      reportsAgainst,
      reportsSubmitted,
      moderationHistory,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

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
        isAdmin: true,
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

    if (
      (target.role === UserRole.ADMIN || target.isAdmin) &&
      parsed.action === "suspend"
    ) {
      return apiError(
        "BAD_REQUEST",
        "Demote the administrator account to USER before suspending it",
        400
      );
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
          lastActiveAt: true,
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

      return apiSuccess({
        ...updated,
        role: updated.role === UserRole.ADMIN ? "ADMIN" : "USER",
      });
    }

    if (parsed.action === "unsuspend") {
      const reason = parsed.reason?.trim() || null;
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
          lastActiveAt: true,
          createdAt: true,
        },
      });

      await logAdminActivity({
        adminId: guard.user.id,
        action: "USER_REACTIVATED",
        targetType: "User",
        targetId,
        summary: `Reactivated @${target.username} (${target.email})`,
        metadata: reason ? { reason } : {},
      });

      return apiSuccess({
        ...updated,
        role: updated.role === UserRole.ADMIN ? "ADMIN" : "USER",
      });
    }

    if (!parsed.role) {
      return apiError("BAD_REQUEST", "Role must be USER or ADMIN", 400);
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
        lastActiveAt: true,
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

    return apiSuccess({
      ...updated,
      role: updated.role === UserRole.ADMIN ? "ADMIN" : "USER",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const guard = await requireAdminApi();
    if (!guard.authorized) return guard.response;

    const targetId = params.id;
    const body = await req.json().catch(() => null);
    const parsed = DeleteAdminUserSchema.parse(body);

    const target = await prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        isAdmin: true,
        _count: {
          select: {
            createdProjects: true,
            createdIdeas: true,
            createdPosts: true,
            creatorServices: true,
            bookingsAsCreator: true,
            bookingsAsClient: true,
          },
        },
      },
    });

    if (!target) {
      return apiError("NOT_FOUND", "User not found", 404);
    }

    if (target.id === guard.user.id) {
      return apiError("BAD_REQUEST", "You cannot permanently delete your own administrator account", 400);
    }

    if (target.role === UserRole.ADMIN || target.isAdmin) {
      return apiError(
        "BAD_REQUEST",
        "Administrator accounts cannot be permanently deleted. Demote to USER first if justified.",
        400
      );
    }

    await prisma.$transaction(async (tx) => {
      const ownedProjects = await tx.project.findMany({
        where: { creatorId: targetId },
        select: { id: true },
      });
      const ownedProjectIds = ownedProjects.map((project) => project.id);

      const relatedBookings = await tx.booking.findMany({
        where: {
          OR: [{ creatorId: targetId }, { clientId: targetId }],
        },
        select: { id: true },
      });
      const bookingIds = relatedBookings.map((booking) => booking.id);

      // Clear Restrict self-references on Comment replies before removing comments/projects.
      await tx.comment.updateMany({
        where: {
          parent: {
            OR: [
              { authorId: targetId },
              ...(ownedProjectIds.length > 0
                ? [{ projectId: { in: ownedProjectIds } }]
                : []),
            ],
          },
        },
        data: { parentId: null },
      });

      if (bookingIds.length > 0) {
        await tx.bookingOutbox.deleteMany({ where: { bookingId: { in: bookingIds } } });
        await tx.bookingSlotReservation.deleteMany({
          where: { OR: [{ bookingId: { in: bookingIds } }, { creatorId: targetId }] },
        });
        await tx.bookingHistory.deleteMany({ where: { bookingId: { in: bookingIds } } });
        await tx.bookingMessage.deleteMany({
          where: { OR: [{ bookingId: { in: bookingIds } }, { senderId: targetId }] },
        });
        await tx.bookingNegotiationEntry.deleteMany({
          where: { bookingId: { in: bookingIds } },
        });
        await tx.booking.deleteMany({ where: { id: { in: bookingIds } } });
      } else {
        await tx.bookingSlotReservation.deleteMany({ where: { creatorId: targetId } });
        await tx.bookingMessage.deleteMany({ where: { senderId: targetId } });
      }

      if (ownedProjectIds.length > 0) {
        await tx.project.deleteMany({ where: { id: { in: ownedProjectIds } } });
      }

      await tx.user.delete({ where: { id: targetId } });
    });

    // Best-effort cleanup of Supabase Auth user if service credentials are configured.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && !/placeholder\.supabase\.co/i.test(supabaseUrl) && serviceKey) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(targetId);
      } catch (authError) {
        console.warn("Supabase auth user cleanup skipped:", authError);
      }
    }

    await logAdminActivity({
      adminId: guard.user.id,
      action: "USER_PERMANENTLY_DELETED",
      targetType: "User",
      targetId: target.id,
      summary: `Permanently deleted @${target.username} (${target.email})`,
      metadata: {
        deletedUserId: target.id,
        deletedEmail: target.email,
        deletedUsername: target.username,
        deletedDisplayName: target.displayName,
        deletedRole: target.role,
        reason: parsed.reason,
        deletedCounts: target._count,
      },
    });

    return apiSuccess({
      deleted: true,
      id: target.id,
      username: target.username,
      email: target.email,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
