"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Eye,
  GitBranch,
  ImagePlus,
  Sparkles,
  Trash2,
  Upload,
  X,
  BarChart2,
  Users,
  MessageSquare,
  Lock,
  Globe,
  FileText,
  Plus,
  Loader2,
  CheckCircle,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { sanitizePreviewImageUrl } from "@/data/mockProfiles";
import {
  FEED_DISCIPLINES,
  type FeedCreatorSummary,
  type FeedDiscipline,
  type FeedPostItem,
  type FeedPostKind,
} from "@/data/mockFeed";
import { FeedAvatar } from "@/components/feed/FeedAvatar";
import { createPost } from "@/lib/features/posts";
import type { PostDetailItem } from "@/lib/features/posts";

export type FunctionalPostType =
  | "WorkInProgress"
  | "WorkShowcase"
  | "BehindTheScenes"
  | "ProjectUpdate"
  | "CollaborationCall"
  | "CreativeDiscussion";

export const POST_TYPE_LABELS: Record<FunctionalPostType, { label: string; desc: string }> = {
  WorkInProgress: {
    label: "Work in Progress",
    desc: "Share unfinished creative work and request constructive feedback",
  },
  WorkShowcase: {
    label: "Work Showcase",
    desc: "Present completed creative work to the community",
  },
  BehindTheScenes: {
    label: "Behind the Scenes",
    desc: "Document experiments, process, techniques, and inspiration",
  },
  ProjectUpdate: {
    label: "Project Update",
    desc: "Announce progress, milestones, or changes on an ongoing project",
  },
  CollaborationCall: {
    label: "Collaboration Call",
    desc: "Find creators, voice actors, illustrators, or partners to collaborate",
  },
  CreativeDiscussion: {
    label: "Creative Discussion",
    desc: "Start a conversation about craft, tools, challenges, or opinions",
  },
};

interface UploadedMediaItem {
  id: string;
  storagePath: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

export interface PostComposerModalProps {
  isOpen: boolean;
  initialType?: FunctionalPostType;
  initialKind?: FeedPostKind;
  currentAuthor: FeedCreatorSummary;
  onClose: () => void;
  onPostCreated?: (newPost: PostDetailItem) => void;
  onPublishPreviewPost?: (newPost: FeedPostItem) => void;
}

const COMPOSER_DISCIPLINES = FEED_DISCIPLINES.filter(
  (item): item is FeedDiscipline => item !== "All"
);

export function PostComposerModal({
  isOpen,
  initialType = "WorkInProgress",
  initialKind,
  currentAuthor,
  onClose,
  onPostCreated,
  onPublishPreviewPost,
}: PostComposerModalProps) {
  const resolvedType = (initialKind as FunctionalPostType) || initialType;
  const [postType, setPostType] = useState<FunctionalPostType>(resolvedType);
  const [discipline, setDiscipline] = useState<FeedDiscipline>(
    currentAuthor.primaryDiscipline
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"Public" | "FollowersOnly" | "CollaboratorsOnly">("Public");

  // Media
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMediaItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [initialVersionLabel, setInitialVersionLabel] = useState("v1.0");
  const [initialChangeNotes, setInitialChangeNotes] = useState("");

  // Feedback Request
  const [feedbackRequested, setFeedbackRequested] = useState(
    initialType === "WorkInProgress"
  );
  const [feedbackPrompt, setFeedbackPrompt] = useState("");

  // Poll
  const [hasPoll, setHasPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["Option 1", "Option 2"]);

  // Collaboration Call
  const [collabSkillsRaw, setCollabSkillsRaw] = useState("");

  // Tags
  const [tagsRaw, setTagsRaw] = useState("");

  // UI state
  const [mobileView, setMobileView] = useState<"write" | "preview">("write");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    setPostType(initialType);
    setDiscipline(currentAuthor.primaryDiscipline);
    setFeedbackRequested(initialType === "WorkInProgress");
    setMobileView("write");
    setError(null);
  }, [isOpen, initialType, currentAuthor.primaryDiscipline]);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const parsedTags = tagsRaw
    .split(/[,#\s]+/)
    .map((tag) => tag.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ""))
    .filter((tag) => tag.length > 0);

  const parsedCollabSkills = collabSkillsRaw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    try {
      setIsUploading(true);
      setError(null);

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 50 * 1024 * 1024) {
          setError(`File ${file.name} exceeds 50MB maximum size limit.`);
          continue;
        }

        // Request upload url from API
        const res = await fetch("/api/posts/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            fileSize: file.size,
          }),
        });

        const uploadData = await res.json();
        if (!res.ok) {
          throw new Error(uploadData.error?.message || "Failed to generate upload URL");
        }

        // Upload directly to storage URL
        const uploadRes = await fetch(uploadData.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });

        if (!uploadRes.ok) {
          throw new Error(`Failed to upload ${file.name} to storage`);
        }

        setUploadedMedia((prev) => [
          ...prev,
          {
            id: `media-${Date.now()}-${i}`,
            storagePath: uploadData.data.storagePath,
            fileUrl: uploadData.data.fileUrl,
            fileName: file.name,
            mimeType: file.type || "image/jpeg",
            fileSize: file.size,
          },
        ]);
      }
    } catch (err: any) {
      setError(err.message || "Failed to upload media file");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveMedia = (index: number) => {
    setUploadedMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddPollOption = () => {
    if (pollOptions.length >= 8) return;
    setPollOptions((prev) => [...prev, `Option ${prev.length + 1}`]);
  };

  const handlePollOptionChange = (index: number, val: string) => {
    setPollOptions((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setUploadedMedia([]);
    setFeedbackRequested(false);
    setFeedbackPrompt("");
    setHasPoll(false);
    setPollQuestion("");
    setPollOptions(["Option 1", "Option 2"]);
    setCollabSkillsRaw("");
    setTagsRaw("");
    setError(null);
  };

  const handleSaveOrPublish = async (status: "Draft" | "Published") => {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError("Please provide a title for your post.");
      setMobileView("write");
      return;
    }

    if (hasPoll) {
      if (!pollQuestion.trim()) {
        setError("Please enter a question for your poll.");
        return;
      }
      const validOptions = pollOptions.filter((o) => o.trim().length > 0);
      if (validOptions.length < 2) {
        setError("Poll must contain at least 2 non-empty choices.");
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const postInput = {
        title: cleanedTitle,
        description: description.trim() || undefined,
        type: postType,
        status,
        visibility,
        category: discipline,
        tags: parsedTags,
        feedbackRequested,
        feedbackPrompt: feedbackRequested && feedbackPrompt.trim() ? feedbackPrompt.trim() : undefined,
        collaborationSkills: postType === "CollaborationCall" ? parsedCollabSkills : [],
        media: uploadedMedia.map((m, idx) => ({
          fileUrl: m.fileUrl,
          storagePath: m.storagePath,
          fileName: m.fileName,
          mimeType: m.mimeType,
          fileSize: m.fileSize,
          order: idx,
          versionNumber: 1,
        })),
        initialVersion:
          uploadedMedia.length > 0 || initialChangeNotes.trim()
            ? {
                label: initialVersionLabel.trim() || "v1",
                changeNotes: initialChangeNotes.trim() || undefined,
                isFinal: postType === "WorkShowcase",
              }
            : undefined,
        poll: hasPoll
          ? {
              question: pollQuestion.trim(),
              options: pollOptions.filter((o) => o.trim().length > 0),
            }
          : undefined,
      };

      const created = await createPost(postInput);
      if (onPostCreated) {
        onPostCreated(created);
      }
      if (onPublishPreviewPost) {
        onPublishPreviewPost({
          id: created.id,
          authorUsername: currentAuthor.username,
          title: created.title,
          content: created.description || "",
          kind: (created.type === "WorkInProgress" ? "Process Log" : "Studio Note") as FeedPostKind,
          discipline: (created.category as FeedDiscipline) || "Illustration",
          tags: created.tags,
          createdAt: "Just now",
          sortOrder: Date.now(),
          likeCount: 0,
          comments: [],
        });
      }
      resetForm();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create post. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-[#203B35]/45 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex w-full max-w-4xl max-h-[92dvh] flex-col rounded-t-[24px] sm:rounded-[26px] border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A] shadow-[0_28px_70px_-18px_rgba(32,59,53,0.3)] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#203B35]/10 px-5 sm:px-7 py-4">
          <div className="flex items-center gap-2.5">
            <CelestialSpark className="h-4 w-4 text-[#9DB5A5]" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5D635F]">
                Community Post Composer
              </p>
              <h2 id={titleId} className="font-serif text-2xl text-[#203B35] leading-tight">
                Share Creative Work
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile View Toggle */}
            <div className="lg:hidden inline-flex rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-0.5">
              <button
                type="button"
                onClick={() => setMobileView("write")}
                className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  mobileView === "write" ? "bg-[#203B35] text-[#F6F3EB]" : "text-[#5D635F]"
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setMobileView("preview")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  mobileView === "preview" ? "bg-[#203B35] text-[#F6F3EB]" : "text-[#5D635F]"
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close post composer"
              className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Form Column */}
            <div className={`space-y-4 lg:col-span-7 ${mobileView === "preview" ? "hidden lg:block" : "block"}`}>
              {/* 1. Post Type Selector */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#203B35] mb-1.5">
                  Post Purpose / Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(POST_TYPE_LABELS) as FunctionalPostType[]).map((typeKey) => {
                    const isSelected = postType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => {
                          setPostType(typeKey);
                          if (typeKey === "WorkInProgress") setFeedbackRequested(true);
                        }}
                        className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                          isSelected
                            ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB] shadow-sm"
                            : "border-[#203B35]/15 bg-white text-[#203B35] hover:bg-[#F6F3EB]"
                        }`}
                      >
                        <p className="font-semibold">{POST_TYPE_LABELS[typeKey].label}</p>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-[#5D635F]">
                  {POST_TYPE_LABELS[postType].desc}
                </p>
              </div>

              {/* 2. Discipline / Category */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-[#203B35]">Category:</label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as FeedDiscipline)}
                  className="rounded-lg border border-[#203B35]/20 bg-white px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/30"
                >
                  {COMPOSER_DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <label className="ml-auto text-xs font-semibold text-[#203B35]">Audience:</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as any)}
                  className="rounded-lg border border-[#203B35]/20 bg-white px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/30"
                >
                  <option value="Public">Public (Community Feed)</option>
                  <option value="FollowersOnly">Followers Only</option>
                  <option value="CollaboratorsOnly">Collaborators Only</option>
                </select>
              </div>

              {/* 3. Title */}
              <div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Post Title (e.g. Logo Exploration for EcoStudio)"
                  className="w-full rounded-xl border border-[#203B35]/20 bg-white px-3.5 py-2.5 text-sm font-medium text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none focus:ring-2 focus:ring-[#203B35]/30"
                />
              </div>

              {/* 4. Description / Caption */}
              <div>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share your thoughts, background, creative journey, or what you'd like feedback on..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-white p-3.5 text-sm text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none focus:ring-2 focus:ring-[#203B35]/30"
                />
              </div>

              {/* 5. Media Attachments */}
              <div className="rounded-xl border border-[#203B35]/15 bg-[#F6F3EB]/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ImagePlus className="h-4 w-4 text-[#203B35]" />
                    <span className="text-xs font-semibold text-[#203B35]">
                      Creative Media & Initial Version
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#203B35]/20 bg-white px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                  >
                    {isUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Upload File</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,audio/*,application/pdf"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

                {uploadedMedia.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                    {uploadedMedia.map((m, idx) => (
                      <div key={m.id} className="relative group rounded-xl overflow-hidden border border-[#203B35]/15 aspect-square bg-[#FAF8F3]">
                        {m.mimeType.startsWith("image/") ? (
                          <Image src={m.fileUrl} alt={m.fileName} fill className="object-cover" />
                        ) : (
                          <div className="p-2 flex flex-col items-center justify-center h-full text-center text-[10px] text-[#5D635F]">
                            <FileText className="h-5 w-5 mb-1 text-[#203B35]" />
                            <span className="truncate w-full">{m.fileName}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveMedia(idx)}
                          className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {uploadedMedia.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#203B35]/10">
                    <div>
                      <label className="text-[11px] font-medium text-[#5D635F]">Version Label:</label>
                      <input
                        type="text"
                        value={initialVersionLabel}
                        onChange={(e) => setInitialVersionLabel(e.target.value)}
                        placeholder="v1.0 / Initial Draft"
                        className="mt-0.5 w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-[#5D635F]">Change Notes:</label>
                      <input
                        type="text"
                        value={initialChangeNotes}
                        onChange={(e) => setInitialChangeNotes(e.target.value)}
                        placeholder="e.g. First rough concept sketch"
                        className="mt-0.5 w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 6. Feedback Request Section */}
              <div className="rounded-xl border border-[#203B35]/15 bg-[#F6F3EB]/60 p-3.5 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#203B35]">
                  <input
                    type="checkbox"
                    checked={feedbackRequested}
                    onChange={(e) => setFeedbackRequested(e.target.checked)}
                    className="rounded border-[#203B35]/30 text-[#203B35] focus:ring-[#203B35]/40"
                  />
                  <span>Request Constructive Community Feedback</span>
                </label>
                {feedbackRequested && (
                  <input
                    type="text"
                    value={feedbackPrompt}
                    onChange={(e) => setFeedbackPrompt(e.target.value)}
                    placeholder="Specific question (e.g. Do the character proportions feel balanced?)"
                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                  />
                )}
              </div>

              {/* 7. Community Poll Option */}
              <div className="rounded-xl border border-[#203B35]/15 bg-[#F6F3EB]/60 p-3.5 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#203B35]">
                  <input
                    type="checkbox"
                    checked={hasPoll}
                    onChange={(e) => setHasPoll(e.target.checked)}
                    className="rounded border-[#203B35]/30 text-[#203B35] focus:ring-[#203B35]/40"
                  />
                  <BarChart2 className="h-4 w-4 text-[#203B35]" />
                  <span>Include Choice Poll</span>
                </label>

                {hasPoll && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Poll Question (e.g. Which logo direction looks most professional?)"
                      className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                    />

                    <div className="space-y-1.5">
                      {pollOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span className="text-xs font-mono text-[#5D635F] w-4">{idx + 1}.</span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                            placeholder={`Option ${idx + 1}`}
                            className="flex-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                          />
                          {pollOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemovePollOption(idx)}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded-full"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={handleAddPollOption}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#203B35] hover:underline"
                      >
                        <Plus className="h-3 w-3" /> Add Choice
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 8. Collaboration Skills (if Collaboration Call) */}
              {postType === "CollaborationCall" && (
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Skills / Roles Needed:
                  </label>
                  <input
                    type="text"
                    value={collabSkillsRaw}
                    onChange={(e) => setCollabSkillsRaw(e.target.value)}
                    placeholder="e.g. Sound Designer, Voice Actor, Illustrator (comma separated)"
                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                  />
                </div>
              )}

              {/* 9. Tags */}
              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Tags:
                </label>
                <input
                  type="text"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="branding, illustration, blender, wip (comma separated)"
                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                />
              </div>
            </div>

            {/* Preview Column */}
            <div className={`space-y-4 lg:col-span-5 ${mobileView === "write" ? "hidden lg:block" : "block"}`}>
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 shadow-sm space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-[#203B35]/08">
                  <div className="flex items-center gap-2">
                    <FeedAvatar
                      name={currentAuthor.displayName}
                      initials={currentAuthor.initials}
                      avatarUrl={currentAuthor.avatarUrl}
                      tone={currentAuthor.avatarTone}
                      accent={currentAuthor.avatarAccent}
                      size="sm"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#203B35]">{currentAuthor.displayName}</p>
                      <p className="text-[10px] text-[#5D635F]">@{currentAuthor.username} · Just now</p>
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-semibold bg-[#EFECE2] text-[#203B35] px-2.5 py-0.5 rounded-full border border-[#203B35]/10">
                    {POST_TYPE_LABELS[postType].label}
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-lg font-normal text-[#203B35] leading-snug">
                    {title || "Untitled Creative Work"}
                  </h3>
                  <p className="mt-1 text-xs text-[#282B2A] leading-relaxed whitespace-pre-wrap">
                    {description || "Write your creative post description..."}
                  </p>
                </div>

                {uploadedMedia.length > 0 && (
                  <div className="relative aspect-video rounded-xl overflow-hidden bg-[#EFECE2]">
                    <Image
                      src={uploadedMedia[0].fileUrl}
                      alt="Preview"
                      fill
                      className="object-cover"
                    />
                  </div>
                )}

                {feedbackRequested && (
                  <div className="rounded-xl border border-[#9DB5A5]/60 bg-[#9DB5A5]/15 p-2.5 text-xs text-[#203B35]">
                    <p className="font-semibold text-[11px] uppercase tracking-wider text-[#203B35]">
                      💬 Feedback Welcome
                    </p>
                    <p className="text-xs text-[#5D635F] mt-0.5">
                      {feedbackPrompt || "Creator is looking for constructive feedback on this work."}
                    </p>
                  </div>
                )}

                {hasPoll && (
                  <div className="rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3 text-xs space-y-1.5">
                    <p className="font-semibold text-[#203B35]">
                      📊 {pollQuestion || "Poll Question"}
                    </p>
                    {pollOptions.map((opt, i) => (
                      <div key={i} className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-2 text-xs text-[#282B2A]">
                        {opt || `Choice ${i + 1}`}
                      </div>
                    ))}
                  </div>
                )}

                {parsedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {parsedTags.map((tag) => (
                      <span key={tag} className="text-[10px] font-mono text-[#5D635F] bg-[#FAF8F3] px-2 py-0.5 rounded">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[#203B35]/10 px-5 sm:px-7 py-4 bg-[#F6F3EB]/60">
          <div className="flex items-center gap-2 text-xs text-[#5D635F]">
            {visibility === "Public" ? (
              <Globe className="h-3.5 w-3.5 text-[#203B35]" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-[#203B35]" />
            )}
            <span>{visibility === "Public" ? "Shared with Community" : "Restricted Audience"}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isSubmitting || isUploading}
              onClick={() => handleSaveOrPublish("Draft")}
              className="rounded-full border border-[#203B35]/25 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#FAF8F3] transition-colors disabled:opacity-50"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={isSubmitting || isUploading}
              onClick={() => handleSaveOrPublish("Published")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#F6F3EB] hover:bg-[#203B35]/90 transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#9DB5A5]" />
              )}
              <span>Publish Post</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
