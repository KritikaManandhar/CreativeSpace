import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SendIdeaMessageSchema } from "@/lib/validations/idea";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import {
  canUserAccessIdeaMessaging,
  isMessagingReadOnly,
  notifyIdeaUser,
} from "@/lib/ideas";
import { decodeIdeaMessage } from "@/lib/ideaMessageCodec";
import { IdeaParticipantStatus, IdeaStatus, NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/ideas/[id]/messages - Get conversation messages (Strictly Owner + Accepted Participants)
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    // Gated exclusively to Idea owner and active accepted participants (IDEA-004)
    const { canAccess, isOwner, isParticipant, ideaStatus } =
      await canUserAccessIdeaMessaging(id, user.id);

    if (!canAccess) {
      return apiError(
        "FORBIDDEN",
        "Idea messaging is accessible only to the Idea owner and accepted collaborators",
        403
      );
    }

    // Ensure conversation exists
    let conversation = await prisma.ideaConversation.findUnique({
      where: { ideaId: id },
      include: {
        messages: {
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
        },
      },
    });

    if (!conversation) {
      conversation = await prisma.ideaConversation.create({
        data: { ideaId: id },
        include: {
          messages: {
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
          },
        },
      });
    }

    const groupMessages = conversation.messages.flatMap((m) => {
      const decoded = decodeIdeaMessage(m.content);
      if (decoded.scope.kind !== "group") return [];
      return [
        {
          ...m,
          content: decoded.content,
          ...(decoded.attachmentUrl
            ? {
                attachmentUrl: decoded.attachmentUrl,
                attachmentType: decoded.attachmentType,
                attachmentCaption: decoded.attachmentCaption,
              }
            : {}),
        },
      ];
    });

    return apiSuccess({
      conversationId: conversation.id,
      ideaId: id,
      isReadOnly: ideaStatus ? isMessagingReadOnly(ideaStatus) : false,
      messages: groupMessages,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// POST /api/ideas/[id]/messages - Send a message (Strictly Owner + Accepted Participants)
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    // Gated exclusively to Idea owner and active accepted participants (IDEA-004)
    const { canAccess, ideaStatus } = await canUserAccessIdeaMessaging(id, user.id);

    if (!canAccess) {
      return apiError(
        "FORBIDDEN",
        "Idea messaging is accessible only to the Idea owner and accepted collaborators",
        403
      );
    }

    // Check read-only state for Completed or Archived ideas
    if (ideaStatus && isMessagingReadOnly(ideaStatus)) {
      return apiError(
        "READ_ONLY",
        `Collaboration messaging is read-only because the idea is ${ideaStatus}. An owner can reopen it to resume discussion.`,
        403
      );
    }

    const body = await req.json();
    const validated = SendIdeaMessageSchema.parse(body);

    let conversation = await prisma.ideaConversation.findUnique({
      where: { ideaId: id },
    });

    if (!conversation) {
      conversation = await prisma.ideaConversation.create({
        data: { ideaId: id },
      });
    }

    const message = await prisma.ideaMessage.create({
      data: {
        conversationId: conversation.id,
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

    // Notify other active participants and owner
    const idea = await prisma.idea.findUnique({
      where: { id },
      select: {
        ownerId: true,
        participants: {
          where: { status: IdeaParticipantStatus.Active },
          select: { userId: true },
        },
      },
    });

    if (idea) {
      const recipientIds = new Set<string>();
      if (idea.ownerId !== user.id) {
        recipientIds.add(idea.ownerId);
      }
      for (const p of idea.participants) {
        if (p.userId !== user.id) {
          recipientIds.add(p.userId);
        }
      }

      for (const recipientId of Array.from(recipientIds)) {
        await notifyIdeaUser({
          recipientId,
          actorId: user.id,
          ideaId: id,
          type: NotificationType.IdeaNewMessage,
        });
      }
    }

    return apiSuccess(message, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
