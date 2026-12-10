import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CreateIdeaSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { logIdeaActivity } from "@/lib/ideas";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import {
  IdeaActivityAction,
  IdeaApplicationStatus,
  IdeaParticipantStatus,
  IdeaStatus,
  Prisma,
} from "@prisma/client";

export const dynamic = "force-dynamic";

// GET /api/ideas - Discovery and browsing
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);

    const query = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("category");
    const roleTitle = searchParams.get("role")?.trim() || "";
    const skill = searchParams.get("skill")?.trim() || "";
    const statusParam = searchParams.get("status") as IdeaStatus | null;
    const filterMine = searchParams.get("mine") === "true";
    const filterParticipating = searchParams.get("participating") === "true";

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "12", 10)));
    const skip = (page - 1) * limit;

    const where: Prisma.IdeaWhereInput = {};

    if (filterMine) {
      if (!user) {
        return apiError("UNAUTHORIZED", "Authentication required to view your ideas", 401);
      }
      where.ownerId = user.id;
      if (statusParam) {
        where.status = statusParam;
      }
    } else if (filterParticipating) {
      if (!user) {
        return apiError("UNAUTHORIZED", "Authentication required to view your collaborations", 401);
      }
      where.participants = {
        some: {
          userId: user.id,
          status: IdeaParticipantStatus.Active,
        },
      };
      if (statusParam) {
        where.status = statusParam;
      }
    } else {
      where.isRemoved = false;
      // General discovery:
      // Draft Ideas must NEVER appear in public discovery.
      // If status filter is passed, make sure it is not Draft (unless user owns it, but this is public discovery).
      if (statusParam && statusParam !== IdeaStatus.Draft) {
        where.status = statusParam;
      } else {
        // Default discovery strictly presents Recruiting Ideas as open public opportunities.
        where.status = IdeaStatus.Recruiting;
      }
    }

    if (category && category !== "All") {
      where.category = category;
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: "insensitive" } },
        { description: { contains: query, mode: "insensitive" } },
        { objectives: { contains: query, mode: "insensitive" } },
        {
          roles: {
            some: {
              OR: [
                { title: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
              ],
            },
          },
        },
      ];
    }

    if (roleTitle) {
      where.roles = {
        some: {
          title: { contains: roleTitle, mode: "insensitive" },
        },
      };
    }

    const includeParticipants = filterMine || filterParticipating;

    const [total, ideas] = await Promise.all([
      prisma.idea.count({ where }),
      prisma.idea.findMany({
        where,
        include: {
          owner: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          roles: {
            include: {
              _count: {
                select: {
                  participants: {
                    where: { status: IdeaParticipantStatus.Active },
                  },
                },
              },
            },
          },
          ...(includeParticipants
            ? {
                participants: {
                  where: { status: IdeaParticipantStatus.Active },
                  include: {
                    user: {
                      select: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                      },
                    },
                    role: {
                      select: {
                        id: true,
                        title: true,
                        responsibilities: true,
                        compensationType: true,
                        compensationAmount: true,
                        compensationCurrency: true,
                      },
                    },
                  },
                  orderBy: { joinedAt: "asc" as const },
                },
              }
            : {}),
          _count: {
            select: {
              participants: {
                where: { status: IdeaParticipantStatus.Active },
              },
              applications: {
                where: { status: IdeaApplicationStatus.Pending },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    // Format output and consolidate any duplicate role entries sharing a title
    const items = ideas.map((idea) => {
      const consolidatedRoles = consolidateIdeaRoles(
        idea.roles.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          responsibilities: r.responsibilities,
          skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
          quantityNeeded: r.quantityNeeded,
          compensationType: r.compensationType,
          compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
          compensationCurrency: r.compensationCurrency,
          compensationRateType: r.compensationRateType,
          acceptedCount: r._count.participants,
        }))
      );

      const rawParticipants = Array.isArray((idea as any).participants)
        ? (idea as any).participants
        : undefined;

      const participants = rawParticipants
        ? rawParticipants.map((p: any) => ({
            id: p.id,
            userId: p.userId,
            roleId: p.roleId,
            roleTitle: p.role?.title || "Collaborator",
            joinedAt: p.joinedAt,
            user: p.user,
          }))
        : undefined;

      const myParticipantRecord =
        filterParticipating && user && rawParticipants
          ? rawParticipants.find((p: any) => p.userId === user.id)
          : undefined;

      return {
        id: idea.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        objectives: idea.objectives,
        coverImage: idea.coverImage,
        guidelines: idea.guidelines,
        status: idea.status,
        createdAt: idea.createdAt,
        updatedAt: idea.updatedAt,
        owner: idea.owner,
        roles: consolidatedRoles,
        ...(participants !== undefined ? { participants } : {}),
        ...(myParticipantRecord
          ? {
              myParticipation: {
                roleId: myParticipantRecord.roleId,
                roleTitle: myParticipantRecord.role?.title || "Accepted Collaborator",
                responsibilities: myParticipantRecord.role?.responsibilities ?? null,
                compensationType: myParticipantRecord.role?.compensationType,
                compensationAmount: myParticipantRecord.role?.compensationAmount
                  ? Number(myParticipantRecord.role.compensationAmount)
                  : null,
                compensationCurrency: myParticipantRecord.role?.compensationCurrency,
                joinedAt: myParticipantRecord.joinedAt,
              },
            }
          : {}),
        totalRolesNeeded: consolidatedRoles.reduce((acc, r) => acc + r.quantityNeeded, 0),
        totalParticipantsCount: idea._count.participants,
        pendingApplicationsCount: idea._count.applications,
      };
    });

    // Client-side skill filter if requested (skills are stored as JSON array)
    const filteredItems = skill
      ? items.filter((idea) =>
          idea.roles.some((r) =>
            Array.isArray(r.skills) &&
            r.skills.some(
              (s: unknown) =>
                typeof s === "string" && s.toLowerCase().includes(skill.toLowerCase())
            )
          )
        )
      : items;

    return apiSuccess({
      ideas: filteredItems,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas - Create new Idea
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = await req.json();
    const validated = CreateIdeaSchema.parse(body);

    const uniqueRoles = consolidateIdeaRoles(
      validated.roles.map((r, idx) => ({
        id: `pending-${idx}`,
        title: r.title.trim(),
        description: r.description ?? null,
        responsibilities: r.responsibilities ?? null,
        skills: r.skills,
        quantityNeeded: r.quantityNeeded,
        compensationType: r.compensationType,
        compensationAmount: r.compensationAmount ?? null,
        compensationCurrency: r.compensationCurrency,
        compensationRateType: r.compensationRateType,
        acceptedCount: 0,
      }))
    );

    const idea = await prisma.$transaction(async (tx) => {
      const newIdea = await tx.idea.create({
        data: {
          ownerId: user.id,
          title: validated.title,
          description: validated.description,
          category: validated.category,
          objectives: validated.objectives ?? null,
          coverImage: validated.coverImage || null,
          supportingMedia: validated.supportingMedia ?? [],
          guidelines: validated.guidelines ?? null,
          status: validated.status,
          publishedAt: validated.status !== IdeaStatus.Draft ? new Date() : null,
          roles: {
            create: uniqueRoles.map((r) => ({
              title: r.title,
              description: r.description ?? null,
              responsibilities: r.responsibilities ?? null,
              skills: r.skills,
              quantityNeeded: r.quantityNeeded,
              compensationType: r.compensationType,
              compensationAmount: r.compensationAmount != null ? new Prisma.Decimal(r.compensationAmount) : null,
              compensationCurrency: r.compensationCurrency,
              compensationRateType: r.compensationRateType,
            })),
          },
          conversation: {
            create: {},
          },
        },
        include: {
          roles: true,
          owner: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      return newIdea;
    });

    await logIdeaActivity(
      idea.id,
      user.id,
      idea.status === IdeaStatus.Recruiting
        ? IdeaActivityAction.IdeaPublished
        : IdeaActivityAction.IdeaCreated,
      {
        title: idea.title,
        status: idea.status,
        rolesCount: idea.roles.length,
      }
    );

    return apiSuccess(idea, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
