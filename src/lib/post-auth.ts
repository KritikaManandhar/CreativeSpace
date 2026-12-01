import { prisma } from "@/lib/prisma";
import { PostStatus, PostVisibility, InvitationStatus, IdeaParticipantStatus } from "@prisma/client";

export interface PostAccessTarget {
  id: string;
  creatorId: string;
  status: PostStatus;
  visibility: PostVisibility;
  projectId?: string | null;
  ideaId?: string | null;
}

export async function canViewPost(
  viewerId: string | null,
  post: PostAccessTarget
): Promise<{ allowed: boolean; reason?: string }> {
  // 1. Unpublished private drafts are strictly creator-only
  if (post.status === PostStatus.Draft) {
    if (viewerId && viewerId === post.creatorId) {
      return { allowed: true };
    }
    return { allowed: false, reason: "Drafts are accessible only to their creator" };
  }

  // 2. Creator always has access to their own posts
  if (viewerId && viewerId === post.creatorId) {
    return { allowed: true };
  }

  // 3. Private visibility posts
  if (post.visibility === PostVisibility.Private) {
    return { allowed: false, reason: "This post is private to the creator" };
  }

  // 4. Followers-only posts
  if (post.visibility === PostVisibility.FollowersOnly) {
    if (!viewerId) {
      return { allowed: false, reason: "This post is visible only to followers" };
    }
    const follow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: post.creatorId,
        },
      },
      select: { id: true },
    });
    if (follow) {
      return { allowed: true };
    }
    return { allowed: false, reason: "You must follow this creator to view this post" };
  }

  // 5. Collaborators-only posts
  if (post.visibility === PostVisibility.CollaboratorsOnly) {
    if (!viewerId) {
      return { allowed: false, reason: "This post is visible only to collaborators" };
    }
    if (post.projectId) {
      const collab = await prisma.projectCollaborator.findFirst({
        where: {
          projectId: post.projectId,
          userId: viewerId,
          status: InvitationStatus.Accepted,
        },
        select: { id: true },
      });
      if (collab) return { allowed: true };
    }
    if (post.ideaId) {
      const participant = await prisma.ideaParticipant.findFirst({
        where: {
          ideaId: post.ideaId,
          userId: viewerId,
          status: IdeaParticipantStatus.Active,
        },
        select: { id: true },
      });
      if (participant) return { allowed: true };
    }
    return { allowed: false, reason: "You must be an active collaborator to view this post" };
  }

  // 6. Public posts
  return { allowed: true };
}

export function canModifyPost(
  viewerId: string | null,
  post: { creatorId: string }
): boolean {
  return Boolean(viewerId && viewerId === post.creatorId);
}

export function canDeleteComment(
  viewerId: string | null,
  comment: { authorId: string },
  post: { creatorId: string }
): boolean {
  if (!viewerId) return false;
  return viewerId === comment.authorId || viewerId === post.creatorId;
}
