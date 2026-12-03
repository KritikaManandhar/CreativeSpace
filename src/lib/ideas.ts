import { prisma } from "@/lib/prisma";
import {
  IdeaStatus,
  IdeaActivityAction,
  NotificationType,
  IdeaParticipantStatus,
} from "@prisma/client";

export function isAllowedStatusTransition(
  current: IdeaStatus,
  next: IdeaStatus
): boolean {
  if (current === next) return true;

  switch (current) {
    case IdeaStatus.Draft:
      // Draft can only be published to Recruiting (or archived if owner chooses)
      return next === IdeaStatus.Recruiting || next === IdeaStatus.Archived;

    case IdeaStatus.Recruiting:
      // Recruiting can move to InProgress or be Archived directly
      return next === IdeaStatus.InProgress || next === IdeaStatus.Archived;

    case IdeaStatus.InProgress:
      // InProgress can move to Recruiting (IDEA-007), Completed, or Archived (IDEA-005)
      return (
        next === IdeaStatus.Recruiting ||
        next === IdeaStatus.Completed ||
        next === IdeaStatus.Archived
      );

    case IdeaStatus.Completed:
      // Completed can be reopened to InProgress (IDEA-006) or Archived
      return next === IdeaStatus.InProgress || next === IdeaStatus.Archived;

    case IdeaStatus.Archived:
      // Archived can be reopened to InProgress (IDEA-006)
      return next === IdeaStatus.InProgress;

    default:
      return false;
  }
}

/**
 * Checks whether a user has read access to an Idea under DEC-018 / IDEA-009:
 * - Draft: private; accessible only to the owner.
 * - Archived: not publicly discoverable; accessible only to the owner and active accepted collaborators.
 * - Recruiting, InProgress, Completed: publicly viewable.
 */
export function canUserViewIdea(
  idea: { ownerId: string; status: IdeaStatus },
  userId?: string | null,
  isActiveParticipant = false
): boolean {
  if (idea.status === IdeaStatus.Draft) {
    return !!userId && idea.ownerId === userId;
  }
  if (idea.status === IdeaStatus.Archived) {
    return !!userId && (idea.ownerId === userId || isActiveParticipant);
  }
  return true;
}

/**
 * Checks whether a user can access the Idea group conversation.
 * Exclusively the Idea Owner and active accepted participants (IDEA-004).
 * Pending applicants and pending invitees do NOT have access.
 */
export async function canUserAccessIdeaMessaging(
  ideaId: string,
  userId: string
): Promise<{ canAccess: boolean; isOwner: boolean; isParticipant: boolean; ideaStatus?: IdeaStatus }> {
  const idea = await prisma.idea.findUnique({
    where: { id: ideaId },
    select: {
      ownerId: true,
      status: true,
      participants: {
        where: {
          userId,
          status: IdeaParticipantStatus.Active,
        },
        select: { id: true },
      },
    },
  });

  if (!idea) {
    return { canAccess: false, isOwner: false, isParticipant: false };
  }

  const isOwner = idea.ownerId === userId;
  const isParticipant = idea.participants.length > 0;
  const canAccess = isOwner || isParticipant;

  return {
    canAccess,
    isOwner,
    isParticipant,
    ideaStatus: idea.status,
  };
}

/**
 * Checks if new messages can be posted.
 * Messaging is read-only when Completed or Archived.
 */
export function isMessagingReadOnly(status: IdeaStatus): boolean {
  return status === IdeaStatus.Completed || status === IdeaStatus.Archived;
}

/**
 * Logs an activity milestone for an Idea.
 */
export async function logIdeaActivity(
  ideaId: string,
  actorId: string,
  actionType: IdeaActivityAction,
  details: Record<string, any> = {}
) {
  try {
    return await prisma.ideaActivityLog.create({
      data: {
        ideaId,
        actorId,
        actionType,
        details,
      },
    });
  } catch (err) {
    console.error("Failed to log idea activity:", err);
    return null;
  }
}

/**
 * Creates an in-app notification related to an Idea.
 */
export async function notifyIdeaUser({
  recipientId,
  actorId,
  ideaId,
  type,
}: {
  recipientId: string;
  actorId?: string;
  ideaId: string;
  type: NotificationType;
}) {
  try {
    if (recipientId === actorId) return null; // Do not self-notify
    return await prisma.notification.create({
      data: {
        userId: recipientId,
        relatedUserId: actorId ?? null,
        relatedIdeaId: ideaId,
        type,
      },
    });
  } catch (err) {
    console.error("Failed to create idea notification:", err);
    return null;
  }
}
