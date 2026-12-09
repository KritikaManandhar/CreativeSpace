"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Plus,
  Minus,
  Trash2,
  Users,
  AlertCircle,
  HelpCircle,
  Image as ImageIcon,
  Upload,
  Check,
  Palette,
  Camera,
  Film,
  Music,
  BookOpen,
  Box,
  Layers,
  Loader2,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { uploadPublicFileToUploadcare, isUploadcareCdnUrl } from "@/lib/uploadcare-client";

export const IDEA_CATEGORIES = [
  "Visual Arts",
  "Photography",
  "Film & Video",
  "Music & Audio",
  "Animation",
  "Fashion & Style",
  "Game Design",
  "Literature & Writing",
  "Architecture & 3D",
  "Performance",
];

export interface RoleInputData {
  id?: string;
  title: string;
  description: string;
  skills: string[];
  quantityNeeded: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | "";
  compensationCurrency: string;
}

interface CreateIdeaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newIdea: any) => void;
}

const DEFAULT_ROLE: RoleInputData = {
  title: "",
  description: "",
  skills: [],
  quantityNeeded: 1,
  compensationType: "Negotiable",
  compensationAmount: "",
  compensationCurrency: "NPR",
};

function getCategoryIcon(category: string) {
  const cat = category.toLowerCase();
  if (cat.includes("photo")) return Camera;
  if (cat.includes("film") || cat.includes("video")) return Film;
  if (cat.includes("music") || cat.includes("audio")) return Music;
  if (cat.includes("writ") || cat.includes("literat")) return BookOpen;
  if (cat.includes("3d") || cat.includes("animat") || cat.includes("game")) return Box;
  if (cat.includes("visual") || cat.includes("fashion")) return Palette;
  return Layers;
}

const STEPS = [
  { num: 1 as const, label: "Concept" },
  { num: 2 as const, label: "Roles" },
  { num: 3 as const, label: "Review" },
];

export function CreateIdeaModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateIdeaModalProps) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Idea Details
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(IDEA_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState<string | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2: Collaborator Roles
  const [roles, setRoles] = useState<RoleInputData[]>([{ ...DEFAULT_ROLE }]);
  const [skillInput, setSkillInput] = useState<Record<number, string>>({});

  // Submission & Validation
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset navigation & error when reopened
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setError(null);
      setCoverPreviewError(false);
      setCoverUploadError(null);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !mounted) return null;

  const resetForm = () => {
    setStep(1);
    setTitle("");
    setCategory(IDEA_CATEGORIES[0]);
    setDescription("");
    setCoverImage("");
    setCoverPreviewError(false);
    setCoverUploadError(null);
    setCoverFileName(null);
    setRoles([{ ...DEFAULT_ROLE }]);
    setSkillInput({});
    setError(null);
  };

  const handleCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsUploadingCover(true);
    setCoverUploadError(null);
    try {
      const uploaded = await uploadPublicFileToUploadcare(file, {
        kind: "image",
        maxBytes: 10 * 1024 * 1024,
      });
      setCoverImage(uploaded.url);
      setCoverFileName(file.name);
      setCoverPreviewError(false);
      setCoverUploadError(null);
    } catch (err: any) {
      setCoverUploadError(
        err?.message || "Failed to upload cover image. Please select a PNG, JPG, GIF, WebP, or AVIF file."
      );
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleAddRole = () => {
    setRoles((prev) => [...prev, { ...DEFAULT_ROLE }]);
  };

  const handleRemoveRole = (idx: number) => {
    if (roles.length <= 1) return;
    setRoles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRoleChange = (
    idx: number,
    field: keyof RoleInputData,
    value: any
  ) => {
    setRoles((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r))
    );
  };

  const handleAddSkill = (idx: number) => {
    const raw = (skillInput[idx] || "").trim();
    if (!raw) return;
    const entries = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const current = roles[idx].skills || [];
    const merged = [...current];
    for (const item of entries) {
      if (!merged.includes(item)) merged.push(item);
    }
    handleRoleChange(idx, "skills", merged);
    setSkillInput((prev) => ({ ...prev, [idx]: "" }));
  };

  const handleRemoveSkill = (idx: number, skillName: string) => {
    const current = roles[idx].skills || [];
    handleRoleChange(
      idx,
      "skills",
      current.filter((s) => s !== skillName)
    );
  };

  const validateStep1 = () => {
    setError(null);
    if (!title.trim()) {
      setError("Please provide a title for your creative idea.");
      return false;
    }
    if (!description.trim() || description.trim().length < 20) {
      setError(
        "Please provide a creative concept description of at least 20 characters."
      );
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    setError(null);
    if (roles.length === 0) {
      setError("Please add at least one collaborator role.");
      return false;
    }
    for (let i = 0; i < roles.length; i++) {
      if (!roles[i].title.trim()) {
        setError(`Please enter a title for role #${i + 1}.`);
        return false;
      }
      if (
        roles[i].compensationType === "Fixed" &&
        (!roles[i].compensationAmount || Number(roles[i].compensationAmount) <= 0)
      ) {
        setError(
          `Please provide a valid compensation amount for role #${i + 1}.`
        );
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (step === 1) {
      if (validateStep1()) setStep(2);
    } else if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  };

  const handleBack = () => {
    setError(null);
    if (step === 2) setStep(1);
    if (step === 3) setStep(2);
  };

  const handleStepSelect = (target: 1 | 2 | 3) => {
    if (submitting || target === step) return;
    if (target < step) {
      setError(null);
      setStep(target);
      return;
    }
    if (target === 2 && validateStep1()) {
      setStep(2);
    } else if (target === 3 && validateStep1() && validateStep2()) {
      setStep(3);
    }
  };

  const handleSubmit = async (targetStatus: "Draft" | "Recruiting") => {
    if (!validateStep1() || !validateStep2()) return;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        title: title.trim(),
        category,
        description: description.trim(),
        coverImage: coverImage.trim() || null,
        status: targetStatus,
        roles: roles.map((r) => ({
          title: r.title.trim(),
          description: r.description.trim() || null,
          skills: r.skills,
          quantityNeeded: Number(r.quantityNeeded) || 1,
          compensationType: r.compensationType,
          compensationAmount:
            r.compensationType === "Fixed" && r.compensationAmount
              ? Number(r.compensationAmount)
              : null,
          compensationCurrency: r.compensationCurrency || "NPR",
          compensationRateType: "PerPerson",
        })),
      };

      const res = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to create idea");
      }

      onSuccess(json.data);
      resetForm();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create idea. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const descLength = description.trim().length;
  const totalSpots = roles.reduce(
    (sum, r) => sum + (Number(r.quantityNeeded) || 1),
    0
  );
  const CategoryIcon = getCategoryIcon(category);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-idea-modal-title"
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center sm:p-6"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#203B35]/50 backdrop-blur-sm transition-opacity"
        onClick={() => {
          if (!submitting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Sheet */}
      <div
        className="relative z-10 flex w-full max-w-2xl max-h-[92dvh] sm:max-h-[88vh] flex-col rounded-t-[24px] sm:rounded-[26px] border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A] shadow-[0_28px_70px_-18px_rgba(32,59,53,0.3)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header + Stepper */}
        <div className="shrink-0 border-b border-[#203B35]/10 bg-[#FAF8F3] px-5 sm:px-7 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#5D635F]">
                <CelestialSpark className="h-3 w-3 text-[#E5A93C]" />
                <span>Creative Collaboration · Step {step} of 3</span>
              </div>
              <h2
                id="create-idea-modal-title"
                className="mt-1 font-serif text-2xl sm:text-[1.65rem] font-normal text-[#203B35] leading-tight"
              >
                Start a Creative Idea
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!submitting) onClose();
              }}
              disabled={submitting}
              className="rounded-full p-2 text-[#5D635F] hover:bg-[#203B35]/5 hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/35 disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 3-Step Segmented Indicator */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {STEPS.map((s) => {
              const isActive = step === s.num;
              const isCompleted = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => handleStepSelect(s.num)}
                  className={`group flex items-center gap-2 rounded-xl px-3 py-2 text-left transition-all border ${
                    isActive
                      ? "bg-[#203B35] text-[#FAF8F3] border-[#203B35] shadow-sm"
                      : isCompleted
                      ? "bg-[#EFECE2]/90 text-[#203B35] border-[#203B35]/15 hover:bg-[#EFECE2]"
                      : "bg-white/60 text-[#5D635F] border-[#203B35]/10 hover:border-[#203B35]/20"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10.5px] font-semibold ${
                      isActive
                        ? "bg-[#FAF8F3]/20 text-[#FAF8F3]"
                        : isCompleted
                        ? "bg-[#203B35] text-[#FAF8F3]"
                        : "bg-[#EFECE2] text-[#5D635F]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-3 w-3" /> : s.num}
                  </span>
                  <span className="truncate text-xs font-medium">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {/* ================= STEP 1: CONCEPT DETAILS ================= */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label
                  htmlFor="idea-title-input"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35] mb-1.5"
                >
                  Concept Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="idea-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Kathmandu Heritage Soundscape & Macro Gouache Studies"
                  className="w-full rounded-xl border border-[#203B35]/20 bg-white px-4 py-2.5 text-sm text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/10 transition-shadow"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]">
                    Category <span className="text-rose-500">*</span>
                  </span>
                  <span className="font-mono text-[10.5px] text-[#5D635F]">
                    {category}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {IDEA_CATEGORIES.map((cat) => {
                    const selected = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all border ${
                          selected
                            ? "bg-[#203B35] text-[#FAF8F3] border-[#203B35] shadow-sm"
                            : "bg-white text-[#5D635F] border-[#203B35]/15 hover:border-[#203B35]/35 hover:text-[#203B35]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="idea-description-input"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                  >
                    Creative Concept Description <span className="text-rose-500">*</span>
                  </label>
                  <span
                    className={`font-mono text-[10.5px] px-2 py-0.5 rounded-full ${
                      descLength >= 20
                        ? "bg-[#9DB5A5]/25 text-[#203B35]"
                        : "bg-[#EFECE2] text-[#5D635F]"
                    }`}
                  >
                    {descLength}/20 min chars
                  </span>
                </div>
                <textarea
                  id="idea-description-input"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this idea about? Explain the concept, the story you want to tell, and what kind of collaboration you envision..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-white px-4 py-3 text-sm text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/10 transition-shadow resize-y min-h-[110px]"
                />
                <p className="mt-1.5 text-[11.5px] text-[#5D635F]">
                  Introduce your vision clearly so fellow creators understand what they are joining.
                </p>
              </div>

              <div className="rounded-2xl border border-[#203B35]/[0.12] bg-[#F6F3EB]/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="idea-cover-input"
                    className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#203B35]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#5D635F]" />
                    <span>Cover Image URL (Optional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={handleCoverFileSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingCover || submitting}
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3 py-1 text-[11.5px] font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors shadow-sm disabled:opacity-50"
                    >
                      {isUploadingCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isUploadingCover
                          ? "Uploading..."
                          : coverImage.startsWith("data:") || isUploadcareCdnUrl(coverImage)
                          ? "Replace Upload"
                          : "Upload Image"}
                      </span>
                    </button>
                    {coverImage && (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverImage("");
                          setCoverFileName(null);
                          setCoverPreviewError(false);
                          setCoverUploadError(null);
                        }}
                        className="text-[11px] font-medium text-[#5D635F] hover:text-rose-600 transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {coverImage.startsWith("data:") || (Boolean(coverFileName) && isUploadcareCdnUrl(coverImage)) ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#203B35]/15 bg-white px-3.5 py-2 text-xs text-[#203B35]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#2E7D5B]" />
                      <span className="truncate font-medium">
                        {coverFileName ? `Uploaded: ${coverFileName}` : "Uploaded cover image ready"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCoverImage("");
                        setCoverFileName(null);
                        setCoverPreviewError(false);
                        setCoverUploadError(null);
                      }}
                      className="shrink-0 text-[11px] font-semibold text-[#5D635F] hover:text-[#203B35] transition-colors"
                    >
                      Use URL instead
                    </button>
                  </div>
                ) : (
                  <input
                    id="idea-cover-input"
                    type="url"
                    value={coverImage}
                    onChange={(e) => {
                      setCoverImage(e.target.value);
                      setCoverFileName(null);
                      setCoverPreviewError(false);
                      setCoverUploadError(null);
                    }}
                    placeholder="https://images.unsplash.com/photo-..."
                    className="w-full rounded-xl border border-[#203B35]/20 bg-white px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/10"
                  />
                )}

                {coverUploadError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span>{coverUploadError}</span>
                  </div>
                )}

                {coverImage.trim() ? (
                  coverPreviewError ? (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-[11.5px] text-amber-800">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>Could not preview this image URL. Check the link or leave blank to use category artwork.</span>
                    </div>
                  ) : (
                    <div className="relative h-36 rounded-xl overflow-hidden border border-[#203B35]/15 bg-[#EFECE2]">
                      <img
                        src={coverImage}
                        alt="Cover Preview"
                        className="h-full w-full object-cover"
                        onError={() => setCoverPreviewError(true)}
                      />
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-[#5D635F]">
                    Upload a PNG/JPG/WebP/GIF (max 10 MB) or paste an image URL — otherwise CreativeSpace displays curated {category} artwork.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 2: COLLABORATOR ROLES ================= */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB]/80 px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#203B35]">
                    Roles & Needed Creators
                  </h3>
                  <p className="text-xs text-[#5D635F]">
                    {roles.length} {roles.length === 1 ? "role" : "roles"} defined ·{" "}
                    {totalSpots} {totalSpots === 1 ? "spot" : "spots"} open
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddRole}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#203B35] hover:text-[#FAF8F3] transition-colors shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Role</span>
                </button>
              </div>

              <div className="space-y-4">
                {roles.map((r, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#203B35]/15 bg-white p-4 sm:p-5 space-y-4 shadow-[0_2px_10px_rgba(32,59,53,0.04)]"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#203B35]/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full shrink-0">
                          <Users className="h-3 w-3" />
                          <span>Role #{idx + 1}</span>
                        </span>
                        {r.title.trim() && (
                          <span className="truncate text-xs font-medium text-[#5D635F]">
                            {r.title.trim()}
                          </span>
                        )}
                      </div>
                      {roles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRole(idx)}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#5D635F] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                          title="Remove Role"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35] mb-1.5">
                          Role Title <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={r.title}
                          onChange={(e) =>
                            handleRoleChange(idx, "title", e.target.value)
                          }
                          placeholder="e.g. Ambient Sound Designer, Macro Cinematographer"
                          className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#92958F] focus:bg-white focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/10"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35] mb-1.5">
                          Needed
                        </label>
                        <div className="flex items-center rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] overflow-hidden h-[34px]">
                          <button
                            type="button"
                            onClick={() =>
                              handleRoleChange(
                                idx,
                                "quantityNeeded",
                                Math.max(1, r.quantityNeeded - 1)
                              )
                            }
                            disabled={r.quantityNeeded <= 1}
                            className="h-full px-2.5 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] disabled:opacity-35 transition-colors"
                            aria-label="Decrease creators needed"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={r.quantityNeeded}
                            onChange={(e) =>
                              handleRoleChange(
                                idx,
                                "quantityNeeded",
                                Math.min(10, Math.max(1, parseInt(e.target.value) || 1))
                              )
                            }
                            className="w-full bg-transparent text-center font-mono text-xs font-semibold text-[#203B35] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleRoleChange(
                                idx,
                                "quantityNeeded",
                                Math.min(10, r.quantityNeeded + 1)
                              )
                            }
                            disabled={r.quantityNeeded >= 10}
                            className="h-full px-2.5 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] disabled:opacity-35 transition-colors"
                            aria-label="Increase creators needed"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35] mb-1.5">
                        Role Scope & Responsibilities
                      </label>
                      <input
                        type="text"
                        value={r.description}
                        onChange={(e) =>
                          handleRoleChange(idx, "description", e.target.value)
                        }
                        placeholder="Key expectations, contribution, or deliverables..."
                        className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#92958F] focus:bg-white focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/10"
                      />
                    </div>

                    {/* Skills Tag Input */}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35] mb-1.5">
                        Skills / Tools
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={skillInput[idx] || ""}
                          onChange={(e) =>
                            setSkillInput((prev) => ({
                              ...prev,
                              [idx]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddSkill(idx);
                            }
                          }}
                          placeholder="Type skill & press Enter (e.g. Ableton Live, Sound Design)"
                          className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#92958F] focus:bg-white focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/10"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSkill(idx)}
                          className="rounded-xl border border-[#203B35]/15 bg-[#EFECE2] px-3.5 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#203B35] hover:text-[#FAF8F3] transition-colors shrink-0"
                        >
                          Add
                        </button>
                      </div>
                      {r.skills.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {r.skills.map((s) => (
                            <span
                              key={s}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/10 bg-[#EFECE2] px-2.5 py-1 text-[11px] font-medium text-[#203B35]"
                            >
                              <span>{s}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSkill(idx, s)}
                                className="rounded-full text-[#5D635F] hover:text-rose-600 transition-colors"
                                aria-label={`Remove ${s}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Proposed Compensation */}
                    <div className="rounded-xl bg-[#FAF8F3] p-3.5 border border-[#203B35]/10 space-y-2.5">
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35]">
                        Proposed Compensation
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            {
                              value: "Negotiable" as const,
                              title: "Negotiable",
                              subtitle: "Discuss terms together",
                            },
                            {
                              value: "Fixed" as const,
                              title: "Fixed Amount",
                              subtitle: "Set budget in NPR",
                            },
                            {
                              value: "Unpaid" as const,
                              title: "Unpaid",
                              subtitle: "Creative collaboration",
                            },
                          ] as const
                        ).map((opt) => {
                          const active = r.compensationType === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                handleRoleChange(idx, "compensationType", opt.value)
                              }
                              className={`rounded-xl border px-3 py-2 text-left transition-all ${
                                active
                                  ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3] shadow-sm"
                                  : "border-[#203B35]/15 bg-white text-[#203B35] hover:border-[#203B35]/35"
                              }`}
                            >
                              <div className="text-xs font-semibold leading-tight">
                                {opt.title}
                              </div>
                              <div
                                className={`text-[10.5px] mt-0.5 ${
                                  active ? "text-[#FAF8F3]/75" : "text-[#5D635F]"
                                }`}
                              >
                                {opt.subtitle}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {r.compensationType === "Fixed" && (
                        <div className="pt-1 flex flex-wrap items-center gap-2.5">
                          <div className="inline-flex items-center rounded-xl border border-[#203B35]/20 bg-white overflow-hidden focus-within:border-[#203B35] focus-within:ring-2 focus-within:ring-[#203B35]/10">
                            <span className="bg-[#EFECE2]/70 px-3 py-2 font-mono text-xs font-semibold text-[#203B35] border-r border-[#203B35]/10">
                              NPR
                            </span>
                            <input
                              type="number"
                              min={1}
                              value={r.compensationAmount}
                              onChange={(e) =>
                                handleRoleChange(
                                  idx,
                                  "compensationAmount",
                                  e.target.value === "" ? "" : Number(e.target.value)
                                )
                              }
                              placeholder="15000"
                              className="w-32 px-3 py-2 text-xs text-[#203B35] focus:outline-none"
                            />
                          </div>
                          <span className="text-[11px] text-[#5D635F]">
                            per accepted collaborator
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= STEP 3: REVIEW & PUBLISH ================= */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#203B35]/15 bg-white overflow-hidden shadow-[0_4px_16px_rgba(32,59,53,0.05)]">
                {/* Preview Cover */}
                {coverImage.trim() && !coverPreviewError ? (
                  <div className="relative h-40 w-full bg-[#EFECE2]">
                    <img
                      src={coverImage}
                      alt={title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="relative h-28 w-full bg-gradient-to-br from-[#203B35] via-[#1A312C] to-[#142622] px-5 py-4 flex items-end justify-between overflow-hidden">
                    <div className="relative z-10 flex items-center gap-2 text-[#FAF8F3]/90">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                        <CategoryIcon className="h-4 w-4 text-[#E5A93C]" />
                      </span>
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.16em]">
                        {category}
                      </span>
                    </div>
                    <CelestialSpark className="h-14 w-14 text-white/10 -mb-2 -mr-1" />
                  </div>
                )}

                <div className="p-5 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full">
                        {category}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#5D635F] bg-[#F6F3EB] px-2.5 py-1 rounded-full border border-[#203B35]/10">
                        <Users className="h-3 w-3" />
                        <span>
                          {totalSpots} {totalSpots === 1 ? "person" : "people"} needed
                        </span>
                      </span>
                    </div>
                    <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#203B35] leading-snug pt-0.5">
                      {title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed">
                      {description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#203B35]/10 space-y-2.5">
                    <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                      Defined Roles ({roles.length})
                    </div>
                    <div className="space-y-2">
                      {roles.map((r, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-[#FAF8F3] p-3.5 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 border border-[#203B35]/10"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="font-semibold text-[#203B35] flex flex-wrap items-center gap-2">
                              <span>{r.title}</span>
                              <span className="font-mono text-[10px] font-medium text-[#5D635F] bg-[#EFECE2] px-2 py-0.5 rounded-full">
                                {r.quantityNeeded} needed
                              </span>
                            </div>
                            {r.description && (
                              <p className="text-[11.5px] text-[#5D635F] leading-relaxed">
                                {r.description}
                              </p>
                            )}
                            {r.skills.length > 0 && (
                              <div className="pt-0.5 flex flex-wrap gap-1.5">
                                {r.skills.map((s) => (
                                  <span
                                    key={s}
                                    className="text-[10px] font-medium bg-white border border-[#203B35]/10 px-2 py-0.5 rounded-full text-[#203B35]"
                                  >
                                    {s}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="shrink-0">
                            <span className="inline-block font-mono text-[11px] font-medium text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full">
                              {r.compensationType === "Fixed"
                                ? `NPR ${Number(r.compensationAmount).toLocaleString()}`
                                : r.compensationType === "Unpaid"
                                ? "Unpaid"
                                : "Negotiable"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/65 px-4 py-3 text-xs text-[#5D635F] flex items-start gap-2.5">
                <HelpCircle className="h-4 w-4 shrink-0 text-[#203B35] mt-0.5" />
                <span className="leading-relaxed">
                  Save as a <strong className="text-[#203B35]">Private Draft</strong> to refine later, or{" "}
                  <strong className="text-[#203B35]">Publish as Recruiting</strong> to invite collaborators and open applications across CreativeSpace.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Navigation Controls */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#203B35]/10 bg-[#FAF8F3] px-5 sm:px-7 py-4">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={handleBack}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#203B35]/5 hover:text-[#203B35] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
              >
                <span>Continue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("Draft")}
                  className="rounded-full border border-[#203B35]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("Recruiting")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-[#E5A93C]" />
                      <span>Publish Idea</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
