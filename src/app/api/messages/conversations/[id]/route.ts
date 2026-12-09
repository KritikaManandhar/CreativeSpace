import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canUserAccessIdeaMessaging, isMessagingReadOnly } from "@/lib/ideas";
import { canAccessMessaging } from "@/lib/booking-backend";
import {
  decodeIdeaMessage,
  encodeIdeaMessage,
  MessageAttachmentPayload,
  parseCollabDirectId,
} from "@/lib/ideaMessageCodec";
import { BookingActor, IdeaParticipantStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

function extractAttachment(body: Record<string, unknown>): MessageAttachmentPayload | null {
  const att = (body.attachment && typeof body.attachment === "object"
    ? body.attachment
    : {}) as Record<string, unknown>;
  const url =
    (typeof att.url === "string" && att.url) ||
    (typeof body.attachmentUrl === "string" && body.attachmentUrl) ||
    "";
  if (!url) return null;

  const rawType = att.type ?? body.attachmentType;
  const type =
    rawType === "image" || rawType === "qr_code" || rawType === "file"
      ? rawType
      : "file";
  const rawCaption = att.caption ?? body.attachmentCaption;
  const caption =
    typeof rawCaption === "string" && rawCaption.trim() ? rawCaption.trim() : undefined;

  return { url, type, caption };
}

function toNormalizedIdeaMsg(
  m: {
    id: string;
    senderId: string;
    content: string;
    createdAt: Date;
    sender: {
      id: string;
      username: string;
      displayName: string;
      avatarUrl: string | null;
    };
  },
  conversationId?: string
) {
  const decoded = decodeIdeaMessage(m.content);
  return {
    id: m.id,
    ...(conversationId ? { conversationId } : {}),
    senderId: m.senderId,
    senderName: m.sender.displayName,
    senderHandle: m.sender.username,
    senderAvatar: m.sender.avatarUrl ?? undefined,
    content: decoded.content,
    timestamp: m.createdAt.toISOString(),
    timestampMs: m.createdAt.getTime(),
    ...(decoded.attachmentUrl
      ? {
          attachmentUrl: decoded.attachmentUrl,
          attachmentType: decoded.attachmentType,
          attachmentCaption: decoded.attachmentCaption,
        }
      : {}),
  };
}

/**
 * GET /api/messages/conversations/[id]
 * Strictly checks permissions for opening or fetching messages of a conversation.
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    // 1. Check if this is an Idea Group conversation
    if (id.startsWith("conv-idea-") || id.length === 36) {
      const ideaId = id.replace("conv-idea-", "");
      const targetIdeaExists = id.startsWith("conv-idea-")
        ? true
        : Boolean(await prisma.idea.findUnique({ where: { id: ideaId }, select: { id: true } }));

      if (targetIdeaExists) {
        const { canAccess, ideaStatus } = await canUserAccessIdeaMessaging(ideaId, user.id);

        if (!canAccess) {
          return apiError(
            "FORBIDDEN",
            "Idea messaging is accessible only to the Idea owner and accepted collaborators",
            403
          );
        }

        const conversation = await prisma.ideaConversation.findFirst({
          where: { OR: [{ id }, { ideaId }] },
          include: {
            idea: {
              select: {
                id: true,
                title: true,
                status: true,
                ownerId: true,
              },
            },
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

        const isReadOnly = ideaStatus ? isMessagingReadOnly(ideaStatus) : false;
        const groupMessages = (conversation?.messages || [])
          .filter((m) => decodeIdeaMessage(m.content).scope.kind === "group")
          .map((m) => toNormalizedIdeaMsg(m));

        return apiSuccess({
          id,
          sourceType: "idea",
          isReadOnly,
          messages: groupMessages,
        });
      }
    }

    // 2. Check if this is an Idea Application conversation (unified with any collab direct messages for the same pair)
    if (id.startsWith("conv-app-") || id.startsWith("app-")) {
      const applicationId = id.replace("conv-app-", "");
      const app = await prisma.ideaApplication.findUnique({
        where: { id: applicationId },
        include: {
          idea: { select: { id: true, ownerId: true, status: true } },
        },
      });

      if (app) {
        const isAuthorized = app.applicantId === user.id || app.idea.ownerId === user.id;
        if (!isAuthorized) {
          return apiError(
            "FORBIDDEN",
            "You are not authorized to view this application conversation",
            403
          );
        }

        const [siblingApps, ideaForPair] = await Promise.all([
          prisma.ideaApplication.findMany({
            where: { ideaId: app.ideaId, applicantId: app.applicantId },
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
          }),
          prisma.idea.findUnique({
            where: { id: app.ideaId },
            include: {
              participants: {
                where: { userId: app.applicantId, status: IdeaParticipantStatus.Active },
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
          }),
        ]);

        const appMsgs = siblingApps.flatMap((a) => a.messages || []);
        const directMsgs = (ideaForPair?.conversation?.messages || []).filter((m) => {
          const decoded = decodeIdeaMessage(m.content);
          return (
            decoded.scope.kind === "collab_direct" &&
            decoded.scope.participantUserId === app.applicantId
          );
        });

        const mergedMessages = [...appMsgs, ...directMsgs]
          .map((m) => toNormalizedIdeaMsg(m))
          .sort((a, b) => a.timestampMs - b.timestampMs);

        const hasActiveParticipant = (ideaForPair?.participants?.length ?? 0) > 0;
        const allAppsTerminal = siblingApps.every(
          (a) => a.status === "Rejected" || a.status === "Withdrawn"
        );
        const isReadOnly =
          isMessagingReadOnly(app.idea.status) || (!hasActiveParticipant && allAppsTerminal);

        return apiSuccess({
          id,
          sourceType: "application",
          isReadOnly,
          messages: mergedMessages,
        });
      }
    }

    // 3. Check if this is a Collaborator Direct conversation (unified with any application messages for the same pair)
    const collabParsed = parseCollabDirectId(id);
    if (collabParsed) {
      const { ideaId, participantUserId } = collabParsed;

      const [idea, matchingApps] = await Promise.all([
        prisma.idea.findUnique({
          where: { id: ideaId },
          include: {
            participants: {
              where: { userId: participantUserId, status: IdeaParticipantStatus.Active },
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
        }),
        prisma.ideaApplication.findMany({
          where: { ideaId, applicantId: participantUserId },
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
        }),
      ]);

      if (idea) {
        const isOwner = idea.ownerId === user.id;
        const isSpecificCollab = participantUserId === user.id;
        const hasActiveParticipant = idea.participants.length > 0;
        const hasApplication = matchingApps.length > 0;

        // ONLY Owner and that specific participant/applicant can access!
        if ((!isOwner && !isSpecificCollab) || (!hasActiveParticipant && !hasApplication)) {
          return apiError(
            "FORBIDDEN",
            "Collaborator private messaging is restricted to the Idea Owner and that collaborator",
            403
          );
        }

        const allAppsTerminal =
          hasApplication &&
          matchingApps.every((a) => a.status === "Rejected" || a.status === "Withdrawn");
        const isReadOnly =
          isMessagingReadOnly(idea.status) || (!hasActiveParticipant && allAppsTerminal);

        const directMessages = (idea.conversation?.messages || [])
          .filter((m) => {
            const decoded = decodeIdeaMessage(m.content);
            return (
              decoded.scope.kind === "collab_direct" &&
              decoded.scope.participantUserId === participantUserId
            );
          })
          .map((m) => toNormalizedIdeaMsg(m));

        const appMessages = matchingApps
          .flatMap((a) => a.messages || [])
          .map((m) => toNormalizedIdeaMsg(m));

        const mergedMessages = [...directMessages, ...appMessages].sort(
          (a, b) => a.timestampMs - b.timestampMs
        );

        return apiSuccess({
          id,
          sourceType: "collaborator_direct",
          isReadOnly,
          messages: mergedMessages,
        });
      }
    }

    // 4. Check if this is a Booking conversation
    if (
      id.startsWith("conv-booking-") ||
      id.startsWith("bkg-") ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)
    ) {
      const bookingId = id.replace("conv-booking-", "");
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          creator: { select: { id: true, username: true } },
          client: { select: { id: true, username: true } },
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

      if (booking) {
        const isAuthorized = booking.creatorId === user.id || booking.clientId === user.id;
        if (!isAuthorized) {
          return apiError(
            "FORBIDDEN",
            "Only the service creator and selected client have access to this conversation",
            403
          );
        }

        const access = canAccessMessaging({
          status: booking.status,
          selectedAt: booking.selectedAt,
          confirmedAt: booking.confirmedAt,
          messages: booking.messages,
        });

        if (!access.allowed) {
          return apiError(
            "FORBIDDEN",
            access.reason || "Messaging is unavailable until a client is selected to proceed",
            403
          );
        }

        return apiSuccess({
          id,
          sourceType: "booking",
          isReadOnly: access.readOnly,
          messages: booking.messages.map((m) => ({
            id: m.id,
            senderId: m.senderId,
            senderName: m.sender.displayName,
            senderHandle: m.sender.username,
            senderRole:
              m.senderRole === BookingActor.Creator ? "creator" : "client",
            content: m.content,
            timestamp: m.createdAt.toISOString(),
            timestampMs: m.createdAt.getTime(),
            attachmentUrl: m.attachmentUrl ?? undefined,
            attachmentType: m.attachmentType ?? undefined,
            attachmentCaption: m.attachmentCaption ?? undefined,
          })),
        });
      }
    }

    // Default authorized response for client-side stores in demo mode
    return apiSuccess({
      id,
      messages: [],
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/messages/conversations/[id]
 * Sends a message with strict backend validation.
 */
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = (await req.json()) as Record<string, unknown>;
    const content = (typeof body.content === "string" ? body.content : "").trim();
    const att = extractAttachment(body);
    if (!content && !att) {
      return apiError("BAD_REQUEST", "Message content or attachment is required", 400);
    }

    // 1. Idea Group Messaging
    if (id.startsWith("conv-idea-") || id.length === 36) {
      const ideaId = id.replace("conv-idea-", "");
      const targetIdeaExists = id.startsWith("conv-idea-")
        ? true
        : Boolean(await prisma.idea.findUnique({ where: { id: ideaId }, select: { id: true } }));

      if (targetIdeaExists) {
        const { canAccess, ideaStatus } = await canUserAccessIdeaMessaging(ideaId, user.id);

        if (!canAccess) {
          return apiError(
            "FORBIDDEN",
            "Idea messaging is accessible only to the Idea owner and accepted collaborators",
            403
          );
        }

        if (ideaStatus && isMessagingReadOnly(ideaStatus)) {
          return apiError(
            "READ_ONLY",
            `Collaboration messaging is read-only because the idea is ${ideaStatus}.`,
            403
          );
        }

        let conv = await prisma.ideaConversation.findFirst({
          where: { OR: [{ id }, { ideaId }] },
        });

        if (!conv) {
          conv = await prisma.ideaConversation.create({
            data: { ideaId },
          });
        }

        const encodedContent = encodeIdeaMessage({ kind: "group" }, content, att);
        const msg = await prisma.ideaMessage.create({
          data: {
            conversationId: conv.id,
            senderId: user.id,
            content: encodedContent,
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

        return apiSuccess(toNormalizedIdeaMsg(msg, id), 201);
      }
    }

    // 2. Application Messaging (routes into unified 1-on-1 Idea thread if active collaborator)
    if (id.startsWith("conv-app-") || id.startsWith("app-")) {
      const applicationId = id.replace("conv-app-", "");
      const app = await prisma.ideaApplication.findUnique({
        where: { id: applicationId },
        include: {
          idea: {
            select: {
              id: true,
              ownerId: true,
              status: true,
              conversation: { select: { id: true } },
            },
          },
        },
      });

      if (!app) {
        return apiError("NOT_FOUND", "Application not found", 404);
      }

      const isAuthorized = app.applicantId === user.id || app.idea.ownerId === user.id;
      if (!isAuthorized) {
        return apiError(
          "FORBIDDEN",
          "Application messaging is strictly private between applicant and owner",
          403
        );
      }

      const [activeParticipation, siblingApps] = await Promise.all([
        prisma.ideaParticipant.findFirst({
          where: {
            ideaId: app.ideaId,
            userId: app.applicantId,
            status: IdeaParticipantStatus.Active,
          },
          select: { id: true },
        }),
        prisma.ideaApplication.findMany({
          where: { ideaId: app.ideaId, applicantId: app.applicantId },
          select: { id: true, status: true },
        }),
      ]);

      const hasActiveParticipant = Boolean(activeParticipation);
      const openSibling = siblingApps.find(
        (a) => a.status !== "Rejected" && a.status !== "Withdrawn"
      );

      if (isMessagingReadOnly(app.idea.status)) {
        return apiError(
          "READ_ONLY",
          `Messaging is read-only because this idea is ${app.idea.status.toLowerCase()}`,
          403
        );
      }

      if (!hasActiveParticipant && !openSibling) {
        return apiError(
          "READ_ONLY",
          "Messaging is disabled because this application was closed or withdrawn",
          403
        );
      }

      if (hasActiveParticipant) {
        let convId = app.idea.conversation?.id;
        if (!convId) {
          const createdConv = await prisma.ideaConversation.create({
            data: { ideaId: app.ideaId },
          });
          convId = createdConv.id;
        }

        const encodedContent = encodeIdeaMessage(
          { kind: "collab_direct", participantUserId: app.applicantId },
          content,
          att
        );
        const msg = await prisma.ideaMessage.create({
          data: {
            conversationId: convId,
            senderId: user.id,
            content: encodedContent,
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

        return apiSuccess(toNormalizedIdeaMsg(msg, id), 201);
      }

      const targetAppId = openSibling ? openSibling.id : applicationId;
      const encodedContent = encodeIdeaMessage({ kind: "group" }, content, att);
      const msg = await prisma.ideaApplicationMessage.create({
        data: {
          applicationId: targetAppId,
          senderId: user.id,
          content: encodedContent,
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

      return apiSuccess(toNormalizedIdeaMsg(msg, id), 201);
    }

    // 3. Collaborator Direct Messaging (supports both active collaborators and applicants for unified 1-on-1)
    const collabParsedPost = parseCollabDirectId(id);
    if (collabParsedPost) {
      const { ideaId, participantUserId } = collabParsedPost;

      const [idea, matchingApps] = await Promise.all([
        prisma.idea.findUnique({
          where: { id: ideaId },
          include: {
            participants: {
              where: { userId: participantUserId, status: IdeaParticipantStatus.Active },
            },
            conversation: { select: { id: true } },
          },
        }),
        prisma.ideaApplication.findMany({
          where: { ideaId, applicantId: participantUserId },
          select: { id: true, status: true },
        }),
      ]);

      if (idea) {
        const isOwner = idea.ownerId === user.id;
        const isSpecificCollab = participantUserId === user.id;
        const hasActiveParticipant = idea.participants.length > 0;
        const openApp = matchingApps.find(
          (a) => a.status !== "Rejected" && a.status !== "Withdrawn"
        );

        if ((!isOwner && !isSpecificCollab) || (!hasActiveParticipant && matchingApps.length === 0)) {
          return apiError(
            "FORBIDDEN",
            "Collaborator private messaging is restricted to the Idea Owner and that collaborator",
            403
          );
        }

        if (isMessagingReadOnly(idea.status)) {
          return apiError(
            "READ_ONLY",
            "Messaging is read-only because this collaboration is completed or archived",
            403
          );
        }

        if (hasActiveParticipant) {
          let convId = idea.conversation?.id;
          if (!convId) {
            const createdConv = await prisma.ideaConversation.create({
              data: { ideaId },
            });
            convId = createdConv.id;
          }

          const encodedContent = encodeIdeaMessage(
            { kind: "collab_direct", participantUserId },
            content,
            att
          );
          const msg = await prisma.ideaMessage.create({
            data: {
              conversationId: convId,
              senderId: user.id,
              content: encodedContent,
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

          return apiSuccess(toNormalizedIdeaMsg(msg, id), 201);
        }

        if (!openApp) {
          return apiError(
            "READ_ONLY",
            "Messaging is disabled because this application was closed or withdrawn",
            403
          );
        }

        const encodedContent = encodeIdeaMessage({ kind: "group" }, content, att);
        const msg = await prisma.ideaApplicationMessage.create({
          data: {
            applicationId: openApp.id,
            senderId: user.id,
            content: encodedContent,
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

        return apiSuccess(toNormalizedIdeaMsg(msg, id), 201);
      }
    }

    // 4. Booking Messaging
    if (
      id.startsWith("conv-booking-") ||
      id.startsWith("bkg-") ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id)
    ) {
      const bookingId = id.replace("conv-booking-", "");
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
          messages: { select: { id: true } },
        },
      });

      if (booking) {
        const isAuthorized = booking.creatorId === user.id || booking.clientId === user.id;
        if (!isAuthorized) {
          return apiError(
            "FORBIDDEN",
            "Only the creator and selected client have access to this conversation",
            403
          );
        }

        const access = canAccessMessaging({
          status: booking.status,
          selectedAt: booking.selectedAt,
          confirmedAt: booking.confirmedAt,
          messages: booking.messages,
        });

        if (!access.allowed) {
          return apiError(
            "FORBIDDEN",
            access.reason || "Messaging is unavailable until a client is selected to proceed",
            403
          );
        }

        if (access.readOnly) {
          return apiError(
            "READ_ONLY",
            "Messaging is disabled because this booking session is completed or cancelled",
            403
          );
        }

        const senderRole =
          booking.creatorId === user.id ? BookingActor.Creator : BookingActor.Client;
        const created = await prisma.bookingMessage.create({
          data: {
            bookingId: booking.id,
            senderId: user.id,
            senderRole,
            content: content || (att?.caption ? `[Attachment: ${att.caption}]` : "[Attachment]"),
            attachmentUrl: att?.url ?? null,
            attachmentType: att?.type ?? null,
            attachmentCaption: att?.caption ?? null,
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

        return apiSuccess(
          {
            id: created.id,
            conversationId: id,
            senderId: created.senderId,
            senderName: created.sender.displayName,
            senderHandle: created.sender.username,
            senderRole: senderRole === BookingActor.Creator ? "creator" : "client",
            content: created.content,
            timestamp: created.createdAt.toISOString(),
            timestampMs: created.createdAt.getTime(),
            attachmentUrl: created.attachmentUrl ?? undefined,
            attachmentType: created.attachmentType ?? undefined,
            attachmentCaption: created.attachmentCaption ?? undefined,
          },
          201
        );
      }
    }

    // Return synthesized message object for client sync
    return apiSuccess(
      {
        id: `msg-${Date.now()}`,
        conversationId: id,
        senderId: user.id,
        senderName: user.displayName || "Creator",
        senderHandle: user.username || "creator",
        content,
        timestamp: "Just now",
        timestampMs: Date.now(),
        attachment: body.attachment,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
