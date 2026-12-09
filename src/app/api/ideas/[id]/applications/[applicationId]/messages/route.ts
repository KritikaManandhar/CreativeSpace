import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SendApplicationMessageSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { notifyIdeaUser } from "@/lib/ideas";
import { decodeIdeaMessage } from "@/lib/ideaMessageCodec";
import { NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; applicationId: string }>;
}

// GET /api/ideas/[id]/applications/[applicationId]/messages - Private 1-on-1 channel
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, applicationId } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const application = await prisma.ideaApplication.findUnique({
      where: { id: applicationId },
      include: {
        idea: { select: { id: true, ownerId: true } },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    const isOwner = application.idea.ownerId === user.id;
    const isApplicant = application.applicantId === user.id;

    if (!isOwner && !isApplicant) {
      return apiError(
        "FORBIDDEN",
        "Application messages are strictly private between the applicant and owner",
        403
      );
    }

    const messages = await prisma.ideaApplicationMessage.findMany({
      where: { applicationId },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return apiSuccess({
      applicationId,
      messages: messages.map((m) => {
        const decoded = decodeIdeaMessage(m.content);
        return {
          id: m.id,
          content: decoded.content,
          createdAt: m.createdAt,
          sender: m.sender,
          ...(decoded.attachmentUrl
            ? {
                attachmentUrl: decoded.attachmentUrl,
                attachmentType: decoded.attachmentType,
                attachmentCaption: decoded.attachmentCaption,
              }
            : {}),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas/[id]/applications/[applicationId]/messages - Send 1-on-1 message
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id, applicationId } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const application = await prisma.ideaApplication.findUnique({
      where: { id: applicationId },
      include: {
        idea: { select: { id: true, ownerId: true } },
      },
    });

    if (!application || application.ideaId !== id) {
      return apiError("NOT_FOUND", "Application not found", 404);
    }

    const isOwner = application.idea.ownerId === user.id;
    const isApplicant = application.applicantId === user.id;

    if (!isOwner && !isApplicant) {
      return apiError(
        "FORBIDDEN",
        "Application messages are strictly private between the applicant and owner",
        403
      );
    }

    const body = await req.json();
    const validated = SendApplicationMessageSchema.parse(body);

    const message = await prisma.ideaApplicationMessage.create({
      data: {
        applicationId,
        senderId: user.id,
        content: validated.content.trim(),
      },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    const recipientId = isOwner ? application.applicantId : application.idea.ownerId;
    await notifyIdeaUser({
      recipientId,
      actorId: user.id,
      ideaId: id,
      type: NotificationType.IdeaNewMessage,
    });

    return apiSuccess(message, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
