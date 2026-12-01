"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  Check,
  CornerDownRight,
  GitBranch,
  Heart,
  MessageCircle,
  Send,
  Share2,
  UserCheck,
  UserPlus,
  BarChart2,
  Sparkles,
  ExternalLink,
  MessageSquare,
  Users,
} from "lucide-react";
import type { FeedCreatorSummary, FeedPostItem } from "@/data/mockFeed";
import { sanitizePreviewImageUrl } from "@/data/mockProfiles";
import { FeedAvatar } from "@/components/feed/FeedAvatar";
import {
  countPostDiscussionEntries,
  getFeedPostKindBadgeClass,
  formatPostTypeLabel,
} from "@/components/feed/feedStyles";
import { PostPollCard } from "@/components/feed/PostPollCard";
import { PostVersionsViewer } from "@/components/feed/PostVersionsViewer";
import type { PostPollItem, PostVersionItem } from "@/lib/features/posts";

export interface FeedPostCardProps {
  post: any;
  author: FeedCreatorSummary;
  isLiked: boolean;
  isBookmarked: boolean;
  isFollowingAuthor: boolean;
  isHighlighted?: boolean;
  priorityMedia?: boolean;
  likedCommentIds?: Record<string, boolean>;
  onToggleLike: (postId: string) => void;
  onToggleBookmark: (postId: string) => void;
  onToggleFollow: (username: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    versionId?: string,
    isFeedback?: boolean
  ) => void;
  onAddReply: (postId: string, commentId: string, content: string) => void;
  onToggleCommentLike?: (commentId: string) => void;
  onVotePoll?: (postId: string, optionId: string) => void;
  onSelectTag?: (tag: string) => void;
  onSelectDiscipline?: (discipline: any) => void;
}

export function FeedPostCard({
  post,
  author,
  isLiked,
  isBookmarked,
  isFollowingAuthor,
  isHighlighted = false,
  priorityMedia = false,
  likedCommentIds = {},
  onToggleLike,
  onToggleBookmark,
  onToggleFollow,
  onAddComment,
  onAddReply,
  onToggleCommentLike,
  onVotePoll,
  onSelectTag,
  onSelectDiscipline,
}: FeedPostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [isFeedbackMode, setIsFeedbackMode] = useState(Boolean(post.feedbackRequested));
  const [selectedVersionForComment, setSelectedVersionForComment] = useState<string>("");
  const [activeReplyTargetId, setActiveReplyTargetId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sharedRecently, setSharedRecently] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(
    post.versions && post.versions.length > 0 ? post.versions[0].id : null
  );

  const displayPostType = post.type || post.kind || "WorkInProgress";
  const postCategory = post.category || post.discipline || "General";
  const postDescription = post.description || post.content || "";

  // Media
  const primaryMediaUrl =
    post.media && post.media.length > 0
      ? post.media[0].fileUrl
      : post.imageUrl || null;

  const safeImageUrl = !mediaFailed ? sanitizePreviewImageUrl(primaryMediaUrl) : null;
  const isLocalStaticAsset = Boolean(safeImageUrl && safeImageUrl.startsWith("/images/"));
  const displayLikes = (post.likeCount ?? 0) + (isLiked && !post.isLiked ? 1 : 0);
  const discussionCount = countPostDiscussionEntries(post.comments || []);

  useEffect(() => {
    setMediaFailed(false);
  }, [primaryMediaUrl]);

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commentDraft.trim();
    if (!cleaned) return;
    onAddComment(
      post.id,
      cleaned,
      selectedVersionForComment || undefined,
      isFeedbackMode
    );
    setCommentDraft("");
    setCommentsOpen(true);
  };

  const handleSubmitReply = (commentId: string) => {
    const cleaned = (replyDrafts[commentId] || "").trim();
    if (!cleaned) return;
    onAddReply(post.id, commentId, cleaned);
    setReplyDrafts((prev) => ({ ...prev, [commentId]: "" }));
    setActiveReplyTargetId(null);
  };

  const handleShare = async () => {
    const sharePath =
      typeof window !== "undefined"
        ? `${window.location.origin}/posts/${post.id}`
        : `/posts/${post.id}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(sharePath);
      }
    } catch {
      // Ignored
    }
    setSharedRecently(true);
    window.setTimeout(() => setSharedRecently(false), 2000);
  };

  return (
    <article
      id={`feed-post-${post.id}`}
      className={`group rounded-[22px] border bg-[#FAF8F3] p-5 sm:p-6 transition-all duration-300 ${
        isHighlighted
          ? "border-[#203B35] ring-2 ring-[#9DB5A5]/55 shadow-[0_22px_52px_-24px_rgba(32,59,53,0.3)]"
          : "border-[#203B35]/14 hover:border-[#203B35]/30 hover:shadow-[0_20px_46px_-24px_rgba(32,59,53,0.2)]"
      }`}
    >
      {/* Top Row: Creator Identity + Post Metadata */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/profile/${encodeURIComponent(author.username)}`}
            aria-label={`Open ${author.displayName}'s profile`}
            className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/50"
          >
            <FeedAvatar
              avatarUrl={author.avatarUrl}
              initials={author.initials}
              tone={author.avatarTone}
              accent={author.avatarAccent}
              name={author.displayName}
              size="md"
            />
          </Link>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Link
                href={`/profile/${encodeURIComponent(author.username)}`}
                className="text-[14.5px] font-semibold text-[#203B35] hover:underline underline-offset-4 decoration-[#9DB5A5] truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 rounded"
              >
                {author.displayName}
              </Link>
              <Link
                href={`/profile/${encodeURIComponent(author.username)}`}
                className="font-mono text-[11.5px] text-[#5D635F] hover:text-[#203B35] transition-colors truncate"
              >
                @{author.username}
              </Link>
              <span className="hidden sm:inline text-[#9DB5A5]" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-[#5D635F]">
                {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : "Recently"}
              </span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#5D635F]">
              <span className="truncate max-w-[260px]">{author.headline}</span>
            </div>
          </div>
        </div>

        {/* Post Type & Category & Follow Action */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getFeedPostKindBadgeClass(
              displayPostType
            )}`}
          >
            {formatPostTypeLabel(displayPostType)}
          </span>

          <button
            type="button"
            onClick={() => onSelectDiscipline?.(postCategory)}
            className="inline-flex items-center rounded-full border border-[#203B35]/12 bg-[#F6F3EB] px-2.5 py-0.5 text-[11px] font-medium text-[#203B35] hover:border-[#203B35]/35 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
          >
            {postCategory}
          </button>

          <button
            type="button"
            onClick={() => onToggleFollow(author.username)}
            aria-pressed={isFollowingAuthor}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
              isFollowingAuthor
                ? "bg-[#EFECE2] text-[#203B35] border border-[#203B35]/15"
                : "border border-[#203B35]/20 bg-transparent text-[#203B35] hover:bg-[#203B35] hover:text-[#F6F3EB]"
            }`}
          >
            {isFollowingAuthor ? (
              <>
                <UserCheck className="h-3 w-3 text-[#4E9F76]" />
                <span>Following</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3 w-3" />
                <span>Follow</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Linked Project Reference */}
      {(post.project || post.projectRef) && (
        <div className="mt-3.5">
          <Link
            href={
              post.project?.id
                ? `/projects/${post.project.id}`
                : `/profile/${encodeURIComponent(author.username)}`
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/12 bg-[#F6F3EB] px-3 py-1 font-mono text-[11px] text-[#203B35] hover:border-[#203B35]/30 transition-colors"
          >
            <GitBranch className="h-3 w-3 text-[#9DB5A5]" />
            <span className="truncate max-w-[260px] sm:max-w-[380px]">
              {post.project?.title || post.projectRef?.title}
              {post.project?.status ? ` · ${post.project.status}` : ""}
            </span>
            <ExternalLink className="h-2.5 w-2.5 text-[#5D635F]" />
          </Link>
        </div>
      )}

      {/* Linked Idea Reference */}
      {post.idea && (
        <div className="mt-2">
          <Link
            href={`/ideas/${post.idea.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50 px-3 py-1 font-mono text-[11px] text-amber-900 hover:border-amber-400 transition-colors"
          >
            <Sparkles className="h-3 w-3 text-amber-600" />
            <span className="truncate max-w-[260px]">Idea: {post.idea.title}</span>
            <ExternalLink className="h-2.5 w-2.5 text-amber-700" />
          </Link>
        </div>
      )}

      {/* Body Copy */}
      <div className="mt-3.5 space-y-2.5">
        {post.title && (
          <Link href={`/posts/${post.id}`} className="block group/title">
            <h2 className="font-serif text-[1.45rem] sm:text-[1.72rem] font-normal leading-[1.16] tracking-[-0.015em] text-[#203B35] group-hover/title:underline decoration-[#9DB5A5]">
              {post.title}
            </h2>
          </Link>
        )}

        <p className="text-[14.5px] sm:text-[15px] leading-[1.72] text-[#282B2A]/90 whitespace-pre-line">
          {postDescription}
        </p>
      </div>

      {/* Feedback Requested Banner */}
      {post.feedbackRequested && (
        <div className="mt-3.5 rounded-xl border border-[#C8BDE0] bg-[#C8BDE0]/20 p-3.5 text-xs">
          <div className="flex items-center gap-2 text-[#203B35] font-semibold">
            <MessageSquare className="h-4 w-4 text-[#504E63]" />
            <span>Constructive Feedback Welcome</span>
          </div>
          <p className="mt-1 text-[#282B2A]/90 leading-relaxed">
            {post.feedbackPrompt ||
              "The creator is actively iterating on this work and welcomes suggestions, observations, or critiques."}
          </p>
        </div>
      )}

      {/* Collaboration Call Banner */}
      {displayPostType === "CollaborationCall" && (
        <div className="mt-3.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-semibold">
            <Users className="h-4 w-4 text-amber-700" />
            <span>Collaboration Opportunity</span>
          </div>
          {post.collaborationSkills && post.collaborationSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-amber-800">Skills needed:</span>
              {post.collaborationSkills.map((s: string, idx: number) => (
                <span
                  key={idx}
                  className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-amber-900 border border-amber-200"
                >
                  {s}
                </span>
              ))}
            </div>
          )}
          <div className="pt-1">
            <Link
              href={`/profile/${encodeURIComponent(author.username)}`}
              className="inline-flex items-center gap-1 rounded-full bg-[#203B35] text-[#F6F3EB] px-3 py-1 text-xs font-semibold hover:bg-[#203B35]/90 transition-colors"
            >
              <span>Connect with Creator</span>
            </Link>
          </div>
        </div>
      )}

      {/* Work Versions Comparison & Viewer */}
      {post.versions && post.versions.length > 1 && (
        <PostVersionsViewer
          versions={post.versions}
          selectedVersionId={activeVersionId}
          onSelectVersion={setActiveVersionId}
          postId={post.id}
        />
      )}

      {/* Community Poll Component */}
      {post.poll && (
        <PostPollCard
          poll={post.poll}
          postId={post.id}
          isCreator={post.creatorId === author.id}
          onVote={onVotePoll}
        />
      )}

      {/* Gallery-Framed Media Plate */}
      {safeImageUrl && (
        <div className="mt-4 rounded-[18px] border border-[#203B35]/14 bg-[#F6F3EB]/90 p-2 sm:p-2.5 shadow-[inset_0_1px_4px_rgba(32,59,53,0.05)]">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[12px] bg-[#EFECE2]">
            {isLocalStaticAsset ? (
              <Image
                src={safeImageUrl}
                alt={post.title || `${author.displayName}'s creative work`}
                fill
                priority={priorityMedia}
                sizes="(max-width: 1024px) 94vw, 760px"
                onError={() => setMediaFailed(true)}
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.018]"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={safeImageUrl}
                alt={post.title || `${author.displayName}'s creative work`}
                onError={() => setMediaFailed(true)}
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.018]"
              />
            )}
          </div>
          {post.media && post.media.length > 1 && (
            <div className="pt-2 px-1.5 flex items-center justify-between text-[11px] text-[#5D635F] font-mono">
              <span>{post.media.length} media files attached</span>
              <Link href={`/posts/${post.id}`} className="hover:underline text-[#203B35]">
                View gallery →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Tags */}
      {post.tags && post.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {post.tags.map((tag: string) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag?.(tag)}
              className="rounded-md bg-[#EFECE2]/85 px-2.5 py-0.5 font-mono text-[10.5px] text-[#5D635F] hover:bg-[#9DB5A5]/25 hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Post Actions Footer */}
      <div className="mt-4 pt-3.5 border-t border-[#203B35]/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-pressed={isLiked}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
              isLiked
                ? "bg-[#203B35]/10 text-[#203B35] font-medium"
                : "text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                isLiked ? "fill-[#203B35] text-[#203B35] scale-110" : ""
              }`}
            />
            <span className="tabular-nums">{displayLikes}</span>
            <span className="hidden sm:inline text-[12px]">Appreciate</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsOpen((prev) => !prev)}
            aria-expanded={commentsOpen}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
              commentsOpen
                ? "bg-[#EFECE2] text-[#203B35] font-medium"
                : "text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span className="tabular-nums">{discussionCount}</span>
            <span>{discussionCount === 1 ? "Discussion" : "Discussions"}</span>
          </button>

          <Link
            href={`/posts/${post.id}`}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
          >
            <span>Full Post</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post link"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
          >
            {sharedRecently ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#4E9F76]" />
                <span className="font-medium text-[#203B35]">Link copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(post.id)}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark post"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
              isBookmarked
                ? "bg-[#203B35] text-[#F6F3EB]"
                : "text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`} />
          </button>
        </div>
      </div>

      {/* Expandable Comments & Discussion Section */}
      <AnimatePresence initial={false}>
        {commentsOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-[#203B35]/10 mt-3.5 pt-4 space-y-3.5"
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-[#5D635F]">
              <span className="uppercase tracking-[0.14em]">Community Discussion & Feedback</span>
              <span>{discussionCount} entries</span>
            </div>

            {post.comments && post.comments.length > 0 ? (
              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {post.comments.map((comment: any) => (
                  <div
                    key={comment.id}
                    className={`rounded-xl border p-3 text-xs space-y-2 ${
                      comment.isFeedback
                        ? "border-[#C8BDE0] bg-[#C8BDE0]/15"
                        : "border-[#203B35]/10 bg-white/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-medium text-[#203B35]">
                        <span>{comment.author?.displayName || comment.authorName}</span>
                        {comment.isFeedback && (
                          <span className="rounded-full bg-[#C8BDE0] text-[#203B35] px-1.5 py-0.2 text-[10px] font-bold">
                            Feedback
                          </span>
                        )}
                        {comment.version && (
                          <span className="rounded-full bg-[#EFECE2] text-[#203B35] border border-[#203B35]/10 px-1.5 py-0.2 text-[10px] font-mono">
                            {comment.version.label || `v${comment.version.versionNumber}`}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[#5D635F] font-mono">
                        {comment.createdAt ? new Date(comment.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>

                    <p className="text-[#282B2A] leading-relaxed">{comment.content}</p>

                    {/* Replies */}
                    {comment.replies && comment.replies.length > 0 && (
                      <div className="pl-3 border-l-2 border-[#203B35]/15 space-y-2 mt-2">
                        {comment.replies.map((reply: any) => (
                          <div key={reply.id} className="text-[11px] bg-[#FAF8F3] p-2.5 rounded-xl border border-[#203B35]/10">
                            <div className="flex items-center justify-between text-[#203B35] font-semibold mb-1">
                              <span>{reply.author?.displayName || reply.authorName}</span>
                              <span className="text-[9px] text-[#5D635F] font-mono">
                                {reply.createdAt ? new Date(reply.createdAt).toLocaleDateString() : ""}
                              </span>
                            </div>
                            <p className="text-[#282B2A]">{reply.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Reply button */}
                    <div className="pt-1 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReplyTargetId(
                            activeReplyTargetId === comment.id ? null : comment.id
                          )
                        }
                        className="text-[11px] text-[#203B35] font-medium hover:underline flex items-center gap-1"
                      >
                        <CornerDownRight className="h-3 w-3" />
                        <span>Reply</span>
                      </button>
                    </div>

                    {/* Reply draft input */}
                    {activeReplyTargetId === comment.id && (
                      <div className="pt-2 flex items-center gap-2">
                        <input
                          type="text"
                          value={replyDrafts[comment.id] || ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [comment.id]: e.target.value,
                            }))
                          }
                          placeholder="Write a reply..."
                          className="flex-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitReply(comment.id)}
                          className="rounded-full bg-[#203B35] text-[#F6F3EB] hover:bg-[#162A26] px-3.5 py-1.5 text-xs font-medium"
                        >
                          Send
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5D635F] italic py-2">
                No comments yet. Start the creative discussion or offer feedback below!
              </p>
            )}

            {/* Comment composer form */}
            <form onSubmit={handleSubmitComment} className="space-y-2 pt-2 border-t border-[#203B35]/10">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer text-[#203B35] font-medium">
                  <input
                    type="checkbox"
                    checked={isFeedbackMode}
                    onChange={(e) => setIsFeedbackMode(e.target.checked)}
                    className="rounded border-[#203B35]/30 text-[#203B35]"
                  />
                  <span>Mark as Constructive Feedback</span>
                </label>

                {post.versions && post.versions.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#5D635F] text-[11px]">Regarding Version:</span>
                    <select
                      value={selectedVersionForComment}
                      onChange={(e) => setSelectedVersionForComment(e.target.value)}
                      className="rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                    >
                      <option value="">General Post</option>
                      {post.versions.map((v: any) => (
                        <option key={v.id} value={v.id}>
                          {v.label || `v${v.versionNumber}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder={
                    isFeedbackMode
                      ? "Offer thoughtful, constructive creative feedback..."
                      : "Write a comment or join the discussion..."
                  }
                  className="flex-1 rounded-xl border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none focus:ring-2 focus:ring-[#203B35]/30"
                />
                <button
                  type="submit"
                  disabled={!commentDraft.trim()}
                  className="rounded-xl bg-[#203B35] text-[#F6F3EB] px-3.5 py-2 text-xs font-semibold hover:bg-[#203B35]/90 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="h-3 w-3" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}
