"use client";

import React, { useState } from "react";
import { uploadPublicFileToUploadcare } from "@/lib/uploadcare-client";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  Sparkles,
  Image as ImageIcon,
  Users,
  DollarSign,
  AlertCircle,
  Save,
  Send,
  HelpCircle,
  Upload,
  Loader2,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

interface RoleInput {
  id?: string;
  title: string;
  description: string;
  responsibilities: string;
  skills: string[];
  quantityNeeded: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | "";
  compensationCurrency: string;
  compensationRateType: "PerPerson" | "Total";
}

interface IdeaFormProps {
  initialData?: {
    id: string;
    title: string;
    description: string;
    category: string;
    objectives?: string | null;
    coverImage?: string | null;
    supportingMedia?: string[] | any;
    guidelines?: string | null;
    status: string;
    roles: any[];
  };
  isEdit?: boolean;
}

const CATEGORIES = [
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

export function IdeaForm({ initialData, isEdit }: IdeaFormProps) {
  const router = useRouter();

  const [title, setTitle] = useState(initialData?.title || "");
  const [category, setCategory] = useState(initialData?.category || CATEGORIES[0]);
  const [description, setDescription] = useState(initialData?.description || "");
  const [objectives, setObjectives] = useState(initialData?.objectives || "");
  const [coverImage, setCoverImage] = useState(initialData?.coverImage || "");
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [supportingMediaText, setSupportingMediaText] = useState(
    Array.isArray(initialData?.supportingMedia)
      ? initialData?.supportingMedia.join("\n")
      : ""
  );
  const [guidelines, setGuidelines] = useState(initialData?.guidelines || "");

  const [roles, setRoles] = useState<RoleInput[]>(
    initialData?.roles && initialData.roles.length > 0
      ? initialData.roles.map((r) => ({
          id: r.id,
          title: r.title || "",
          description: r.description || "",
          responsibilities: r.responsibilities || "",
          skills: Array.isArray(r.skills) ? r.skills : [],
          quantityNeeded: r.quantityNeeded || 1,
          compensationType: r.compensationType || "Negotiable",
          compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : "",
          compensationCurrency: r.compensationCurrency || "NPR",
          compensationRateType: r.compensationRateType || "PerPerson",
        }))
      : [
          {
            title: "",
            description: "",
            responsibilities: "",
            skills: [],
            quantityNeeded: 1,
            compensationType: "Negotiable",
            compensationAmount: "",
            compensationCurrency: "NPR",
            compensationRateType: "PerPerson",
          },
        ]
  );

  const [skillInputs, setSkillInputs] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddRole = () => {
    setRoles((prev) => [
      ...prev,
      {
        title: "",
        description: "",
        responsibilities: "",
        skills: [],
        quantityNeeded: 1,
        compensationType: "Negotiable",
        compensationAmount: "",
        compensationCurrency: "NPR",
        compensationRateType: "PerPerson",
      },
    ]);
  };

  const handleRemoveRole = (index: number) => {
    if (roles.length <= 1) return;
    setRoles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRoleChange = (
    index: number,
    field: keyof RoleInput,
    value: any
  ) => {
    setRoles((prev) =>
      prev.map((r, idx) => (idx === index ? { ...r, [field]: value } : r))
    );
  };

  const handleAddSkillToRole = (index: number) => {
    const input = (skillInputs[index] || "").trim();
    if (!input) return;
    const currentSkills = roles[index].skills || [];
    if (!currentSkills.includes(input)) {
      handleRoleChange(index, "skills", [...currentSkills, input]);
    }
    setSkillInputs((prev) => ({ ...prev, [index]: "" }));
  };

  const handleRemoveSkillFromRole = (index: number, skillToRemove: string) => {
    const currentSkills = roles[index].skills || [];
    handleRoleChange(
      index,
      "skills",
      currentSkills.filter((s) => s !== skillToRemove)
    );
  };

  const handleSubmit = async (submitStatus: "Draft" | "Recruiting") => {
    setError(null);

    if (!title.trim()) {
      setError("Please provide a concept title");
      return;
    }
    if (!description.trim() || description.trim().length < 20) {
      setError("Please provide a concept description of at least 20 characters");
      return;
    }

    for (let i = 0; i < roles.length; i++) {
      if (!roles[i].title.trim()) {
        setError(`Please enter a title for role #${i + 1}`);
        return;
      }
      if (
        roles[i].compensationType === "Fixed" &&
        (!roles[i].compensationAmount || Number(roles[i].compensationAmount) <= 0)
      ) {
        setError(`Please specify a valid compensation amount for role #${i + 1}`);
        return;
      }
    }

    setSubmitting(true);

    try {
      const supportingMedia = supportingMediaText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        title: title.trim(),
        category,
        description: description.trim(),
        objectives: objectives.trim() || null,
        coverImage: coverImage.trim() || null,
        supportingMedia,
        guidelines: guidelines.trim() || null,
        status: submitStatus,
        roles: roles.map((r) => ({
          id: r.id,
          title: r.title.trim(),
          description: r.description.trim() || null,
          responsibilities: r.responsibilities.trim() || null,
          skills: r.skills,
          quantityNeeded: Number(r.quantityNeeded) || 1,
          compensationType: r.compensationType,
          compensationAmount:
            r.compensationType === "Fixed" && r.compensationAmount
              ? Number(r.compensationAmount)
              : null,
          compensationCurrency: r.compensationCurrency || "NPR",
          compensationRateType: r.compensationRateType || "PerPerson",
        })),
      };

      const endpoint = isEdit ? `/api/ideas/${initialData?.id}` : "/api/ideas";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to save idea concept");
      }

      router.push(`/ideas/${data.data.id || initialData?.id}`);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      {/* SECTION 1: Concept Overview */}
      <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="border-b border-[#203B35]/08 pb-4">
          <h2 className="font-serif text-xl font-normal text-[#203B35] flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-[#9DB5A5]" />
            1. Creative Concept & Objectives
          </h2>
          <p className="text-[13px] text-[#5D635F] mt-1 leading-relaxed">
            Describe the vision, concept intention, and primary category of your collaboration.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-[#203B35]">
              Idea Title <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fantasy-Themed Editorial Fashion Photoshoot"
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#203B35]">
              Category <span className="text-rose-600">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#203B35]">
            Detailed Concept Description <span className="text-rose-600">*</span>
          </label>
          <textarea
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain what you want to achieve, why this concept is unique, what story it tells, and what collaborative creative chemistry you are seeking..."
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#203B35]">
            Objectives & Creative Intentions
          </label>
          <textarea
            rows={3}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder="Key artistic goals, target outcome (e.g. 5 finished editorial spreads, a 60-second teaser reel), or intended exhibition avenues..."
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>
      </div>

      {/* SECTION 2: Visuals & Moodboard */}
      <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="border-b border-[#203B35]/08 pb-4">
          <h2 className="font-serif text-xl font-normal text-[#203B35] flex items-center gap-2.5">
            <ImageIcon className="h-4 w-4 text-[#9DB5A5]" />
            2. Visuals & Supporting Moodboard
          </h2>
          <p className="text-[13px] text-[#5D635F] mt-1 leading-relaxed">
            Provide cover artwork and supporting visual reference links to illustrate the aesthetic.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium text-[#203B35]">
              Cover Image URL
            </label>
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3 py-1 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors">
              {isUploadingCover ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{isUploadingCover ? "Uploading..." : "Upload Image"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                disabled={isUploadingCover || submitting}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setIsUploadingCover(true);
                  setError(null);
                  try {
                    const uploaded = await uploadPublicFileToUploadcare(file, {
                      kind: "image",
                      maxBytes: 10 * 1024 * 1024,
                    });
                    setCoverImage(uploaded.url);
                  } catch (err: any) {
                    setError(err?.message || "Failed to upload cover image.");
                  } finally {
                    setIsUploadingCover(false);
                  }
                }}
                className="hidden"
              />
            </label>
          </div>
          <input
            type="url"
            value={coverImage}
            onChange={(e) => setCoverImage(e.target.value)}
            placeholder="https://images.unsplash.com/... or hosted visual URL"
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#203B35]">
            Supporting Media URLs (One per line)
          </label>
          <textarea
            rows={3}
            value={supportingMediaText}
            onChange={(e) => setSupportingMediaText(e.target.value)}
            placeholder="https://...&#10;https://..."
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3.5 text-[13px] text-[#282B2A] font-mono placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>
      </div>

      {/* SECTION 3: Required Roles & Compensation */}
      <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#203B35]/08 pb-4">
          <div>
            <h2 className="font-serif text-xl font-normal text-[#203B35] flex items-center gap-2.5">
              <Users className="h-4 w-4 text-[#9DB5A5]" />
              3. Creative Roles & Compensation
            </h2>
            <p className="text-[13px] text-[#5D635F] mt-1 leading-relaxed">
              Define the specific creative roles, expected quantities, skills, and proposed compensation.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddRole}
            className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-4 py-2 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] hover:border-[#203B35] transition-all"
          >
            <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span>Add Role</span>
          </button>
        </div>

        <div className="space-y-6">
          {roles.map((role, idx) => (
            <div
              key={idx}
              className="relative rounded-xl border border-[#203B35]/12 bg-[#EFECE2]/40 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#203B35]">
                  Role #{idx + 1}
                </span>
                {roles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveRole(idx)}
                    className="rounded-full p-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                    title="Remove role"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2 space-y-1">
                  <label className="block text-xs font-medium text-[#203B35]">
                    Role Title <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={role.title}
                    onChange={(e) => handleRoleChange(idx, "title", e.target.value)}
                    placeholder="e.g. 2D Animator, Makeup Artist, Sound Engineer"
                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#203B35]">
                    Quantity Needed
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={role.quantityNeeded}
                    onChange={(e) => handleRoleChange(idx, "quantityNeeded", parseInt(e.target.value, 10) || 1)}
                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#203B35]">
                    Expected Responsibilities
                  </label>
                  <textarea
                    rows={2}
                    value={role.responsibilities}
                    onChange={(e) => handleRoleChange(idx, "responsibilities", e.target.value)}
                    placeholder="Specific contributions (e.g. design 3 character costumes, handle live audio capture)..."
                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#203B35]">
                    Required Skills
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={skillInputs[idx] || ""}
                      onChange={(e) =>
                        setSkillInputs((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSkillToRole(idx);
                        }
                      }}
                      placeholder="Add skill (press Enter)..."
                      className="flex-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSkillToRole(idx)}
                      className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2]"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {role.skills.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECE2] border border-[#203B35]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]"
                      >
                        {s}
                        <button
                          type="button"
                          onClick={() => handleRemoveSkillFromRole(idx, s)}
                          className="hover:text-rose-600 transition-colors"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compensation config for this role */}
              <div className="rounded-xl bg-[#FAF8F3] border border-[#203B35]/10 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-[#203B35]">
                  <span className="flex items-center gap-1.5">
                    <DollarSign className="h-3.5 w-3.5 text-[#203B35]" />
                    Compensation Terms for Role
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#5D635F] mb-1">
                      Type
                    </label>
                    <select
                      value={role.compensationType}
                      onChange={(e) =>
                        handleRoleChange(idx, "compensationType", e.target.value as any)
                      }
                      className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                    >
                      <option value="Fixed">Fixed Amount</option>
                      <option value="Negotiable">Negotiable</option>
                      <option value="Unpaid">Unpaid / Creative Exchange</option>
                    </select>
                  </div>

                  {role.compensationType !== "Unpaid" && (
                    <div>
                      <label className="block text-[11px] font-medium text-[#5D635F] mb-1">
                        Amount ({role.compensationCurrency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={role.compensationAmount}
                        onChange={(e) =>
                          handleRoleChange(idx, "compensationAmount", e.target.value)
                        }
                        placeholder="e.g. 25000"
                        className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                      />
                    </div>
                  )}

                  {role.compensationType !== "Unpaid" && (
                    <div>
                      <label className="block text-[11px] font-medium text-[#5D635F] mb-1">
                        Rate Distribution
                      </label>
                      <select
                        value={role.compensationRateType}
                        onChange={(e) =>
                          handleRoleChange(idx, "compensationRateType", e.target.value as any)
                        }
                        className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
                      >
                        <option value="PerPerson">Per Creator (Each)</option>
                        <option value="Total">Total Budget for this Role</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 4: Participation Guidelines & External Compensation Notice */}
      <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 space-y-4 shadow-sm">
        <div className="border-b border-[#203B35]/08 pb-4">
          <h2 className="font-serif text-xl font-normal text-[#203B35]">
            4. Participation Guidelines & Terms
          </h2>
          <p className="text-[13px] text-[#5D635F] mt-1 leading-relaxed">
            Share expectations on deadlines, communication availability, and working style.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#203B35]">
            Participation Guidelines & Expectations
          </label>
          <textarea
            rows={3}
            value={guidelines}
            onChange={(e) => setGuidelines(e.target.value)}
            placeholder="e.g. Looking for creators based in Kathmandu or open to remote syncs on weekends. Please ensure you have Discord or WhatsApp for voice coordination..."
            className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
          />
        </div>

        {/* Stakeholder Policy Disclaimer */}
        <div className="rounded-xl bg-[#FAF8F3] border border-[#203B35]/15 p-4 text-xs text-[#282B2A]/85 leading-relaxed space-y-1">
          <div className="font-semibold text-[#203B35] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-[#9DB5A5]" />
            CreativeSpace Collaboration & Financial Boundary Notice
          </div>
          <p className="text-[11.5px] text-[#5D635F]">
            CreativeSpace facilitates discovery, role applications, direct owner invitations, and accepted-collaborator communication. All creative production organization and compensation payments take place directly and externally between creators. CreativeSpace does not collect, escrow, verify, or refund compensation.
          </p>
        </div>
      </div>

      {/* Form Submission Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-[#203B35]/10">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-full sm:w-auto rounded-full px-5 py-2.5 text-xs font-medium text-[#282B2A]/80 hover:text-[#203B35] hover:bg-[#203B35]/5 transition-colors"
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSubmit("Draft")}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-6 py-2.5 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] hover:border-[#203B35] transition-all disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>Save as Draft (Private)</span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSubmit("Recruiting")}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#203B35] px-6 py-2.5 text-xs font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-all shadow-sm disabled:opacity-50"
        >
          <Send className="h-4 w-4 text-[#9DB5A5]" />
          <span>{submitting ? "Publishing..." : "Publish to Community (Recruiting)"}</span>
        </button>
      </div>
    </div>
  );
}
