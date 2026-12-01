import type { FeedCommentItem, FeedPostKind } from "@/data/mockFeed";

/** Returns editorial badge classes aligned with post kind and post type styles. */
export function getFeedPostKindBadgeClass(kindOrType: string): string {
  switch (kindOrType) {
    case "WorkInProgress":
    case "Critique Request":
      return "bg-[#C8BDE0]/30 text-[#203B35] border-[#C8BDE0]/60";
    case "WorkShowcase":
    case "Milestone":
      return "bg-[#203B35] text-[#F6F3EB] border-[#203B35]";
    case "BehindTheScenes":
    case "Process Log":
      return "bg-[#9DB5A5]/25 text-[#203B35] border-[#9DB5A5]/50";
    case "ProjectUpdate":
    case "Project Update":
      return "bg-[#F6F3EB] text-[#203B35] border-[#203B35]/25";
    case "CollaborationCall":
      return "bg-amber-100/70 text-amber-900 border-amber-300";
    case "CreativeDiscussion":
      return "bg-sky-100/70 text-sky-900 border-sky-300";
    default:
      return "bg-[#EFECE2] text-[#203B35] border-[#203B35]/15";
  }
}

export function formatPostTypeLabel(rawType: string): string {
  switch (rawType) {
    case "WorkInProgress":
      return "Work in Progress";
    case "WorkShowcase":
      return "Work Showcase";
    case "BehindTheScenes":
      return "Behind the Scenes";
    case "ProjectUpdate":
      return "Project Update";
    case "CollaborationCall":
      return "Collaboration Call";
    case "CreativeDiscussion":
      return "Creative Discussion";
    default:
      return rawType;
  }
}

/** Counts top-level comments plus any nested replies on a post. */
export function countPostDiscussionEntries(comments: any[] = []): number {
  if (!comments) return 0;
  return comments.reduce(
    (total, comment) => total + 1 + (comment.replies ? comment.replies.length : 0),
    0
  );
}
