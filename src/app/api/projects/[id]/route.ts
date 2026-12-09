import { NextRequest } from "next/server";
import { getCurrentUser, isAuthoritativeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { authorize } from "@/lib/rbac";
import { UpdateProjectSchema } from "@/lib/validations/project";
import { validateCategoryMetadata } from "@/lib/validations/category-metadata";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { recordCommunityActivity } from "@/lib/activity";
import { storageService } from "@/lib/storage";
import {
  cleanupUnreferencedUploadcareFiles,
  collectUploadcareUrlsFromValue,
} from "@/lib/uploadcare";
import {
  buildSanitizedProjectMetadata,
  hydrateProjectMediaForViewer,
  resolveProjectPublicationAndVisibility,
  syncProjectShowcaseAssets,
} from "@/lib/project-backend";
import { ActivityType, CollaboratorRole, Visibility } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

// GET /api/projects/[id] - Get project details with RBAC check & signed media hydration
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    const projectId = params.id;

    // Strict RBAC: ensures private projects don't leak
    const { role } = await authorize(user, projectId, "view_project");
    const isMember =
      role === "Owner" || role === "Collaborator" || role === "ClientReviewer";

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            disciplines: true,
          },
        },
        collaborators: {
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
          orderBy: { invitedAt: "asc" },
        },
        assets: {
          orderBy: { createdAt: "desc" },
          include: {
            version: {
              select: {
                id: true,
                versionNumber: true,
                status: true,
              },
            },
            uploader: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            createdBy: {
              select: {
                id: true,
                username: true,
                displayName: true,
              },
            },
            assets: true,
            comments: {
              include: {
                author: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                  },
                },
              },
              orderBy: { createdAt: "asc" },
            },
          },
        },
        comments: {
          where: { versionId: null }, // Project-level comments
          include: {
            author: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        projectTags: {
          include: { tag: true },
        },
        portfolioProjects: true,
        _count: {
          select: { likes: true, comments: true },
        },
      },
    });

    if (!project) {
      return apiError("NOT_FOUND", "Project not found", 404);
    }

    // Filter collaborators:
    // - Owner sees accepted collaborators + pending invitations (excluding closed Rejected/Cancelled rows)
    // - Non-owners ONLY see accepted members
    const visibleCollaborators = project.collaborators.filter((c: any) => {
      const effectiveStatus = c.status || (c.acceptedAt ? "Accepted" : "Pending");
      if (role === "Owner") {
        return effectiveStatus === "Accepted" || effectiveStatus === "Pending";
      }
      return effectiveStatus === "Accepted" && c.acceptedAt !== null;
    });

    // Hydrate authorized assets & strip storagePath strictly
    const hydrated = await hydrateProjectMediaForViewer(project, { isMember });

    // Internal project-level discussions (versionId === null) are strictly restricted to project members
    const visibleProjectComments = isMember ? project.comments : [];

    // Check if current user has liked this project
    let hasLiked = false;
    if (user && typeof (prisma.like as any)?.findUnique === "function") {
      const like = await prisma.like.findUnique({
        where: {
          userId_projectId: {
            userId: user.id,
            projectId,
          },
        },
      });
      hasLiked = !!like;
    }

    const response = apiSuccess({
      ...hydrated,
      collaborators: visibleCollaborators,
      comments: visibleProjectComments,
      userRole: role,
      canEdit: role === "Owner" || isAuthoritativeAdmin(user),
      hasLiked,
      isPortfolioFeatured: Array.isArray(project.portfolioProjects)
        ? project.portfolioProjects.length > 0
        : false,
      tags: Array.isArray(project.projectTags)
        ? project.projectTags.map((pt) => pt.tag.name)
        : [],
    });

    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/projects/[id] - Update project settings, showcase media, publication status, and progress
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    const projectId = params.id;

    // RBAC: Only Owner can manage project settings
    const { project: authorizedProject } = await authorize(
      user,
      projectId,
      "manage_settings"
    );

    const body = await req.json();
    const validatedData = UpdateProjectSchema.parse(body);

    const existingRecord =
      (await prisma.project.findUnique({
        where: { id: projectId },
        select: {
          id: true,
          creatorId: true,
          category: true,
          visibility: true,
          metadata: true,
        },
      })) || authorizedProject;

    const pubState = resolveProjectPublicationAndVisibility(
      validatedData,
      existingRecord as any
    );

    const hasMetadataOrMediaFields =
      validatedData.metadata !== undefined ||
      validatedData.fullDescription !== undefined ||
      validatedData.background !== undefined ||
      validatedData.objectives !== undefined ||
      validatedData.creativeApproach !== undefined ||
      validatedData.coverUrl !== undefined ||
      validatedData.coverAlt !== undefined ||
      validatedData.coverAssetId !== undefined ||
      validatedData.previewAssetId !== undefined ||
      validatedData.youtubeUrl !== undefined ||
      validatedData.soundCloudUrl !== undefined ||
      validatedData.deployedUrl !== undefined ||
      validatedData.externalUrl !== undefined ||
      validatedData.externalUrlLabel !== undefined ||
      validatedData.skills !== undefined ||
      validatedData.tools !== undefined ||
      validatedData.projectType !== undefined ||
      validatedData.style !== undefined ||
      validatedData.duration !== undefined ||
      validatedData.completionDate !== undefined ||
      validatedData.canvasDimensions !== undefined ||
      validatedData.colorProfile !== undefined ||
      validatedData.versionTag !== undefined ||
      validatedData.featured !== undefined ||
      validatedData.galleryAssets !== undefined ||
      validatedData.contributors !== undefined ||
      validatedData.isPublished !== undefined ||
      validatedData.publicationStatus !== undefined ||
      validatedData.visibility !== undefined;

    const targetCategory =
      validatedData.category?.trim() || (existingRecord as any)?.category;

    const nextMetadata = hasMetadataOrMediaFields
      ? buildSanitizedProjectMetadata(
          validatedData,
          (existingRecord as any)?.metadata,
          pubState
        )
      : undefined;

    // Validate category metadata if metadata was updated alongside category
    if (nextMetadata && targetCategory) {
      const metaResult = validateCategoryMetadata(targetCategory, nextMetadata);
      if (!metaResult.success) {
        return apiError(
          "VALIDATION_ERROR",
          `Invalid metadata: ${metaResult.error.issues[0]?.message}`,
          422,
          metaResult.error.issues
        );
      }
    }

    const oldUploadcareUrls = collectUploadcareUrlsFromValue((existingRecord as any)?.metadata);

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id: projectId },
        data: {
          title: validatedData.title?.trim(),
          description:
            validatedData.description !== undefined
              ? validatedData.description?.trim() || null
              : undefined,
          category: validatedData.category?.trim(),
          status: validatedData.status,
          visibility: pubState.visibility,
          metadata: nextMetadata !== undefined ? nextMetadata : undefined,
        },
      });

      await syncProjectShowcaseAssets(tx, {
        projectId,
        creatorId: p.creatorId,
        isPublished: pubState.isPublished,
        visibility: pubState.visibility,
        metadata: nextMetadata ?? ((p.metadata as Record<string, any>) || {}),
        showcaseAssetIds: validatedData.showcaseAssetIds,
      });

      // Update tags if provided
      if (validatedData.tags) {
        await tx.projectTag.deleteMany({ where: { projectId } });

        for (const rawTag of validatedData.tags) {
          const tagName = rawTag
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9-_]/g, "");
          if (!tagName) continue;

          const tag = await tx.tag.upsert({
            where: { name: tagName },
            create: { name: tagName },
            update: {},
          });

          await tx.projectTag.create({
            data: {
              projectId,
              tagId: tag.id,
            },
          });
        }
      }

      if (p.visibility === Visibility.Public) {
        await recordCommunityActivity(tx, {
          actorId: p.creatorId,
          type: ActivityType.ProjectPublished,
          projectId: p.id,
        });
      }

      return p;
    });

    const fullUpdated = await prisma.project.findUnique({
      where: { id: projectId },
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

    if (oldUploadcareUrls.size > 0) {
      await cleanupUnreferencedUploadcareFiles(oldUploadcareUrls);
    }

    const hydrated = await hydrateProjectMediaForViewer(fullUpdated || updated, {
      isMember: true,
    });

    return apiSuccess({
      ...hydrated,
      userRole: CollaboratorRole.Owner,
      tags: Array.isArray((fullUpdated as any)?.projectTags)
        ? (fullUpdated as any).projectTags.map((pt: any) => pt.tag.name)
        : undefined,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/projects/[id] - Delete project & clean up storage objects (Owner only)
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    const projectId = params.id;

    // RBAC: Only Owner can delete project
    await authorize(user, projectId, "delete_project");

    // BUS-R6: check if project is featured in portfolio
    const inPortfolio = await prisma.portfolioProject.findFirst({
      where: { projectId },
    });

    const forceDelete = req.nextUrl.searchParams.get("force") === "true";
    if (inPortfolio && !forceDelete) {
      return apiError(
        "CONFIRMATION_REQUIRED",
        "This project is currently showcased in your public portfolio. Deleting it will remove it from the showcase. Please confirm with ?force=true.",
        400
      );
    }

    // Collect Supabase Storage paths & Uploadcare URLs before cascading DB deletion
    let storagePaths: string[] = [];
    const uploadcareCandidates = new Set<string>();
    if (typeof (prisma.project as any)?.findUnique === "function") {
      try {
        const projRow = await prisma.project.findUnique({
          where: { id: projectId },
          select: { metadata: true },
        });
        collectUploadcareUrlsFromValue(projRow?.metadata, uploadcareCandidates);
      } catch {
        // Mock fallback
      }
    }
    if (typeof (prisma.asset as any)?.findMany === "function") {
      try {
        const assets = await prisma.asset.findMany({
          where: { projectId },
          select: { storagePath: true, thumbnailPath: true },
        });
        for (const a of assets) {
          if (a?.storagePath) uploadcareCandidates.add(a.storagePath);
          if (a?.thumbnailPath) uploadcareCandidates.add(a.thumbnailPath);
        }
        storagePaths = assets
          .map((a: any) => a?.storagePath)
          .filter((p: unknown): p is string => typeof p === "string" && p.length > 0);
      } catch {
        storagePaths = [];
      }
    }

    // Delete child reply comments first inside a transaction so Comment.parent (ON DELETE RESTRICT)
    // does not block legitimate Owner project deletion in PostgreSQL.
    await prisma.$transaction(async (tx) => {
      await tx.comment.deleteMany({
        where: {
          projectId,
          parentId: { not: null },
        },
      });

      await tx.project.delete({
        where: { id: projectId },
      });
    });

    // Best-effort cleanup of Supabase Storage objects after DB deletion succeeds
    if (storagePaths.length > 0) {
      await Promise.allSettled(
        storagePaths.map((storagePath) => storageService.deleteObject(storagePath))
      );
    }
    if (uploadcareCandidates.size > 0) {
      await cleanupUnreferencedUploadcareFiles(uploadcareCandidates);
    }

    return apiSuccess({ message: "Project deleted successfully" });
  } catch (error) {
    return handleApiError(error);
  }
}
