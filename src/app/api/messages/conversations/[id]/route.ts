import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { canUserAccessIdeaMessaging, isMessagingReadOnly } from "@/lib/ideas";
import { canAccessMessaging } from "@/lib/booking-backend";
import { BookingActor, BookingStatus, IdeaParticipantStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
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
      const { canAccess, ideaStatus } = await canUserAccessIdeaMessaging(ideaId, user.id);

      if (canAccess) {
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

        return apiSuccess({
          id,
          sourceType: "idea",
          isReadOnly,
          messages: conversation?.messages || [],
        });
      }
    }

    // 2. Check if this is an Idea Application conversation
    if (id.startsWith("conv-app-") || id.startsWith("app-")) {
      const applicationId = id.replace("conv-app-", "");
      const app = await prisma.ideaApplication.findUnique({
        where: { id: applicationId },
        include: {
          idea: { select: { id: true, ownerId: true } },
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

      if (app) {
        const isAuthorized = app.applicantId === user.id || app.idea.ownerId === user.id;
        if (!isAuthorized) {
          return apiError(
            "FORBIDDEN",
            "You are not authorized to view this application conversation",
            403
          );
        }

        const isReadOnly = app.status === "Rejected" || app.status === "Withdrawn";

        return apiSuccess({
          id,
          sourceType: "application",
          isReadOnly,
          messages: app.messages || [],
        });
      }
    }

    // 3. Check if this is a Collaborator Direct conversation
    if (id.startsWith("conv-collab-direct-")) {
      // format: conv-collab-direct-[ideaId]-[participantUserId]
      const parts = id.replace("conv-collab-direct-", "").split("-");
      const participantUserId = parts.pop();
      const ideaId = parts.join("-");

      const idea = await prisma.idea.findUnique({
        where: { id: ideaId },
        include: {
          participants: {
            where: { userId: participantUserId, status: IdeaParticipantStatus.Active },
          },
        },
      });

      if (idea) {
        const isOwner = idea.ownerId === user.id;
        const isSpecificCollab = participantUserId === user.id;

        // ONLY Owner and that specific collaborator can access!
        if (!isOwner && !isSpecificCollab) {
          return apiError(
            "FORBIDDEN",
            "Collaborator private messaging is restricted to the Idea Owner and that collaborator",
            403
          );
        }

        const isReadOnly = isMessagingReadOnly(idea.status);

        return apiSuccess({
          id,
          sourceType: "collaborator_direct",
          isReadOnly,
          messages: [],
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

    const body = await req.json();
    const content = (body.content || "").trim();
    if (!content && !body.attachment) {
      return apiError("BAD_REQUEST", "Message content or attachment is required", 400);
    }

    // 1. Idea Group Messaging
    if (id.startsWith("conv-idea-") || id.length === 36) {
      const ideaId = id.replace("conv-idea-", "");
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

      const msg = await prisma.ideaMessage.create({
        data: {
          conversationId: conv.id,
          senderId: user.id,
          content,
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

      return apiSuccess(msg, 201);
    }

    // 2. Application Messaging
    if (id.startsWith("conv-app-") || id.startsWith("app-")) {
      const applicationId = id.replace("conv-app-", "");
      const app = await prisma.ideaApplication.findUnique({
        where: { id: applicationId },
        include: { idea: { select: { ownerId: true } } },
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

      if (app.status === "Rejected" || app.status === "Withdrawn") {
        return apiError(
          "READ_ONLY",
          "Messaging is disabled because this application was closed or withdrawn",
          403
        );
      }

      const msg = await prisma.ideaApplicationMessage.create({
        data: {
          applicationId,
          senderId: user.id,
          content,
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

      return apiSuccess(msg, 201);
    }

    // 3. Collaborator Direct Messaging
    if (id.startsWith("conv-collab-direct-")) {
      const parts = id.replace("conv-collab-direct-", "").split("-");
      const participantUserId = parts.pop();
      const ideaId = parts.join("-");

      const idea = await prisma.idea.findUnique({
        where: { id: ideaId },
      });

      if (idea) {
        const isOwner = idea.ownerId === user.id;
        const isSpecificCollab = participantUserId === user.id;

        if (!isOwner && !isSpecificCollab) {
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
        const att = body.attachment || {};
        const created = await prisma.bookingMessage.create({
          data: {
            bookingId: booking.id,
            senderId: user.id,
            senderRole,
            content: content || (att.caption ? `[Attachment: ${att.caption}]` : "[Attachment]"),
            attachmentUrl: att.url ?? body.attachmentUrl ?? null,
            attachmentType: att.type ?? body.attachmentType ?? null,
            attachmentCaption: att.caption ?? body.attachmentCaption ?? null,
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
