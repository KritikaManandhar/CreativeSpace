import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { isMessagingReadOnly } from "@/lib/ideas";
import { decodeIdeaMessage } from "@/lib/ideaMessageCodec";
import { IdeaParticipantStatus, IdeaStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/ideas/conversations
 * Strictly authenticated: returns idea conversations for ideas where the user is
 * either the Idea Owner or an accepted Active collaborator (IDEA-004).
 * Pending applicants and pending invitees are strictly excluded.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    // Find all ideas where user is Owner OR active accepted participant
    const ideas = await prisma.idea.findMany({
      where: {
        OR: [
          { ownerId: user.id },
          {
            participants: {
              some: {
                userId: user.id,
                status: IdeaParticipantStatus.Active,
              },
            },
          },
        ],
      },
      include: {
        owner: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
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
          },
        },
        conversation: {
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
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const conversations = ideas.map((idea) => {
      const isOwner = idea.ownerId === user.id;
      const isReadOnly = isMessagingReadOnly(idea.status);
      const messages = (idea.conversation?.messages || []).flatMap((m) => {
        const decoded = decodeIdeaMessage(m.content);
        if (decoded.scope.kind !== "group") return [];
        return [{ raw: m, decoded }];
      });
      const latestMessage = messages.length > 0 ? messages[messages.length - 1].raw : null;

      // Active collaborators excluding the current user if possible
      const otherParticipants = isOwner
        ? idea.participants.map((p) => ({
            id: p.user.id,
            name: p.user.displayName,
            handle: p.user.username,
            avatarUrl: p.user.avatarUrl,
            role: "Accepted Collaborator",
          }))
        : [
            {
              id: idea.owner.id,
              name: idea.owner.displayName,
              handle: idea.owner.username,
              avatarUrl: idea.owner.avatarUrl,
              role: "Idea Owner",
            },
            ...idea.participants
              .filter((p) => p.user.id !== user.id)
              .map((p) => ({
                id: p.user.id,
                name: p.user.displayName,
                handle: p.user.username,
                avatarUrl: p.user.avatarUrl,
                role: "Accepted Collaborator",
              })),
          ];

      return {
        id: idea.conversation?.id || `conv-idea-${idea.id}`,
        ideaId: idea.id,
        title: idea.title,
        discipline: idea.category,
        category: idea.category,
        stage: idea.status === IdeaStatus.InProgress ? "Active Production" : idea.status,
        status: idea.status,
        role: isOwner ? "Owner" : "Collaborator",
        ownerHandle: idea.owner.username,
        ownerName: idea.owner.displayName,
        isReadOnly,
        readOnlyReason: isReadOnly
          ? `This creative collaboration is ${idea.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
          : undefined,
        detailUrl: `/ideas/${idea.id}`,
        updatedAtMs: latestMessage
          ? new Date(latestMessage.createdAt).getTime()
          : new Date(idea.updatedAt).getTime(),
        participants: otherParticipants,
        messages: messages.map(({ raw: m, decoded }) => ({
          id: m.id,
          senderId: m.sender.id,
          senderName: m.sender.displayName,
          senderHandle: m.sender.username,
          senderAvatarUrl: m.sender.avatarUrl,
          content: decoded.content,
          timestamp: new Date(m.createdAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }),
          createdAtMs: new Date(m.createdAt).getTime(),
          ...(decoded.attachmentUrl
            ? {
                attachmentUrl: decoded.attachmentUrl,
                attachmentType: decoded.attachmentType,
                attachmentCaption: decoded.attachmentCaption,
              }
            : {}),
        })),
      };
    });

    return apiSuccess({ conversations });
  } catch (err) {
    return handleApiError(err);
  }
}
