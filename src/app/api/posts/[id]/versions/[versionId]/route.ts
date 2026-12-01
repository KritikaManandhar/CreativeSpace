import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { UpdatePostVersionSchema } from "@/lib/validations/post";
import { canModifyPost } from "@/lib/post-auth";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
    versionId: string;
  };
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const post = await prisma.post.findUnique({
      where: { id: params.id },
      select: { id: true, creatorId: true },
    });

    if (!post) {
      return apiError("NOT_FOUND", "Post not found", 404);
    }

    if (!canModifyPost(user.id, post)) {
      return apiError("FORBIDDEN", "Only the author can update version details", 403);
    }

    const version = await prisma.postVersion.findFirst({
      where: { id: params.versionId, postId: params.id },
    });

    if (!version) {
      return apiError("NOT_FOUND", "Version not found for this post", 404);
    }

    const body = await req.json();
    const validated = UpdatePostVersionSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      if (validated.isFinal === true) {
        // Unset isFinal on other versions
        await tx.postVersion.updateMany({
          where: { postId: params.id, id: { not: params.versionId } },
          data: { isFinal: false },
        });
      }

      return tx.postVersion.update({
        where: { id: params.versionId },
        data: {
          label: validated.label,
          changeNotes: validated.changeNotes,
          isFinal: validated.isFinal,
        },
        include: { media: true },
      });
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
