"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  Check,
  CornerDownRight,
  ExternalLink,
  Eye,
  GitBranch,
  Heart,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Layers,
  CheckCircle,
} from "lucide-react";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { FeedAvatar } from "@/components/feed/FeedAvatar";
import { PostPollCard } from "@/components/feed/PostPollCard";
import { PostVersionsViewer } from "@/components/feed/PostVersionsViewer";
import {
  formatPostTypeLabel,
  getFeedPostKindBadgeClass,
} from "@/components/feed/feedStyles";
import type { PostDetailItem } from "@/lib/features/posts";
import {
  togglePostLike,
  togglePostBookmark,
  votePostPoll,
  createPostComment,
  convertPostToProject,
} from "@/lib/features/posts";

interface PostDetailClientProps {
  initialPost: PostDetailItem;
  currentUserId: string | null;
}

export function PostDetailClient({
  initialPost,
  currentUserId,
}: PostDetailClientProps) {
  const router = useRouter();
  const [post, setPost] = useState<PostDetailItem>(initialPost);
  const [isLiked, setIsLiked] = useState(post.isLiked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [isBookmarked, setIsBookmarked] = useState(post.isBookmarked);
  const [bookmarkCount, setBookmarkCount] = useState(post.bookmarkCount);
  const [sharedRecently, setSharedRecently] = useState(false);

  // Versions
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    post.versions.length > 0 ? post.versions[0].id : null
  );

  // Comments
  const [comments, setComments] = useState<any[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [isFeedbackMode, setIsFeedbackMode] = useState(post.feedbackRequested);
  const [selectedVersionForComment, setSelectedVersionForComment] = useState("");
  const [activeReplyTargetId, setActiveReplyTargetId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Convert to Project Modal
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [convertAction, setConvertAction] = useState<"new_project" | "link_existing">("new_project");
  const [projectTitle, setProjectTitle] = useState(post.title);
  const [projectCategory, setProjectCategory] = useState(post.category || "Design & Art");
  const [existingProjectId, setExistingProjectId] = useState("");
  const [isConverting, setIsConverting] = useState(false);
  const [convertSuccess, setConvertSuccess] = useState<string | null>(null);

  const isOwner = Boolean(currentUserId && currentUserId === post.creatorId);

  // Fetch comments on mount
  React.useEffect(() => {
    async function loadComments() {
      try {
        setIsLoadingComments(true);
        const res = await fetch(`/api/posts/${post.id}/comments`);
        const json = await res.json();
        if (json.data?.comments) {
          setComments(json.data.comments);
        }
      } catch (err) {
        console.error("Failed to load comments", err);
      } finally {
        setIsLoadingComments(false);
      }
    }
    loadComments();
  }, [post.id]);

  const handleToggleLike = async () => {
    if (!currentUserId) {
      router.push(`/login?callbackUrl=/posts/${post.id}`);
      return;
    }
    const nextState = !isLiked;
    setIsLiked(nextState);
    setLikeCount((prev) => prev + (nextState ? 1 : -1));
    try {
      const res = await togglePostLike(post.id);
      setIsLiked(res.liked);
      setLikeCount(res.likeCount);
    } catch {
      setIsLiked(!nextState);
      setLikeCount((prev) => prev + (nextState ? -1 : 1));
    }
  };

  const handleToggleBookmark = async () => {
    if (!currentUserId) {
      router.push(`/login?callbackUrl=/posts/${post.id}`);
      return;
    }
    const nextState = !isBookmarked;
    setIsBookmarked(nextState);
    setBookmarkCount((prev) => prev + (nextState ? 1 : -1));
    try {
      const res = await togglePostBookmark(post.id);
      setIsBookmarked(res.bookmarked);
      setBookmarkCount(res.bookmarkCount);
    } catch {
      setIsBookmarked(!nextState);
      setBookmarkCount((prev) => prev + (nextState ? -1 : 1));
    }
  };

  const handleVotePoll = async (_postId: string, optionId: string) => {
    if (!currentUserId) {
      router.push(`/login?callbackUrl=/posts/${post.id}`);
      return;
    }
    const res = await votePostPoll(post.id, optionId);
    setPost((prev) => ({
      ...prev,
      poll: res.poll,
    }));
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      router.push(`/login?callbackUrl=/posts/${post.id}`);
      return;
    }
    const text = commentDraft.trim();
    if (!text) return;

    try {
      setCommentError(null);
      const newComment = await createPostComment(post.id, {
        content: text,
        versionId: selectedVersionForComment || undefined,
        isFeedback: isFeedbackMode,
      });
      setComments((prev) => [...prev, newComment]);
      setCommentDraft("");
      setPost((prev) => ({ ...prev, commentCount: prev.commentCount + 1 }));
    } catch (err: any) {
      setCommentError(err.message || "Failed to post comment");
    }
  };

  const handleAddReply = async (commentId: string) => {
    if (!currentUserId) {
      router.push(`/login?callbackUrl=/posts/${post.id}`);
      return;
    }
    const text = (replyDrafts[commentId] || "").trim();
    if (!text) return;

    try {
      const reply = await createPostComment(post.id, {
        content: text,
        isFeedback: false,
        parentId: commentId,
      });
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, replies: [...(c.replies || []), reply] }
            : c
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [commentId]: "" }));
      setActiveReplyTargetId(null);
      setPost((prev) => ({ ...prev, commentCount: prev.commentCount + 1 }));
    } catch (err: any) {
      alert(err.message || "Failed to post reply");
    }
  };

  const handleShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
      }
    } catch {
      // Ignored
    }
    setSharedRecently(true);
    window.setTimeout(() => setSharedRecently(false), 2000);
  };

  const handleConvertToProject = async () => {
    try {
      setIsConverting(true);
      const res = await convertPostToProject(post.id, {
        action: convertAction,
        title: projectTitle,
        category: projectCategory,
        existingProjectId: convertAction === "link_existing" ? existingProjectId : undefined,
      });
      setConvertSuccess("Successfully converted finalized work to Showcase Project!");
      setTimeout(() => {
        router.push(`/projects/${res.projectId}`);
      }, 1500);
    } catch (err: any) {
      alert(err.message || "Conversion failed");
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F3EB] text-[#282B2A] antialiased">
      <AuthenticatedNavbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Back navigation */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/feed"
            className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/15 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Community Feed</span>
          </Link>

          {isOwner && (
            <button
              type="button"
              onClick={() => setConvertModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#203B35] hover:text-white transition-all shadow-sm"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Convert to Showcase Project</span>
            </button>
          )}
        </div>

        {/* Main Post Card */}
        <article className="rounded-[26px] border border-[#203B35]/15 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_20px_50px_-24px_rgba(32,59,53,0.18)] space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#203B35]/10">
            <div className="flex items-center gap-3.5">
              <Link href={`/profile/${encodeURIComponent(post.creator.username)}`}>
                <FeedAvatar
                  avatarUrl={post.creator.avatarUrl}
                  initials={post.creator.username.slice(0, 2).toUpperCase()}
                  tone="#203B35"
                  accent="#9DB5A5"
                  name={post.creator.displayName}
                  size="md"
                />
              </Link>
              <div>
                <Link
                  href={`/profile/${encodeURIComponent(post.creator.username)}`}
                  className="font-semibold text-base text-[#203B35] hover:underline"
                >
                  {post.creator.displayName}
                </Link>
                <div className="flex items-center gap-2 text-xs text-[#5D635F] font-mono">
                  <span>@{post.creator.username}</span>
                  <span>·</span>
                  <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                  <span>·</span>
                  <span className="capitalize">{post.visibility.toLowerCase()}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${getFeedPostKindBadgeClass(
                  post.type
                )}`}
              >
                {formatPostTypeLabel(post.type)}
              </span>
              {post.category && (
                <span className="rounded-full border border-[#203B35]/15 bg-white px-3 py-1 text-xs font-medium text-[#203B35]">
                  {post.category}
                </span>
              )}
            </div>
          </div>

          {/* Title & Description */}
          <div className="space-y-3">
            <h1 className="font-serif text-2xl sm:text-3xl text-[#203B35] leading-tight">
              {post.title}
            </h1>
            {post.description && (
              <p className="text-stone-800 leading-relaxed text-sm sm:text-base whitespace-pre-line">
                {post.description}
              </p>
            )}
          </div>

          {/* Connected Project Link */}
          {post.project && (
            <div className="rounded-xl border border-[#203B35]/15 bg-white p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#203B35]" />
                <span className="text-xs font-medium text-[#203B35]">
                  Linked Project: <strong className="font-semibold">{post.project.title}</strong> ({post.project.status})
                </span>
              </div>
              <Link
                href={`/projects/${post.project.id}`}
                className="text-xs font-semibold text-[#203B35] hover:underline flex items-center gap-1"
              >
                <span>View Project</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          )}

          {/* Feedback Banner */}
          {post.feedbackRequested && (
            <div className="rounded-2xl border border-[#C8BDE0] bg-[#C8BDE0]/25 p-4 text-xs space-y-1">
              <div className="flex items-center gap-2 font-semibold text-[#203B35]">
                <MessageSquare className="h-4 w-4 text-[#504E63]" />
                <span>Constructive Feedback Requested</span>
              </div>
              <p className="text-stone-800 text-xs sm:text-sm">
                {post.feedbackPrompt || "Creator is looking for feedback and suggestions on this work."}
              </p>
            </div>
          )}

          {/* Collaboration Call Banner */}
          {post.type === "CollaborationCall" && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs sm:text-sm">
                <Users className="h-4 w-4 text-amber-700" />
                <span>Collaboration Call</span>
              </div>
              {post.collaborationSkills && post.collaborationSkills.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-amber-800">Skills Needed:</span>
                  {post.collaborationSkills.map((s, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs text-amber-900 border border-amber-200"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
              <div className="pt-2">
                <Link
                  href={`/profile/${encodeURIComponent(post.creator.username)}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] text-white px-4 py-1.5 text-xs font-semibold hover:bg-[#203B35]/90 transition-colors"
                >
                  <span>Connect to Collaborate</span>
                </Link>
              </div>
            </div>
          )}

          {/* Media Plates / Gallery */}
          {post.media && post.media.length > 0 && (
            <div className="space-y-3">
              <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#203B35]/15 bg-stone-100">
                <Image
                  src={post.media[0].fileUrl}
                  alt={post.title}
                  fill
                  className="object-cover"
                />
              </div>

              {post.media.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {post.media.slice(1).map((m) => (
                    <div key={m.id} className="relative aspect-video rounded-xl overflow-hidden border border-stone-200 bg-stone-50">
                      <Image src={m.fileUrl} alt={m.fileName} fill className="object-cover" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Work Versions Comparison */}
          {post.versions && post.versions.length > 0 && (
            <PostVersionsViewer
              versions={post.versions}
              selectedVersionId={selectedVersionId}
              onSelectVersion={setSelectedVersionId}
              postId={post.id}
            />
          )}

          {/* Community Poll */}
          {post.poll && (
            <PostPollCard
              poll={post.poll}
              postId={post.id}
              isCreator={isOwner}
              onVote={handleVotePoll}
            />
          )}

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-[#EFECE2] px-2.5 py-1 font-mono text-xs text-[#5D635F]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t border-[#203B35]/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLike}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  isLiked
                    ? "bg-[#203B35]/10 text-[#203B35]"
                    : "text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
                }`}
              >
                <Heart className={`h-4 w-4 ${isLiked ? "fill-[#203B35] text-[#203B35]" : ""}`} />
                <span>{likeCount} Appreciate</span>
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  isBookmarked
                    ? "bg-[#203B35] text-white"
                    : "text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
                }`}
              >
                <Bookmark className={`h-4 w-4 ${isBookmarked ? "fill-current" : ""}`} />
                <span>Save</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-[#5D635F] hover:bg-[#EFECE2] transition-colors"
            >
              {sharedRecently ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
              <span>{sharedRecently ? "Copied" : "Share"}</span>
            </button>
          </div>
        </article>

        {/* Discussion & Feedback Area */}
        <section className="mt-8 rounded-[26px] border border-[#203B35]/15 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-stone-200">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-[#203B35]">
                Discussion &amp; Creative Feedback
              </h2>
              <p className="text-xs text-[#5D635F] mt-0.5">
                Share constructive suggestions, technical insights, or questions.
              </p>
            </div>
            <span className="font-mono text-xs text-[#5D635F] bg-[#FAF8F3] px-3 py-1 rounded-full border border-stone-200">
              {comments.length} comments
            </span>
          </div>

          {/* Comment Form */}
          <form onSubmit={handleAddComment} className="space-y-3 bg-[#FAF8F3] p-4 rounded-2xl border border-stone-200">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-[#203B35]">
                <input
                  type="checkbox"
                  checked={isFeedbackMode}
                  onChange={(e) => setIsFeedbackMode(e.target.checked)}
                  className="rounded text-[#203B35] border-stone-300"
                />
                <span>Mark as Constructive Feedback</span>
              </label>

              {post.versions.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#5D635F]">Attach to Version:</span>
                  <select
                    value={selectedVersionForComment}
                    onChange={(e) => setSelectedVersionForComment(e.target.value)}
                    className="rounded border border-stone-300 bg-white px-2 py-1 text-xs text-[#203B35]"
                  >
                    <option value="">General Post</option>
                    {post.versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label || `v${v.versionNumber}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <textarea
              rows={3}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder={
                isFeedbackMode
                  ? "Share specific, respectful feedback on color, typography, composition, or pacing..."
                  : "Join the discussion..."
              }
              className="w-full rounded-xl border border-stone-300 bg-white p-3 text-xs sm:text-sm text-[#203B35] focus:ring-2 focus:ring-[#203B35]/30 focus:outline-none"
            />

            {commentError && (
              <p className="text-xs text-rose-600">{commentError}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] text-white px-5 py-2 text-xs font-semibold hover:bg-[#203B35]/90 transition-all disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit Feedback</span>
              </button>
            </div>
          </form>

          {/* Comments List */}
          <div className="space-y-4">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  comment.isFeedback
                    ? "border-[#C8BDE0] bg-[#C8BDE0]/15"
                    : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#203B35]">
                      {comment.author?.displayName || "Creator"}
                    </span>
                    <span className="text-stone-400">@{comment.author?.username}</span>
                    {comment.isFeedback && (
                      <span className="rounded-full bg-[#C8BDE0] text-[#203B35] px-2 py-0.5 text-[10px] font-bold">
                        Feedback
                      </span>
                    )}
                    {comment.version && (
                      <span className="rounded-full bg-stone-200 text-stone-700 px-2 py-0.5 text-[10px] font-mono">
                        {comment.version.label || `v${comment.version.versionNumber}`}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#5D635F] font-mono">
                    {new Date(comment.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <p className="text-stone-800 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                  {comment.content}
                </p>

                {/* Replies */}
                {comment.replies && comment.replies.length > 0 && (
                  <div className="pl-4 border-l-2 border-[#203B35]/20 space-y-2.5 mt-3">
                    {comment.replies.map((reply: any) => (
                      <div key={reply.id} className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-semibold text-[#203B35]">
                          <span>{reply.author?.displayName}</span>
                          <span className="text-[10px] text-[#5D635F] font-mono">
                            {new Date(reply.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-stone-700">{reply.content}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply action */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveReplyTargetId(
                        activeReplyTargetId === comment.id ? null : comment.id
                      )
                    }
                    className="text-xs text-[#203B35] font-semibold hover:underline flex items-center gap-1"
                  >
                    <CornerDownRight className="h-3 w-3" />
                    <span>Reply</span>
                  </button>
                </div>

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
                      placeholder="Write a response..."
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs text-[#203B35]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddReply(comment.id)}
                      className="rounded-xl bg-[#203B35] text-white px-3 py-1.5 text-xs font-semibold"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Convert to Project Modal */}
      {convertModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setConvertModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#203B35]/20 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-[#203B35]">
              Convert to Showcase Project
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Turn your finalized creative work from this Post into a structured Showcase Project or link it to an existing project.
            </p>

            <div className="space-y-3">
              <div className="flex items-center gap-4 text-xs font-medium text-[#203B35]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="convertAction"
                    checked={convertAction === "new_project"}
                    onChange={() => setConvertAction("new_project")}
                  />
                  <span>Create New Project</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="convertAction"
                    checked={convertAction === "link_existing"}
                    onChange={() => setConvertAction("link_existing")}
                  />
                  <span>Link Existing Project</span>
                </label>
              </div>

              {convertAction === "new_project" ? (
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-[#5D635F]">Project Title:</label>
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 p-2 text-xs text-[#203B35]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#5D635F]">Category:</label>
                    <input
                      type="text"
                      value={projectCategory}
                      onChange={(e) => setProjectCategory(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 p-2 text-xs text-[#203B35]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-xs text-[#5D635F]">Existing Project ID:</label>
                  <input
                    type="text"
                    value={existingProjectId}
                    onChange={(e) => setExistingProjectId(e.target.value)}
                    placeholder="Enter Project UUID"
                    className="w-full rounded-lg border border-stone-300 p-2 text-xs text-[#203B35]"
                  />
                </div>
              )}
            </div>

            {convertSuccess && (
              <p className="text-xs text-emerald-600 bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                {convertSuccess}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertModalOpen(false)}
                className="rounded-full border border-stone-300 px-4 py-1.5 text-xs text-stone-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConverting}
                onClick={handleConvertToProject}
                className="rounded-full bg-[#203B35] text-white px-5 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {isConverting ? "Converting..." : "Confirm & Convert"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
