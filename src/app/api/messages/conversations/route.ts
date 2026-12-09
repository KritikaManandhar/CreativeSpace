import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { isMessagingReadOnly } from "@/lib/ideas";
import { decodeIdeaMessage } from "@/lib/ideaMessageCodec";
import {
  IdeaParticipantStatus,
  IdeaStatus,
  BookingStatus,
} from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/messages/conversations
 * Strictly enforced permission-based messaging engine.
 * Only relationships established through Ideas and Bookings are returned:
 * 1. Idea group: Owner + accepted active collaborators
 * 2. Idea collaborator direct: Owner ↔ accepted active collaborator (1-on-1)
 * 3. Idea application: Owner ↔ applicant (1-on-1)
 * 4. Idea invitation: Owner ↔ invited creator (1-on-1)
 * 5. Booking: Creator ↔ selected/confirmed client (1-on-1)
 *
 * Excludes:
 * - Creator ↔ Creator without established relationship
 * - Accepted collaborator ↔ other accepted collaborators (group only)
 * - Pending applicant ↔ accepted collaborator
 * - Non-selected/competing booking clients
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const searchParams = req.nextUrl.searchParams;
    const filter = searchParams.get("filter") || "all";
    const searchQuery = (searchParams.get("search") || "").toLowerCase().trim();
    const filterIdeaId = searchParams.get("ideaId");
    const filterBookingId = searchParams.get("bookingId");
    const filterConvId = searchParams.get("conversationId") || searchParams.get("id");

    // 1. Fetch Idea conversations where user is Owner or Active participant
    const dbIdeas = await prisma.idea.findMany({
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
        ...(filterIdeaId ? { id: filterIdeaId } : {}),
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
            role: {
              select: {
                id: true,
                title: true,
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

    // 2. Fetch Application conversations (user is either idea owner or applicant)
    const dbApplications = await prisma.ideaApplication.findMany({
      where: {
        OR: [
          { idea: { ownerId: user.id } },
          { applicantId: user.id },
        ],
        ...(filterIdeaId ? { ideaId: filterIdeaId } : {}),
      },
      include: {
        idea: {
          select: {
            id: true,
            title: true,
            category: true,
            status: true,
            owner: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
        role: {
          select: {
            id: true,
            title: true,
            compensationType: true,
            compensationAmount: true,
            compensationCurrency: true,
          },
        },
        applicant: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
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
      orderBy: { updatedAt: "desc" },
    });

    // 3. Fetch Bookings where user is Creator or Selected Client
    // Exclude non-selected clients who only submitted pending reviews
    const dbBookings = await prisma.booking.findMany({
      where: {
        OR: [
          { creatorId: user.id },
          { clientId: user.id },
        ],
        // Must have progressed beyond generic unselected state
        status: {
          in: [
            BookingStatus.Selected,
            BookingStatus.Confirmed,
            BookingStatus.Completed,
            BookingStatus.CancelledByClient,
            BookingStatus.CancelledByCreator,
            BookingStatus.Cancelled_MutualAgreement,
          ],
        },
        ...(filterBookingId ? { id: filterBookingId } : {}),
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
        client: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        service: true,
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
      orderBy: { updatedAt: "desc" },
    });

    const unifiedList: any[] = [];

    type MergedIdeaMsgEntry = {
      id: string;
      createdAt: Date;
      sender: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl: string | null;
      };
      decoded: ReturnType<typeof decodeIdeaMessage>;
    };

    const formatLatestMessagePayload = (entry: MergedIdeaMsgEntry | null) =>
      entry
        ? {
            id: entry.id,
            senderId: entry.sender.id,
            senderName: entry.sender.displayName,
            senderHandle: entry.sender.username,
            content: entry.decoded.content,
            timestamp: new Date(entry.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            }),
            timestampMs: new Date(entry.createdAt).getTime(),
            ...(entry.decoded.attachmentUrl
              ? {
                  attachmentUrl: entry.decoded.attachmentUrl,
                  attachmentType: entry.decoded.attachmentType,
                  attachmentCaption: entry.decoded.attachmentCaption,
                }
              : {}),
          }
        : null;

    // Group applications by (ideaId, applicantId) so owner and applicant share one 1-on-1 chat per Idea
    const appsByIdeaUser = new Map<string, typeof dbApplications>();
    for (const app of dbApplications) {
      const key = `${app.idea.id}:${app.applicantId}`;
      const list = appsByIdeaUser.get(key) || [];
      list.push(app);
      appsByIdeaUser.set(key, list);
    }

    const pickPrimaryApp = (apps: typeof dbApplications) =>
      apps.find((a) => a.status !== "Rejected" && a.status !== "Withdrawn") || apps[0];

    const emittedIdeaDirectPairs = new Set<string>();

    // Transform Idea Group conversations
    for (const idea of dbIdeas) {
      const isOwner = idea.ownerId === user.id;
      const isReadOnly = isMessagingReadOnly(idea.status);
      const rawMessages = idea.conversation?.messages || [];

      const decodedGroupMessages: Array<{
        raw: (typeof rawMessages)[number];
        decoded: ReturnType<typeof decodeIdeaMessage>;
      }> = [];
      const collabDirectByParticipant = new Map<
        string,
        Array<{ raw: (typeof rawMessages)[number]; decoded: ReturnType<typeof decodeIdeaMessage> }>
      >();

      for (const m of rawMessages) {
        const decoded = decodeIdeaMessage(m.content);
        if (decoded.scope.kind === "group") {
          decodedGroupMessages.push({ raw: m, decoded });
        } else if (decoded.scope.kind === "collab_direct") {
          const list = collabDirectByParticipant.get(decoded.scope.participantUserId) || [];
          list.push({ raw: m, decoded });
          collabDirectByParticipant.set(decoded.scope.participantUserId, list);
        }
      }

      const latestMessageEntry =
        decodedGroupMessages.length > 0
          ? decodedGroupMessages[decodedGroupMessages.length - 1]
          : null;
      const latestMessage = latestMessageEntry?.raw || null;

      const otherParticipants = isOwner
        ? idea.participants.map((p) => ({
            id: p.user.id,
            name: p.user.displayName,
            handle: p.user.username,
            avatarUrl: p.user.avatarUrl,
            role: p.role?.title || "Accepted Collaborator",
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
                role: p.role?.title || "Accepted Collaborator",
              })),
          ];

      unifiedList.push({
        id: idea.conversation?.id || `conv-idea-${idea.id}`,
        sourceType: "idea",
        sourceRecordId: idea.id,
        ideaId: idea.id,
        ideaStatus: idea.status,
        ideaCategory: idea.category,
        isIndividual: false,
        ideaRelation: isOwner ? "my_idea" : "joined_idea",
        title: idea.title,
        subtitle: `${idea.category} · Team Discussion`,
        otherParty: isOwner
          ? otherParticipants[0] || {
              id: "team",
              name: "Collaborator Team",
              handle: "collaborators",
              role: "Accepted Collaborators",
            }
          : {
              id: idea.owner.id,
              name: idea.owner.displayName,
              handle: idea.owner.username,
              avatarUrl: idea.owner.avatarUrl,
              role: "Idea Owner",
            },
        allParticipants: otherParticipants,
        latestMessage:
          latestMessage && latestMessageEntry
            ? {
                id: latestMessage.id,
                senderId: latestMessage.sender.id,
                senderName: latestMessage.sender.displayName,
                senderHandle: latestMessage.sender.username,
                content: latestMessageEntry.decoded.content,
                timestamp: new Date(latestMessage.createdAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                }),
                timestampMs: new Date(latestMessage.createdAt).getTime(),
                ...(latestMessageEntry.decoded.attachmentUrl
                  ? {
                      attachmentUrl: latestMessageEntry.decoded.attachmentUrl,
                      attachmentType: latestMessageEntry.decoded.attachmentType,
                      attachmentCaption: latestMessageEntry.decoded.attachmentCaption,
                    }
                  : {}),
              }
            : null,
        latestActivityAt: latestMessage
          ? new Date(latestMessage.createdAt).getTime()
          : new Date(idea.updatedAt).getTime(),
        latestActivityDisplay: latestMessage
          ? new Date(latestMessage.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })
          : "Recently",
        unreadCount: 0,
        statusBadge: {
          label: idea.status === IdeaStatus.InProgress ? "Active Production" : idea.status,
          variant: isReadOnly ? "archived" : "in_progress",
        },
        isReadOnly,
        readOnlyReason: isReadOnly
          ? `This creative collaboration is ${idea.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
          : undefined,
        detailUrl: `/ideas/${idea.id}`,
      });

      // Also create a single unified 1-on-1 conversation between Owner and each Accepted Collaborator
      // (merging any prior Application inquiry messages so they share one continuous chat)
      if (isOwner) {
        const uniqueParticipants = new Map<
          string,
          { user: (typeof idea.participants)[number]["user"]; roles: string[] }
        >();
        for (const participant of idea.participants) {
          const existing = uniqueParticipants.get(participant.user.id);
          const roleTitle = participant.role?.title || "Accepted Collaborator";
          if (existing) {
            if (!existing.roles.includes(roleTitle)) existing.roles.push(roleTitle);
          } else {
            uniqueParticipants.set(participant.user.id, {
              user: participant.user,
              roles: [roleTitle],
            });
          }
        }

        for (const [participantUserId, entry] of Array.from(uniqueParticipants.entries())) {
          const pairKey = `${idea.id}:${participantUserId}`;
          emittedIdeaDirectPairs.add(pairKey);

          const matchingApps = appsByIdeaUser.get(pairKey) || [];
          const primaryApp = matchingApps.length > 0 ? pickPrimaryApp(matchingApps) : null;
          const directThread = collabDirectByParticipant.get(participantUserId) || [];

          const mergedEntries: MergedIdeaMsgEntry[] = [
            ...directThread.map((d) => ({
              id: d.raw.id,
              createdAt: d.raw.createdAt,
              sender: d.raw.sender,
              decoded: d.decoded,
            })),
            ...matchingApps.flatMap((a) =>
              (a.messages || []).map((m) => ({
                id: m.id,
                createdAt: m.createdAt,
                sender: m.sender,
                decoded: decodeIdeaMessage(m.content),
              }))
            ),
          ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

          const latestDirect =
            mergedEntries.length > 0 ? mergedEntries[mergedEntries.length - 1] : null;
          const roleLabel = entry.roles.join(", ");

          unifiedList.push({
            id: `conv-collab-direct-${idea.id}-${participantUserId}`,
            sourceType: "collaborator_direct",
            sourceRecordId: idea.id,
            ideaId: idea.id,
            ideaStatus: idea.status,
            ideaCategory: idea.category,
            ...(primaryApp ? { applicationId: primaryApp.id } : {}),
            ...(matchingApps.length > 0 ? { applicationIds: matchingApps.map((a) => a.id) } : {}),
            isIndividual: true,
            ideaRelation: "my_idea",
            title: idea.title,
            subtitle: `Direct · ${entry.user.displayName} (${roleLabel})`,
            otherParty: {
              id: entry.user.id,
              name: entry.user.displayName,
              handle: entry.user.username,
              avatarUrl: entry.user.avatarUrl,
              role: roleLabel,
            },
            latestMessage: formatLatestMessagePayload(latestDirect),
            latestActivityAt: latestDirect
              ? new Date(latestDirect.createdAt).getTime()
              : new Date(idea.updatedAt).getTime(),
            latestActivityDisplay: latestDirect
              ? new Date(latestDirect.createdAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              : "Direct channel",
            unreadCount: 0,
            statusBadge: {
              label: isReadOnly ? "Archived · Read Only" : "Direct Collaborator",
              variant: isReadOnly ? "archived" : "in_progress",
            },
            isReadOnly,
            readOnlyReason: isReadOnly
              ? `This creative collaboration is ${idea.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
              : undefined,
            detailUrl: `/ideas/${idea.id}`,
          });
        }
      } else {
        // Accepted collaborator shares one unified 1-on-1 channel with the Owner (NOT other collaborators!)
        const pairKey = `${idea.id}:${user.id}`;
        emittedIdeaDirectPairs.add(pairKey);

        const matchingApps = appsByIdeaUser.get(pairKey) || [];
        const primaryApp = matchingApps.length > 0 ? pickPrimaryApp(matchingApps) : null;
        const directThread = collabDirectByParticipant.get(user.id) || [];

        const mergedEntries: MergedIdeaMsgEntry[] = [
          ...directThread.map((d) => ({
            id: d.raw.id,
            createdAt: d.raw.createdAt,
            sender: d.raw.sender,
            decoded: d.decoded,
          })),
          ...matchingApps.flatMap((a) =>
            (a.messages || []).map((m) => ({
              id: m.id,
              createdAt: m.createdAt,
              sender: m.sender,
              decoded: decodeIdeaMessage(m.content),
            }))
          ),
        ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

        const latestDirect =
          mergedEntries.length > 0 ? mergedEntries[mergedEntries.length - 1] : null;

        unifiedList.push({
          id: `conv-collab-direct-${idea.id}-${user.id}`,
          sourceType: "collaborator_direct",
          sourceRecordId: idea.id,
          ideaId: idea.id,
          ideaStatus: idea.status,
          ideaCategory: idea.category,
          ...(primaryApp ? { applicationId: primaryApp.id } : {}),
          ...(matchingApps.length > 0 ? { applicationIds: matchingApps.map((a) => a.id) } : {}),
          isIndividual: true,
          ideaRelation: "joined_idea",
          title: idea.title,
          subtitle: `Direct · ${idea.owner.displayName} (Idea Owner)`,
          otherParty: {
            id: idea.owner.id,
            name: idea.owner.displayName,
            handle: idea.owner.username,
            avatarUrl: idea.owner.avatarUrl,
            role: "Idea Owner",
          },
          latestMessage: formatLatestMessagePayload(latestDirect),
          latestActivityAt: latestDirect
            ? new Date(latestDirect.createdAt).getTime()
            : new Date(idea.updatedAt).getTime(),
          latestActivityDisplay: latestDirect
            ? new Date(latestDirect.createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : "Direct channel",
          unreadCount: 0,
          statusBadge: {
            label: isReadOnly ? "Archived · Read Only" : "Direct Collaborator",
            variant: isReadOnly ? "archived" : "in_progress",
          },
          isReadOnly,
          readOnlyReason: isReadOnly
            ? `This creative collaboration is ${idea.status.toLowerCase()} and archived. Discussion is preserved in read-only mode.`
            : undefined,
          detailUrl: `/ideas/${idea.id}`,
        });
      }
    }

    // Transform Application 1-on-1 conversations (one per Idea + Applicant pair; skipped if already unified above)
    for (const [pairKey, apps] of Array.from(appsByIdeaUser.entries())) {
      if (emittedIdeaDirectPairs.has(pairKey)) continue;

      const app = pickPrimaryApp(apps);
      const isOwner = app.idea.owner.id === user.id;
      const isApplicant = app.applicantId === user.id;

      // Permission check: only owner and applicant
      if (!isOwner && !isApplicant) continue;

      const mergedAppEntries: MergedIdeaMsgEntry[] = apps
        .flatMap((a) =>
          (a.messages || []).map((m) => ({
            id: m.id,
            createdAt: m.createdAt,
            sender: m.sender,
            decoded: decodeIdeaMessage(m.content),
          }))
        )
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      const latestEntry =
        mergedAppEntries.length > 0
          ? mergedAppEntries[mergedAppEntries.length - 1]
          : null;

      const otherParty = isOwner
        ? {
            id: app.applicant.id,
            name: app.applicant.displayName,
            handle: app.applicant.username,
            avatarUrl: app.applicant.avatarUrl,
            role: `Applicant · ${app.role.title}`,
          }
        : {
            id: app.idea.owner.id,
            name: app.idea.owner.displayName,
            handle: app.idea.owner.username,
            avatarUrl: app.idea.owner.avatarUrl,
            role: "Idea Owner",
          };

      const isIdeaClosed = isMessagingReadOnly(app.idea.status);
      const allTerminal = apps.every(
        (a) => a.status === "Rejected" || a.status === "Withdrawn"
      );
      const isReadOnly = allTerminal || isIdeaClosed;

      unifiedList.push({
        id: `conv-app-${app.id}`,
        sourceType: "application",
        sourceRecordId: app.id,
        ideaId: app.idea.id,
        ideaStatus: app.idea.status,
        ideaCategory: app.idea.category,
        applicationId: app.id,
        applicationIds: apps.map((a) => a.id),
        isIndividual: true,
        ideaRelation: isOwner ? "my_idea" : "joined_idea",
        title: app.idea.title,
        subtitle: `Direct · ${app.role.title}`,
        otherParty,
        latestMessage: formatLatestMessagePayload(latestEntry),
        latestActivityAt: latestEntry
          ? new Date(latestEntry.createdAt).getTime()
          : new Date(app.updatedAt).getTime(),
        latestActivityDisplay: latestEntry
          ? new Date(latestEntry.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })
          : "Recently",
        unreadCount: 0,
        statusBadge: {
          label: `Application · ${app.status}`,
          variant: isReadOnly ? "archived" : "pending",
        },
        isReadOnly,
        readOnlyReason: isReadOnly
          ? isIdeaClosed
            ? `This idea is ${app.idea.status.toLowerCase()}. Messages are archived in read-only mode.`
            : "This application has been closed or withdrawn. Messages are archived."
          : undefined,
        detailUrl: `/ideas/${app.idea.id}`,
      });
    }

    // Transform Booking 1-on-1 conversations
    for (const bkg of dbBookings) {
      const isCreator = bkg.creatorId === user.id;
      const isClient = bkg.clientId === user.id;

      if (!isCreator && !isClient) continue;

      const otherParty = isCreator
        ? {
            id: bkg.client.id,
            name: bkg.client.displayName,
            handle: bkg.client.username,
            avatarUrl: bkg.client.avatarUrl,
            role: "Client",
          }
        : {
            id: bkg.creator.id,
            name: bkg.creator.displayName,
            handle: bkg.creator.username,
            avatarUrl: bkg.creator.avatarUrl,
            role: "Creator",
          };

      const bookingMsgs = bkg.messages || [];
      const latestBookingMsg =
        bookingMsgs.length > 0 ? bookingMsgs[bookingMsgs.length - 1] : null;
      const isSelected = bkg.status === BookingStatus.Selected;
      const isTerminal =
        bkg.status === BookingStatus.Completed ||
        bkg.status === BookingStatus.CancelledByClient ||
        bkg.status === BookingStatus.CancelledByCreator ||
        bkg.status === BookingStatus.Cancelled_MutualAgreement;

      unifiedList.push({
        id: `conv-booking-${bkg.id}`,
        sourceType: "booking",
        sourceRecordId: bkg.id,
        bookingId: bkg.id,
        bookingDirection: isCreator ? "incoming" : "outgoing",
        isIndividual: true,
        title: bkg.service.title,
        subtitle: isCreator ? `Client Booking · ${bkg.service.title || "Session"}` : `Booked Service · ${bkg.service.title || "Session"}`,
        otherParty,
        latestMessage: latestBookingMsg
          ? {
              id: latestBookingMsg.id,
              senderId: latestBookingMsg.sender.id,
              senderName: latestBookingMsg.sender.displayName,
              senderHandle: latestBookingMsg.sender.username,
              content: latestBookingMsg.content,
              timestamp: new Date(latestBookingMsg.createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
              timestampMs: new Date(latestBookingMsg.createdAt).getTime(),
              ...(latestBookingMsg.attachmentUrl
                ? {
                    attachmentUrl: latestBookingMsg.attachmentUrl,
                    attachmentType: latestBookingMsg.attachmentType as "image" | "qr_code" | "file" | undefined,
                    attachmentCaption: latestBookingMsg.attachmentCaption ?? undefined,
                  }
                : {}),
            }
          : null,
        latestActivityAt: latestBookingMsg
          ? new Date(latestBookingMsg.createdAt).getTime()
          : new Date(bkg.updatedAt).getTime(),
        latestActivityDisplay: latestBookingMsg
          ? new Date(latestBookingMsg.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })
          : "Recently active",
        unreadCount: 0,
        statusBadge: {
          label: isTerminal
            ? "Completed · Archived"
            : isSelected
            ? "Selected · Arrangement"
            : "Confirmed Session",
          variant: isTerminal ? "completed" : isSelected ? "selected" : "confirmed",
        },
        isReadOnly: isTerminal,
        readOnlyReason: isTerminal
          ? "This booking session is completed or cancelled. History is preserved in read-only mode."
          : undefined,
        detailUrl: `/dashboard?section=bookings`,
      });
    }

    // Apply Filters
    let filtered = unifiedList;

    if (filter === "individual") {
      filtered = filtered.filter((c) => c.isIndividual === true);
    } else if (filter === "ideas") {
      filtered = filtered.filter(
        (c) =>
          c.sourceType === "idea" ||
          c.sourceType === "collaborator_direct" ||
          c.sourceType === "application"
      );
    } else if (filter === "bookings") {
      filtered = filtered.filter((c) => c.sourceType === "booking");
    } else if (filter === "unread") {
      filtered = filtered.filter((c) => c.unreadCount > 0);
    }

    if (filterConvId) {
      filtered = filtered.filter((c) => c.id === filterConvId || c.sourceRecordId === filterConvId);
    }

    if (searchQuery) {
      filtered = filtered.filter((c) => {
        const titleMatch = c.title.toLowerCase().includes(searchQuery);
        const nameMatch = c.otherParty.name.toLowerCase().includes(searchQuery);
        const handleMatch = c.otherParty.handle.toLowerCase().includes(searchQuery);
        const subMatch = (c.subtitle || "").toLowerCase().includes(searchQuery);
        return titleMatch || nameMatch || handleMatch || subMatch;
      });
    }

    // Sort by latest activity
    filtered.sort((a, b) => b.latestActivityAt - a.latestActivityAt);

    return apiSuccess({
      conversations: filtered,
      total: filtered.length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
