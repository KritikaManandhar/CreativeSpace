import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CreateProjectSchema } from "@/lib/validations/project";
import { validateCategoryMetadata } from "@/lib/validations/category-metadata";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { recordCommunityActivity } from "@/lib/activity";
import {
  buildSanitizedProjectMetadata,
  hydrateProjectMediaForViewer,
  resolveProjectPublicationAndVisibility,
  syncProjectShowcaseAssets,
} from "@/lib/project-backend";
import {
  ActivityType,
  CollaboratorRole,
  InvitationStatus,
  ProjectStatus,
  Visibility,
} from "@prisma/client";

// GET /api/projects - List user's projects across all roles
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as ProjectStatus | null;
    const categoryParam = searchParams.get("category");
    const roleParam = searchParams.get("role") as CollaboratorRole | null;
    const publicationParam = searchParams.get("publicationStatus");

    // Find all projects where user is owner or an accepted collaborator
    const projects = await prisma.project.findMany({
      where: {
        AND: [
          roleParam === "Owner"
            ? { creatorId: user.id }
            : roleParam
            ? {
                collaborators: {
                  some: {
                    userId: user.id,
                    role: roleParam,
                    acceptedAt: { not: null },
                  },
                },
              }
            : {
                OR: [
                  { creatorId: user.id },
                  {
                    collaborators: {
                      some: {
                        userId: user.id,
                        acceptedAt: { not: null },
                      },
                    },
                  },
                ],
              },
          statusParam ? { status: statusParam } : {},
          categoryParam ? { category: categoryParam } : {},
          publicationParam === "Draft"
            ? { visibility: Visibility.Private }
            : publicationParam === "Published"
            ? { visibility: { not: Visibility.Private } }
            : {},
        ],
      },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        collaborators: {
          where: { acceptedAt: { not: null } },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
        assets: {
          orderBy: { createdAt: "desc" },
        },
        projectTags: {
          include: {
            tag: true,
          },
        },
        _count: {
          select: {
            assets: true,
            versions: true,
            comments: true,
            likes: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    // Format output with the user's role on each project and signed media URLs
    const formatted = await Promise.all(
      projects.map(async (p) => {
        let role: CollaboratorRole = CollaboratorRole.Collaborator;
        if (p.creatorId === user.id) {
          role = CollaboratorRole.Owner;
        } else {
          const membership = p.collaborators.find(
            (c) => c.userId === user.id && c.acceptedAt !== null
          );
          if (membership) role = membership.role;
        }

        const hydrated = await hydrateProjectMediaForViewer(p, { isMember: true });
        return {
          ...hydrated,
          userRole: role,
          tags: Array.isArray(p.projectTags)
            ? p.projectTags.map((pt) => pt.tag.name)
            : [],
        };
      })
    );

    return apiSuccess(formatted);
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/projects - Create a new project with hybrid metadata & showcase assets
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = await req.json();
    const validatedData = CreateProjectSchema.parse(body);

    const pubState = resolveProjectPublicationAndVisibility(validatedData);
    const cleanMetadata = buildSanitizedProjectMetadata(validatedData, {}, pubState);

    // Validate category-specific metadata using appropriate schema
    if (Object.keys(cleanMetadata).length > 0) {
      const metaResult = validateCategoryMetadata(validatedData.category, cleanMetadata);
      if (!metaResult.success) {
        return apiError(
          "VALIDATION_ERROR",
          `Invalid metadata for category ${validatedData.category}: ${metaResult.error.issues[0]?.message}`,
          422,
          metaResult.error.issues
        );
      }
    }

    // Execute in transaction: create project, link showcase assets, assign tags, add creator as Owner
    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          creatorId: user.id,
          title: validatedData.title.trim(),
          description: validatedData.description?.trim() || null,
          category: validatedData.category.trim(),
          status: validatedData.status,
          visibility: pubState.visibility,
          metadata: cleanMetadata,
        },
      });

      // Add creator as Owner in ProjectCollaborator
      await tx.projectCollaborator.create({
        data: {
          projectId: newProject.id,
          userId: user.id,
          invitedById: user.id,
          role: CollaboratorRole.Owner,
          status: InvitationStatus.Accepted,
          acceptedAt: new Date(),
        },
      });

      await syncProjectShowcaseAssets(tx, {
        projectId: newProject.id,
        creatorId: user.id,
        isPublished: pubState.isPublished,
        visibility: pubState.visibility,
        metadata: cleanMetadata,
        showcaseAssetIds: validatedData.showcaseAssetIds,
      });

      // Record community activity ONLY if the project is created as Public
      if (newProject.visibility === Visibility.Public) {
        await recordCommunityActivity(tx, {
          actorId: user.id,
          type: ActivityType.ProjectPublished,
          projectId: newProject.id,
        });
      }

      // Handle tags if provided
      if (validatedData.tags && validatedData.tags.length > 0) {
        for (const rawTag of validatedData.tags) {
          const tagName = rawTag.toLowerCase().trim().replace(/[^a-z0-9-_]/g, "");
          if (!tagName) continue;

          const tag = await tx.tag.upsert({
            where: { name: tagName },
            create: { name: tagName },
            update: {},
          });

          await tx.projectTag.create({
            data: {
              projectId: newProject.id,
              tagId: tag.id,
            },
          });
        }
      }

      return newProject;
    });

    // Return the full created project with relations
    const fullProject = await prisma.project.findUnique({
      where: { id: project.id },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        collaborators: true,
        assets: {
          orderBy: { createdAt: "desc" },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: { assets: true },
        },
        projectTags: {
          include: { tag: true },
        },
        _count: {
          select: { assets: true, versions: true, comments: true, likes: true },
        },
      },
    });

    const hydrated = fullProject
      ? await hydrateProjectMediaForViewer(fullProject, { isMember: true })
      : project;

    return apiSuccess(
      {
        ...hydrated,
        userRole: CollaboratorRole.Owner,
        tags: fullProject?.projectTags?.map((pt) => pt.tag.name) || [],
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
