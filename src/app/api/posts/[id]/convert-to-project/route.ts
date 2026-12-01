import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { ConvertPostToProjectSchema } from "@/lib/validations/post";
import { canModifyPost } from "@/lib/post-auth";
import { CollaboratorRole, InvitationStatus, ProjectStatus, Visibility } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      include: {
        media: true,
        versions: {
          where: { isFinal: true },
          include: { media: true },
        },
      },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    if (!canModifyPost(user.id, post)) {
      return apiError("FORBIDDEN", "Only the author can convert this post to a showcase project", 403);
    }

    const body = await req.json();
    const validated = ConvertPostToProjectSchema.parse(body);

    if (validated.action === "link_existing") {
      if (!validated.existingProjectId) {
        return apiError("BAD_REQUEST", "existingProjectId is required to link an existing project", 400);
      }

      const existing = await prisma.project.findFirst({
        where: {
          id: validated.existingProjectId,
          OR: [
            { creatorId: user.id },
            {
              collaborators: {
                some: {
                  userId: user.id,
                  status: InvitationStatus.Accepted,
                },
              },
            },
          ],
        },
      });

      if (!existing) {
        return apiError("NOT_FOUND", "Existing project not found or not accessible", 404);
      }

      const updatedPost = await prisma.post.update({
        where: { id: params.id },
        data: { projectId: existing.id },
      });

      return apiSuccess({
        action: "linked",
        projectId: existing.id,
        project: existing,
        post: updatedPost,
      });
    }

    // action === "new_project"
    const projectTitle = validated.title || post.title;
    const projectCategory = validated.category || post.category || "Design & Art";

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Showcase Project
      const project = await tx.project.create({
        data: {
          creatorId: user.id,
          title: projectTitle,
          description: post.description,
          category: projectCategory,
          status: ProjectStatus.Completed,
          visibility: Visibility.Public,
          metadata: {
            convertedFromPostId: post.id,
            originalPostType: post.type,
          },
        },
      });

      // 2. Add owner collaborator record
      await tx.projectCollaborator.create({
        data: {
          projectId: project.id,
          userId: user.id,
          role: CollaboratorRole.Owner,
          status: InvitationStatus.Accepted,
          acceptedAt: new Date(),
        },
      });

      // 3. Create Version in Project
      const projectVersion = await tx.version.create({
        data: {
          projectId: project.id,
          versionNumber: 1,
          createdById: user.id,
          status: "Final",
        },
      });

      // 4. Attach media from post to project assets
      // Prioritize finalized version media if available, otherwise post media
      const mediaToCopy =
        post.versions.length > 0 && post.versions[0].media.length > 0
          ? post.versions[0].media
          : post.media;

      for (const m of mediaToCopy) {
        await tx.asset.create({
          data: {
            projectId: project.id,
            uploaderId: user.id,
            versionId: projectVersion.id,
            fileName: m.fileName,
            mimeType: m.mimeType,
            fileSize: m.fileSize,
            storagePath: m.storagePath,
            thumbnailPath: m.thumbnailUrl,
          },
        });
      }

      // 5. Link Post to the newly created Project
      const updatedPost = await tx.post.update({
        where: { id: post.id },
        data: { projectId: project.id },
      });

      return { project, post: updatedPost };
    });

    return apiSuccess({
      action: "created",
      projectId: result.project.id,
      project: result.project,
      post: result.post,
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
