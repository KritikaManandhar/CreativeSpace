import { NextRequest } from "next/server";
import {
  ActivityType,
  BookingActor,
  CollaboratorRole,
  IdeaParticipantStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import {
  BOOKING_INCLUDE,
  serializeBooking,
  serializeService,
  syncExpiredProposalsForUser,
} from "@/lib/booking-backend";
import { fetchFullPostDetails } from "@/lib/post-service";
import {
  formatRelativeTime,
  mapDbProjectToProfileProject,
} from "@/lib/dashboard-mappers";
import { hydrateProjectMediaForViewer } from "@/lib/project-backend";
import type {
  ActivityCategory,
  DashboardActivityItem,
} from "@/data/mockDashboard";

export const dynamic = "force-dynamic";

function initialsFromName(name?: string | null): string {
  const cleaned = (name || "Creator").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function mapNotificationTypeToCategory(type: NotificationType): ActivityCategory {
  switch (type) {
    case NotificationType.BookingRequested:
    case NotificationType.BookingSelected:
    case NotificationType.BookingConfirmed:
    case NotificationType.BookingRejected:
    case NotificationType.BookingAlternativeProposed:
    case NotificationType.BookingAlternativeUpdated:
    case NotificationType.BookingAlternativeAccepted:
    case NotificationType.BookingAlternativeDeclined:
    case NotificationType.BookingAlternativeExpired:
    case NotificationType.BookingCancelledByClient:
    case NotificationType.BookingCancelledByCreator:
    case NotificationType.BookingCancelledMutual:
    case NotificationType.BookingExpired:
    case NotificationType.MutualCancellationRequested:
    case NotificationType.MutualCancellationDeclined:
    case NotificationType.MutualCancellationExpired:
      return "booking";
    case NotificationType.Comment:
    case NotificationType.Reply:
      return "comment";
    case NotificationType.Like:
      return "post";
    case NotificationType.IdeaApplicationReceived:
    case NotificationType.IdeaApplicationAccepted:
    case NotificationType.IdeaApplicationRejected:
    case NotificationType.IdeaInvitationReceived:
    case NotificationType.IdeaInvitationAccepted:
    case NotificationType.IdeaInvitationDeclined:
    case NotificationType.IdeaStatusChanged:
    case NotificationType.IdeaNewMessage:
    case NotificationType.Invitation:
    case NotificationType.InvitationAccepted:
    case NotificationType.InvitationRejected:
    case NotificationType.InvitationCancelled:
    case NotificationType.CollaboratorRemoved:
    case NotificationType.Approval:
    case NotificationType.Rejection:
      return "idea";
    default:
      return "project";
  }
}

function mapNotificationTitleAndTarget(type: NotificationType): {
  title: string;
  targetSection: DashboardActivityItem["targetSection"];
} {
  switch (type) {
    case NotificationType.BookingRequested:
      return { title: "New booking request received", targetSection: "bookings" };
    case NotificationType.BookingSelected:
      return { title: "Selected to proceed with booking", targetSection: "bookings" };
    case NotificationType.BookingConfirmed:
      return { title: "Booking session confirmed", targetSection: "bookings" };
    case NotificationType.BookingRejected:
      return { title: "Booking request declined or closed", targetSection: "bookings" };
    case NotificationType.BookingAlternativeProposed:
    case NotificationType.BookingAlternativeUpdated:
      return { title: "Alternative booking time proposed", targetSection: "bookings" };
    case NotificationType.BookingAlternativeAccepted:
      return { title: "Alternative booking time accepted", targetSection: "bookings" };
    case NotificationType.BookingAlternativeDeclined:
      return { title: "Alternative booking time declined", targetSection: "bookings" };
    case NotificationType.BookingAlternativeExpired:
    case NotificationType.BookingExpired:
      return { title: "Booking proposal expired", targetSection: "bookings" };
    case NotificationType.BookingCancelledByClient:
    case NotificationType.BookingCancelledByCreator:
    case NotificationType.BookingCancelledMutual:
      return { title: "Booking request cancelled", targetSection: "bookings" };
    case NotificationType.IdeaApplicationReceived:
      return { title: "New idea collaboration application", targetSection: "ideas" };
    case NotificationType.IdeaApplicationAccepted:
      return { title: "Collaboration application accepted", targetSection: "ideas" };
    case NotificationType.IdeaApplicationRejected:
      return { title: "Collaboration application declined", targetSection: "ideas" };
    case NotificationType.IdeaInvitationReceived:
      return { title: "Idea collaboration invitation", targetSection: "ideas" };
    case NotificationType.IdeaInvitationAccepted:
      return { title: "Idea invitation accepted", targetSection: "ideas" };
    case NotificationType.IdeaInvitationDeclined:
      return { title: "Idea invitation declined", targetSection: "ideas" };
    case NotificationType.IdeaStatusChanged:
      return { title: "Idea stage updated", targetSection: "ideas" };
    case NotificationType.IdeaNewMessage:
      return { title: "New collaboration message", targetSection: "ideas" };
    case NotificationType.Like:
      return { title: "Someone appreciated your work", targetSection: "posts" };
    case NotificationType.Comment:
    case NotificationType.Reply:
      return { title: "New studio critique or comment", targetSection: "posts" };
    case NotificationType.Invitation:
    case NotificationType.InvitationAccepted:
    case NotificationType.Approval:
      return { title: "Project workspace update", targetSection: "projects" };
    default:
      return { title: "Studio activity update", targetSection: "projects" };
  }
}

/**
 * GET /api/dashboard
 * Single authoritative dashboard payload aggregating profile summary, projects,
 * services, unified bookings, posts, ideas counts, and timeline activity.
 */
export async function GET(_req: NextRequest) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return apiError("UNAUTHORIZED", "Authentication required to load dashboard", 401);
    }

    // Ensure expired 24-hour booking proposals transition cleanly before loading
    await syncExpiredProposalsForUser(authUser.id);

    const [
      dbUser,
      dbProjects,
      dbServices,
      dbBookings,
      dbPostsMeta,
      ownedIdeasCount,
      joinedIdeasCount,
      dbNotifications,
      dbUserActivities,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: authUser.id },
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          avatarUrl: true,
          bio: true,
          disciplines: true,
          socialLinks: true,
          timezone: true,
        },
      }),
      prisma.project.findMany({
        where: {
          OR: [
            { creatorId: authUser.id },
            {
              collaborators: {
                some: {
                  userId: authUser.id,
                  acceptedAt: { not: null },
                },
              },
            },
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
          projectTags: {
            include: { tag: true },
          },
          assets: {
            select: {
              id: true,
              fileName: true,
              fileSize: true,
              mimeType: true,
              storagePath: true,
              thumbnailPath: true,
              versionId: true,
              createdAt: true,
              version: {
                select: {
                  id: true,
                  status: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
          versions: {
            select: {
              id: true,
              status: true,
              versionNumber: true,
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
      }),
      prisma.creatorService.findMany({
        where: { creatorId: authUser.id },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              bio: true,
              timezone: true,
              disciplines: true,
            },
          },
        },
        orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
      }),
      prisma.booking.findMany({
        where: {
          OR: [{ creatorId: authUser.id }, { clientId: authUser.id }],
        },
        include: BOOKING_INCLUDE,
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      }),
      prisma.post.findMany({
        where: {
          creatorId: authUser.id,
          status: { in: ["Draft", "Published"] },
        },
        select: { id: true, title: true, status: true, createdAt: true, updatedAt: true },
        orderBy: [{ createdAt: "desc" }],
        take: 40,
      }),
      prisma.idea.count({ where: { ownerId: authUser.id } }),
      prisma.ideaParticipant.count({
        where: {
          userId: authUser.id,
          status: IdeaParticipantStatus.Active,
        },
      }),
      prisma.notification.findMany({
        where: { userId: authUser.id },
        include: {
          relatedUser: {
            select: { id: true, username: true, displayName: true },
          },
          relatedProject: {
            select: { id: true, title: true },
          },
          relatedBooking: {
            select: {
              id: true,
              service: { select: { title: true } },
            },
          },
          relatedIdea: {
            select: { id: true, title: true },
          },
          relatedPost: {
            select: { id: true, title: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.activity.findMany({
        where: { actorId: authUser.id },
        include: {
          project: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
    ]);

    const posts = (
      await Promise.all(
        dbPostsMeta.map((p) => fetchFullPostDetails(p.id, authUser.id))
      )
    ).filter((p): p is NonNullable<typeof p> => Boolean(p));

    const projects = await Promise.all(
      dbProjects.map(async (p) => {
        const hydrated = await hydrateProjectMediaForViewer(p, {
          isMember: true,
        });
        return mapDbProjectToProfileProject({
          ...hydrated,
          userRole:
            p.creatorId === authUser.id
              ? CollaboratorRole.Owner
              : CollaboratorRole.Collaborator,
        });
      })
    );

    const services = dbServices.map(serializeService);
    const bookings = dbBookings.map((b) => serializeBooking(b, authUser.id));

    // Build chronological studio activity feed
    const activityEntries: Array<{ sortMs: number; item: DashboardActivityItem }> = [];

    for (const notif of dbNotifications) {
      const actorName = notif.relatedUser?.displayName || authUser.displayName;
      const actorHandle = notif.relatedUser?.username || authUser.username;
      const category = mapNotificationTypeToCategory(notif.type);
      const { title, targetSection } = mapNotificationTitleAndTarget(notif.type);

      const contextSubject =
        notif.relatedBooking?.service?.title ||
        notif.relatedIdea?.title ||
        notif.relatedProject?.title ||
        notif.relatedPost?.title ||
        "your studio workspace";

      activityEntries.push({
        sortMs: notif.createdAt.getTime(),
        item: {
          id: `notif-${notif.id}`,
          category,
          title,
          description: `${actorName} interacted with '${contextSubject}'.`,
          timestamp: formatRelativeTime(notif.createdAt),
          actorName,
          actorHandle,
          actorInitials: initialsFromName(actorName),
          actorTone: "#203B35",
          actorAccent: "#C8BDE0",
          targetSection,
          unread: !notif.isRead,
        },
      });
    }

    for (const act of dbUserActivities) {
      activityEntries.push({
        sortMs: act.createdAt.getTime(),
        item: {
          id: `act-${act.id}`,
          category: "project",
          title:
            act.type === ActivityType.VersionPublished ||
            act.type === ActivityType.VersionFinalized
              ? "Project version updated"
              : act.type === ActivityType.PortfolioPublished
              ? "Portfolio published"
              : "Project published",
          description: `Updated '${act.project.title}' in your personal atelier.`,
          timestamp: formatRelativeTime(act.createdAt),
          actorName: authUser.displayName,
          actorHandle: authUser.username,
          actorInitials: initialsFromName(authUser.displayName),
          actorTone: "#203B35",
          actorAccent: "#9DB5A5",
          targetSection: "projects",
          unread: false,
        },
      });
    }

    // Add recent bookings/services/posts/projects context entries
    for (const bkg of dbBookings.slice(0, 8)) {
      const latestNegotiation =
        bkg.negotiationEntries && bkg.negotiationEntries.length > 0
          ? bkg.negotiationEntries[bkg.negotiationEntries.length - 1]
          : null;
      const isIncoming = bkg.creatorId === authUser.id;
      const counterpartyName = isIncoming
        ? bkg.clientName || bkg.client.displayName
        : bkg.creator.displayName;
      const counterpartyHandle = isIncoming
        ? bkg.client.username
        : bkg.creator.username;

      activityEntries.push({
        sortMs: bkg.updatedAt.getTime(),
        item: {
          id: `bkg-act-${bkg.id}`,
          category: "booking",
          title: isIncoming
            ? `Incoming booking · ${bkg.service.title}`
            : `Booking request · ${bkg.service.title}`,
          description: latestNegotiation
            ? `${latestNegotiation.actorRole === BookingActor.Creator ? "Creator" : "Client"}: ${latestNegotiation.action.replace(/_/g, " ")} (${latestNegotiation.proposedDate} · ${latestNegotiation.proposedSlot})`
            : `Status: ${bkg.status} · Scheduled for ${bkg.scheduledDateLabel || formatRelativeTime(bkg.requestedStartsAt)} with ${counterpartyName}.`,
          timestamp: formatRelativeTime(bkg.updatedAt),
          actorName: counterpartyName,
          actorHandle: counterpartyHandle,
          actorInitials: initialsFromName(counterpartyName),
          actorTone: "#203B35",
          actorAccent: "#E5A93C",
          targetSection: "bookings",
          unread: false,
        },
      });
    }

    for (const svc of dbServices.slice(0, 5)) {
      activityEntries.push({
        sortMs: svc.updatedAt.getTime(),
        item: {
          id: `svc-act-${svc.id}`,
          category: "service",
          title: svc.isActive ? "Service published" : "Service saved as draft",
          description: `'${svc.title}' (${svc.category || "Studio"}) is ${svc.isActive ? "open for client requests" : "in draft"}.`,
          timestamp: formatRelativeTime(svc.updatedAt),
          actorName: authUser.displayName,
          actorHandle: authUser.username,
          actorInitials: initialsFromName(authUser.displayName),
          actorTone: "#203B35",
          actorAccent: "#9DB5A5",
          targetSection: "services",
          unread: false,
        },
      });
    }

    for (const post of dbPostsMeta.slice(0, 5)) {
      activityEntries.push({
        sortMs: post.updatedAt.getTime(),
        item: {
          id: `post-act-${post.id}`,
          category: "post",
          title: post.status === "Draft" ? "Studio draft saved" : "Post published",
          description: `'${post.title || "Untitled update"}' (${post.status}).`,
          timestamp: formatRelativeTime(post.updatedAt),
          actorName: authUser.displayName,
          actorHandle: authUser.username,
          actorInitials: initialsFromName(authUser.displayName),
          actorTone: "#203B35",
          actorAccent: "#C8BDE0",
          targetSection: "posts",
          unread: false,
        },
      });
    }

    activityEntries.sort((a, b) => b.sortMs - a.sortMs);
    const seenIds = new Set<string>();
    const activity: DashboardActivityItem[] = [];
    for (const entry of activityEntries) {
      if (!seenIds.has(entry.item.id)) {
        seenIds.add(entry.item.id);
        activity.push(entry.item);
      }
      if (activity.length >= 40) break;
    }

    const disciplines = Array.isArray(dbUser?.disciplines)
      ? (dbUser.disciplines as unknown[]).filter((d): d is string => typeof d === "string")
      : [];
    const socialLinks =
      dbUser?.socialLinks && typeof dbUser.socialLinks === "object"
        ? (dbUser.socialLinks as Record<string, any>)
        : {};

    const headline =
      dbUser?.bio?.split(/\n/)[0]?.slice(0, 100) ||
      (disciplines.length > 0 ? disciplines.join(" · ") : "CreativeSpace Atelier");
    const location =
      typeof socialLinks.location === "string"
        ? socialLinks.location
        : dbUser?.timezone && dbUser.timezone !== "UTC"
        ? dbUser.timezone
        : "";

    const unreadNotificationsCount = dbNotifications.filter((n) => !n.isRead).length;

    return apiSuccess({
      user: {
        id: dbUser?.id || authUser.id,
        displayName: dbUser?.displayName || authUser.displayName,
        username: dbUser?.username || authUser.username,
        avatarUrl: dbUser?.avatarUrl ?? authUser.avatarUrl ?? null,
        headline,
        location,
        disciplines,
      },
      projects,
      services,
      bookings,
      posts,
      activity,
      unreadNotificationsCount,
      stats: {
        projectsCount: projects.length,
        servicesCount: services.length,
        publishedServicesCount: services.filter((s) => s.isPublished).length,
        bookingsCount: bookings.length,
        incomingBookingsCount: bookings.filter((b) => b.direction === "incoming").length,
        outgoingBookingsCount: bookings.filter((b) => b.direction === "outgoing").length,
        postsCount: posts.length,
        ideasCount: ownedIdeasCount + joinedIdeasCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/dashboard
 * Marks unread notifications for the authenticated user as read.
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required", 401);
    }

    const body = await req.json().catch(() => ({}));
    if (body?.action === "mark_activity_read") {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
    }

    return apiSuccess({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
