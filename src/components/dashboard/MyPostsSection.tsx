"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ExternalLink,
  GitBranch,
  Heart,
  MessageCircle,
  MoreHorizontal,
  PenTool,
  Plus,
  Sparkles,
  Trash2,
  Lock,
  Globe,
  Upload,
  Layers,
  CheckCircle,
} from "lucide-react";
import {
  formatPostTypeLabel,
  getFeedPostKindBadgeClass,
} from "@/components/feed/feedStyles";

interface MyPostsSectionProps {
  posts: any[];
  onPublishPost: () => void;
  onDeletePost?: (postId: string) => void;
  onEditPost?: (post: any) => void;
  onAddVersion?: (postId: string) => void;
  onPublishDraft?: (postId: string) => void;
}

export function MyPostsSection({
  posts = [],
  onPublishPost,
  onDeletePost,
  onEditPost,
  onAddVersion,
  onPublishDraft,
}: MyPostsSectionProps) {
  const [filter, setFilter] = useState<string>("All");

  const filterTabs = useMemo(() => {
    return [
      { key: "All", label: "All Posts", count: posts.length },
      {
        key: "Published",
        label: "Published",
        count: posts.filter((p) => p.status === "Published" || !p.status).length,
      },
      {
        key: "Draft",
        label: "Drafts",
        count: posts.filter((p) => p.status === "Draft").length,
      },
      {
        key: "WorkInProgress",
        label: "Work in Progress",
        count: posts.filter((p) => (p.type || p.kind) === "WorkInProgress" || p.kind === "Process Log").length,
      },
      {
        key: "WorkShowcase",
        label: "Showcase",
        count: posts.filter((p) => (p.type || p.kind) === "WorkShowcase" || p.kind === "Milestone").length,
      },
    ];
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (filter === "All") return posts;
    if (filter === "Published") {
      return posts.filter((p) => p.status === "Published" || !p.status);
    }
    if (filter === "Draft") {
      return posts.filter((p) => p.status === "Draft");
    }
    if (filter === "WorkInProgress") {
      return posts.filter((p) => (p.type || p.kind) === "WorkInProgress" || p.kind === "Process Log");
    }
    if (filter === "WorkShowcase") {
      return posts.filter((p) => (p.type || p.kind) === "WorkShowcase" || p.kind === "Milestone");
    }
    return posts.filter((p) => (p.type || p.kind) === filter);
  }, [posts, filter]);

  return (
    <section id="posts" aria-label="My Posts" className="space-y-4">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3.5">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#203B35]">
              My Posts &amp; Drafts
            </h2>
            <span className="inline-flex items-center rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#203B35]">
              {posts.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-[13px] text-[#5D635F]">
            Manage your published community posts, work-in-progress versions, and private drafts.
          </p>
        </div>

        <button
          type="button"
          onClick={onPublishPost}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Post</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {filterTabs.map((tab) => {
          const isActive = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                isActive
                  ? "bg-[#203B35] text-[#FAF8F3]"
                  : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[10px] rounded-full px-1.5 py-0.2 ${
                  isActive
                    ? "bg-[#FAF8F3]/20 text-[#FAF8F3]"
                    : "bg-[#203B35]/10 text-[#203B35]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Posts Grid */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#FAF8F3] p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[#203B35]">
            {filter === "Draft" ? "No saved drafts." : "No posts found in this section."}
          </p>
          <p className="text-xs text-[#5D635F]">
            {filter === "Draft"
              ? "When you save a post as draft during creation, it will be securely accessible here."
              : "Share an update, work-in-progress, or creative piece with the community."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const isDraft = post.status === "Draft";
            const postType = post.type || post.kind || "WorkInProgress";
            const primaryImageUrl =
              post.media && post.media.length > 0
                ? post.media[0].fileUrl
                : post.imageUrl;

            return (
              <div
                key={post.id}
                className="group rounded-2xl border border-[#203B35]/12 bg-white p-4 sm:p-5 transition-all hover:border-[#203B35]/30 hover:shadow-sm"
              >
                <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {primaryImageUrl ? (
                      <div className="relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
                        <Image
                          src={primaryImageUrl}
                          alt={post.title || "Post thumbnail"}
                          fill
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-center text-stone-400">
                        <PenTool className="h-6 w-6 opacity-40" />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isDraft ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/70 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900">
                            <Lock className="h-3 w-3" />
                            Private Draft
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
                            <Globe className="h-3 w-3" />
                            Published
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${getFeedPostKindBadgeClass(
                            postType
                          )}`}
                        >
                          {formatPostTypeLabel(postType)}
                        </span>

                        {post.versions && post.versions.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#5D635F] bg-[#FAF8F3] px-2 py-0.5 rounded-full border border-stone-200">
                            <GitBranch className="h-2.5 w-2.5" />
                            {post.versions.length} {post.versions.length === 1 ? "version" : "versions"}
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif text-base sm:text-lg font-normal text-[#203B35] leading-snug truncate">
                        {post.title || "Untitled Post"}
                      </h3>

                      <p className="text-xs text-[#5D635F] line-clamp-2 leading-relaxed">
                        {post.description || post.content || "No description provided."}
                      </p>

                      <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-[11px] text-[#5D635F]">
                        <span>
                          {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : "Draft"}
                        </span>
                        {!isDraft && (
                          <>
                            <span className="flex items-center gap-1">
                              <Heart className="h-3 w-3" />
                              {post.likeCount || 0}
                            </span>
                            <span className="flex items-center gap-1">
                              <MessageCircle className="h-3 w-3" />
                              {post.commentCount || (post.comments ? post.comments.length : 0)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                    <div className="flex items-center gap-2">
                      {isDraft && onPublishDraft && (
                        <button
                          type="button"
                          onClick={() => onPublishDraft(post.id)}
                          className="rounded-full bg-[#203B35] text-white px-3 py-1 text-xs font-semibold hover:bg-[#203B35]/90 transition-colors"
                        >
                          Publish Now
                        </button>
                      )}

                      {!isDraft && onAddVersion && (
                        <button
                          type="button"
                          onClick={() => onAddVersion(post.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-white px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors"
                        >
                          <GitBranch className="h-3 w-3" />
                          <span>Add Version</span>
                        </button>
                      )}

                      {onEditPost && (
                        <button
                          type="button"
                          onClick={() => onEditPost(post)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors"
                        >
                          <PenTool className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      )}

                      {!isDraft && (
                        <Link
                          href={`/posts/${post.id}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>View</span>
                        </Link>
                      )}

                      {onDeletePost && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm("Are you sure you want to delete this post?")) {
                              onDeletePost(post.id);
                            }
                          }}
                          className="p-1.5 rounded-full text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
