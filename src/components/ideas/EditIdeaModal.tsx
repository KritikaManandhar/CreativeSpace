"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  X,
  Plus,
  Minus,
  Trash2,
  AlertCircle,
  Image as ImageIcon,
  Upload,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Layers,
  Users,
  ExternalLink,
  Briefcase,
  XCircle,
  Clock,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { IDEA_CATEGORIES } from "./CreateIdeaModal";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import { uploadPublicFileToUploadcare, isUploadcareCdnUrl } from "@/lib/uploadcare-client";

export interface EditIdeaRoleData {
  id: string;
  title: string;
  description?: string | null;
  skills: string[];
  quantityNeeded: number;
  acceptedCount: number;
  compensationType: string;
  compensationAmount: number | null;
  compensationCurrency: string;
  compensationRateType: string;
  status?: "Open" | "Filled" | "Closed";
  roleIds?: string[];
  unfilledRoleIds?: string[];
}

export interface EditIdeaData {
  id: string;
  title: string;
  description: string;
  category: string;
  coverImage?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string | Date;
  updatedAt: string | Date;
  roles: EditIdeaRoleData[];
  participants?: Array<{
    id: string;
    userId: string;
    roleId: string;
    roleTitle: string;
    joinedAt: string | Date;
    user: {
      id: string;
      username: string;
      displayName: string;
      avatarUrl?: string | null;
    };
  }>;
  pendingApplicationsCount?: number;
}

export interface EditIdeaApplicationData {
  id: string;
  roleId: string;
  role: {
    id: string;
    title: string;
    compensationType: string;
    compensationAmount: number | null;
    compensationCurrency: string;
    compensationRateType: string;
  };
  applicant: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    disciplines?: string[];
  };
  message: string;
  skillsAndExperience?: string | null;
  contribution?: string | null;
  proposedAmount?: number | null;
  proposedExplanation?: string | null;
  agreedAmount?: number | null;
  negotiationStatus: string;
  status: string;
  createdAt: string | Date;
}

interface EditIdeaModalProps {
  idea: EditIdeaData | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateIdea: (updatedIdea: EditIdeaData) => void;
  onRequestsUpdated?: () => void;
}

const STATUS_META: Record<
  EditIdeaData["status"],
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    description: string;
  }
> = {
  Draft: {
    label: "Draft",
    badgeClass: "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15",
    dotClass: "bg-[#5D635F]",
    description: "Private draft — only visible to you until published.",
  },
  Recruiting: {
    label: "Recruiting",
    badgeClass: "bg-[#4E9F76]/15 text-[#1F5C41] border-[#4E9F76]/30",
    dotClass: "bg-[#2E7D5B]",
    description: "Publicly visible and accepting collaborator applications.",
  },
  InProgress: {
    label: "In Progress",
    badgeClass: "bg-[#E5A93C]/20 text-[#7A5210] border-[#E5A93C]/40",
    dotClass: "bg-[#C68B22]",
    description: "Collaboration has started; open roles remain visible.",
  },
  Completed: {
    label: "Completed",
    badgeClass: "bg-[#203B35] text-[#FAF8F3] border-[#203B35]",
    dotClass: "bg-[#E5A93C]",
    description: "Finished collaboration showcased on creator profiles.",
  },
  Archived: {
    label: "Archived",
    badgeClass: "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15",
    dotClass: "bg-[#92958F]",
    description: "Hidden from active discovery while preserving history.",
  },
};

const NEXT_STATUS_OPTIONS: Record<
  EditIdeaData["status"],
  Array<{ target: EditIdeaData["status"]; label: string; style: string }>
> = {
  Draft: [
    {
      target: "Recruiting",
      label: "Publish Idea (Recruiting)",
      style: "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26]",
    },
  ],
  Recruiting: [
    {
      target: "InProgress",
      label: "Move to In Progress",
      style: "bg-[#E5A93C] text-[#203B35] hover:bg-[#D4972C]",
    },
    {
      target: "Archived",
      label: "Archive",
      style: "bg-[#EFECE2] text-[#5D635F] hover:bg-[#E2DDD0]",
    },
  ],
  InProgress: [
    {
      target: "Completed",
      label: "Mark Completed",
      style: "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26]",
    },
    {
      target: "Recruiting",
      label: "Back to Recruiting",
      style: "bg-white border border-[#203B35]/15 text-[#203B35] hover:bg-[#EFECE2]",
    },
    {
      target: "Archived",
      label: "Archive",
      style: "bg-[#EFECE2] text-[#5D635F] hover:bg-[#E2DDD0]",
    },
  ],
  Completed: [
    {
      target: "InProgress",
      label: "Reopen In Progress",
      style: "bg-white border border-[#203B35]/15 text-[#203B35] hover:bg-[#EFECE2]",
    },
    {
      target: "Archived",
      label: "Archive",
      style: "bg-[#EFECE2] text-[#5D635F] hover:bg-[#E2DDD0]",
    },
  ],
  Archived: [
    {
      target: "InProgress",
      label: "Restore to In Progress",
      style: "bg-[#203B35] text-[#FAF8F3] hover:bg-[#162A26]",
    },
  ],
};

interface RoleDraft {
  title: string;
  description: string;
  skills: string[];
  quantityNeeded: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | "";
}

const EMPTY_NEW_ROLE: RoleDraft = {
  title: "",
  description: "",
  skills: [],
  quantityNeeded: 1,
  compensationType: "Negotiable",
  compensationAmount: "",
};

function toCompensationType(raw: string): "Fixed" | "Negotiable" | "Unpaid" {
  if (raw === "Fixed" || raw === "Unpaid" || raw === "Negotiable") return raw;
  return "Negotiable";
}

export function EditIdeaModal({
  idea,
  isOpen,
  onClose,
  onUpdateIdea,
  onRequestsUpdated,
}: EditIdeaModalProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"details" | "roles" | "requests">("details");

  // Concept fields
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(IDEA_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState<string | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  // Save/status feedback
  const [savingDetails, setSavingDetails] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Role edit / add state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<RoleDraft>(EMPTY_NEW_ROLE);
  const [roleSkillInput, setRoleSkillInput] = useState("");
  const [savingRole, setSavingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<NonNullable<EditIdeaData["participants"]>>([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);

  const [showAddRole, setShowAddRole] = useState(false);
  const [newRole, setNewRole] = useState<RoleDraft>({ ...EMPTY_NEW_ROLE });
  const [newRoleSkillInput, setNewRoleSkillInput] = useState("");
  const [addingRole, setAddingRole] = useState(false);

  // Requests / applications state for this idea
  const [ideaRequests, setIdeaRequests] = useState<EditIdeaApplicationData[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestsFilter, setRequestsFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");
  const [decidingAppId, setDecidingAppId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync form state whenever the modal opens or idea changes
  useEffect(() => {
    if (isOpen && idea) {
      setTitle(idea.title || "");
      setCategory(idea.category || IDEA_CATEGORIES[0]);
      setDescription(idea.description || "");
      setCoverImage(idea.coverImage || "");
      setCoverPreviewError(false);
      setCoverUploadError(null);
      setCoverFileName(null);
      setError(null);
      setSuccessMsg(null);
      setEditingRoleId(null);
      setShowAddRole(false);
      setNewRole({ ...EMPTY_NEW_ROLE });
      setNewRoleSkillInput("");
      setActiveTab("details");
      setParticipants(idea.participants || []);
      setRequestsFilter("all");
    }
  }, [isOpen, idea?.id]);

  // Keep participants synced if parent prop updates
  useEffect(() => {
    if (isOpen && idea?.participants) {
      setParticipants(idea.participants);
    }
  }, [isOpen, idea?.participants]);

  // Fetch latest idea details (including role-assigned participants) when modal opens
  useEffect(() => {
    if (!isOpen || !idea?.id || idea.id.startsWith("idea-")) return;
    let cancelled = false;
    setLoadingParticipants(true);
    fetch(`/api/ideas/${idea.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.data) return;
        const freshParticipants = Array.isArray(json.data.participants)
          ? json.data.participants.map((p: any) => ({
              id: p.id,
              userId: p.userId,
              roleId: p.roleId,
              roleTitle: p.role?.title || p.roleTitle || "Collaborator",
              joinedAt: p.joinedAt,
              user: p.user,
            }))
          : [];
        setParticipants(freshParticipants);
      })
      .catch(() => {
        // Retain initial participants on network error
      })
      .finally(() => {
        if (!cancelled) setLoadingParticipants(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, idea?.id]);

  // Fetch collaboration requests / applications for this idea
  const fetchIdeaRequests = async () => {
    if (!idea?.id || idea.id.startsWith("idea-")) {
      setIdeaRequests([]);
      return;
    }
    setLoadingRequests(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/applications`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setIdeaRequests(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !idea?.id || idea.id.startsWith("idea-")) {
      setIdeaRequests([]);
      return;
    }
    let cancelled = false;
    setLoadingRequests(true);
    fetch(`/api/ideas/${idea.id}/applications`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        setIdeaRequests(Array.isArray(json?.data) ? json.data : []);
      })
      .catch(() => {
        if (!cancelled) setIdeaRequests([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRequests(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, idea?.id]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingDetails && !changingStatus && !savingRole && !addingRole) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, savingDetails, changingStatus, savingRole, addingRole, onClose]);

  if (!isOpen || !idea || !mounted) return null;

  const consolidatedRoles = consolidateIdeaRoles(idea.roles || []);
  const statusInfo = STATUS_META[idea.status] || STATUS_META.Draft;
  const statusTransitions = NEXT_STATUS_OPTIONS[idea.status] || [];
  const canEditRoles = idea.status !== "Completed" && idea.status !== "Archived";
  const pendingRequestsCount = ideaRequests.filter((r) => r.status === "Pending").length;

  const handleRequestDecision = async (applicationId: string, action: "accept" | "reject") => {
    if (!idea?.id) return;
    setDecidingAppId(applicationId);
    setError(null);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/applications/${applicationId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || `Failed to ${action} request`);
      }

      await fetchIdeaRequests();

      // Refresh idea roles & participants so accepted counts stay in sync
      const ideaRes = await fetch(`/api/ideas/${idea.id}`, { cache: "no-store" });
      if (ideaRes.ok) {
        const ideaJson = await ideaRes.json();
        if (ideaJson?.data) {
          const freshParticipants = Array.isArray(ideaJson.data.participants)
            ? ideaJson.data.participants.map((p: any) => ({
                id: p.id,
                userId: p.userId,
                roleId: p.roleId,
                roleTitle: p.role?.title || p.roleTitle || "Collaborator",
                joinedAt: p.joinedAt,
                user: p.user,
              }))
            : participants;
          setParticipants(freshParticipants);
          onUpdateIdea({
            ...idea,
            roles: ideaJson.data.roles || idea.roles,
            participants: freshParticipants,
            pendingApplicationsCount: Math.max(
              0,
              (idea.pendingApplicationsCount ?? pendingRequestsCount) - 1
            ),
          });
        }
      }

      onRequestsUpdated?.();
      notifyIdeasUpdated();
      showToast(action === "accept" ? "Collaboration request accepted." : "Collaboration request declined.");
    } catch (err: any) {
      setError(err.message || "Could not update collaboration request");
    } finally {
      setDecidingAppId(null);
    }
  };

  const showToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const notifyIdeasUpdated = () => {
    try {
      window.localStorage.setItem("creativespace:ideas-updated-at", String(Date.now()));
    } catch {
      // Ignore storage access errors
    }
    router.refresh();
  };

  const handleCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCoverUploadError(null);
    setIsUploadingCover(true);

    try {
      const uploaded = await uploadPublicFileToUploadcare(file, {
        kind: "image",
        maxBytes: 10 * 1024 * 1024,
      });
      setCoverImage(uploaded.url);
      setCoverFileName(file.name);
      setCoverPreviewError(false);
    } catch (err: any) {
      setCoverUploadError(
        err?.message || "Failed to upload cover image. Please select a valid PNG, JPG, WebP, or GIF file."
      );
    } finally {
      setIsUploadingCover(false);
    }
  };

  const saveIdeaDetails = async (
    baseIdea: EditIdeaData = idea
  ): Promise<EditIdeaData | null> => {
    setError(null);
    setSuccessMsg(null);

    if (title.trim().length < 3) {
      setError("Idea title must be at least 3 characters.");
      return null;
    }
    if (!category.trim()) {
      setError("Please select a category.");
      return null;
    }
    if (description.trim().length < 10) {
      setError("Description must be at least 10 characters.");
      return null;
    }

    setSavingDetails(true);
    try {
      const res = await fetch(`/api/ideas/${baseIdea.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category: category.trim(),
          description: description.trim(),
          coverImage: coverImage.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to update idea.");
      }

      const updated = json.data || {};
      const nextIdea: EditIdeaData = {
        ...baseIdea,
        participants,
        title: updated.title ?? title.trim(),
        category: updated.category ?? category.trim(),
        description: updated.description ?? description.trim(),
        coverImage: updated.coverImage !== undefined ? updated.coverImage : (coverImage.trim() || null),
        updatedAt: updated.updatedAt || new Date().toISOString(),
        roles: Array.isArray(updated.roles) ? updated.roles : baseIdea.roles,
      };
      onUpdateIdea(nextIdea);
      notifyIdeasUpdated();
      showToast("Idea details saved.");
      return nextIdea;
    } catch (err: any) {
      setError(err.message || "Failed to save changes.");
      return null;
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedDetails = await saveIdeaDetails(idea);
    if (!updatedDetails) return;

    if (editingRoleId) {
      const targetRole = consolidatedRoles.find((r) => r.id === editingRoleId);
      if (targetRole) {
        await handleSaveRoleEdit(targetRole, updatedDetails);
      }
    } else if (
      showAddRole &&
      canEditRoles &&
      (newRole.title.trim().length > 0 ||
        newRole.description.trim().length > 0 ||
        newRole.skills.length > 0)
    ) {
      await submitAddRole(updatedDetails);
    }
  };

  const handleStatusChange = async (newStatus: EditIdeaData["status"]) => {
    setError(null);
    setSuccessMsg(null);
    setChangingStatus(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to update status.");
      }
      onUpdateIdea({
        ...idea,
        status: newStatus,
        updatedAt: json?.data?.updatedAt || new Date().toISOString(),
      });
      notifyIdeasUpdated();
      showToast(`Status updated to ${STATUS_META[newStatus].label}.`);
    } catch (err: any) {
      setError(err.message || "Could not change status.");
    } finally {
      setChangingStatus(false);
    }
  };

  const startEditingRole = (role: EditIdeaRoleData) => {
    setError(null);
    setShowAddRole(false);
    setEditingRoleId(role.id);
    setRoleSkillInput("");
    setRoleDraft({
      title: role.title,
      description: role.description || "",
      skills: [...(role.skills || [])],
      quantityNeeded: role.quantityNeeded || 1,
      compensationType: toCompensationType(role.compensationType),
      compensationAmount:
        role.compensationType === "Fixed" && role.compensationAmount != null
          ? Number(role.compensationAmount)
          : "",
    });
  };

  const handleAddDraftSkill = (rawSkill: string) => {
    const trimmed = rawSkill.trim().replace(/,$/, "");
    if (!trimmed) return;
    if (!roleDraft.skills.includes(trimmed)) {
      setRoleDraft((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
    }
    setRoleSkillInput("");
  };

  const handleSaveRoleEdit = async (
    role: EditIdeaRoleData,
    baseIdea: EditIdeaData = idea
  ): Promise<EditIdeaData | null> => {
    setError(null);
    if (roleDraft.title.trim().length < 2) {
      setError("Role title must be at least 2 characters.");
      return null;
    }
    if (
      roleDraft.compensationType === "Fixed" &&
      (!roleDraft.compensationAmount || Number(roleDraft.compensationAmount) <= 0)
    ) {
      setError("Fixed compensation requires an amount greater than 0 NPR.");
      return null;
    }

    setSavingRole(true);
    try {
      const payload = {
        title: roleDraft.title.trim(),
        description: roleDraft.description.trim() || null,
        skills: roleDraft.skills,
        quantityNeeded: roleDraft.quantityNeeded,
        compensationType: roleDraft.compensationType,
        compensationAmount:
          roleDraft.compensationType === "Fixed" ? Number(roleDraft.compensationAmount) : null,
        compensationCurrency: "NPR",
        compensationRateType: "PerPerson",
      };

      const res = await fetch(`/api/ideas/${baseIdea.id}/roles/${role.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to update role.");
      }

      const duplicateUnfilledIds = (role.unfilledRoleIds || []).filter((id) => id !== role.id);
      const removedDupIds = new Set<string>();
      for (const dupId of duplicateUnfilledIds) {
        const delRes = await fetch(`/api/ideas/${baseIdea.id}/roles/${dupId}`, {
          method: "DELETE",
        });
        if (delRes.ok) {
          removedDupIds.add(dupId);
        }
      }

      const otherFilledIds = (role.roleIds || []).filter(
        (id) => id !== role.id && !removedDupIds.has(id)
      );
      for (const filledId of otherFilledIds) {
        await fetch(`/api/ideas/${baseIdea.id}/roles/${filledId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title,
            description: payload.description,
            skills: payload.skills,
            compensationType: payload.compensationType,
            compensationAmount: payload.compensationAmount,
            compensationCurrency: payload.compensationCurrency,
            compensationRateType: payload.compensationRateType,
          }),
        });
      }

      const updatedRole = json.data;
      const targetIds = new Set(role.roleIds && role.roleIds.length > 0 ? role.roleIds : [role.id]);
      const nextIdea: EditIdeaData = {
        ...baseIdea,
        roles: (baseIdea.roles || [])
          .filter((r) => !removedDupIds.has(r.id))
          .map((r) =>
            targetIds.has(r.id)
              ? {
                  ...r,
                  title: updatedRole.title ?? roleDraft.title.trim(),
                  description:
                    updatedRole.description !== undefined
                      ? updatedRole.description
                      : roleDraft.description.trim() || null,
                  skills: updatedRole.skills ?? roleDraft.skills,
                  quantityNeeded:
                    r.id === role.id
                      ? updatedRole.quantityNeeded ?? roleDraft.quantityNeeded
                      : r.quantityNeeded,
                  compensationType: updatedRole.compensationType ?? roleDraft.compensationType,
                  compensationAmount:
                    updatedRole.compensationAmount !== undefined
                      ? updatedRole.compensationAmount
                      : roleDraft.compensationType === "Fixed"
                      ? Number(roleDraft.compensationAmount)
                      : null,
                  roleIds: r.roleIds?.filter((id) => !removedDupIds.has(id)),
                  unfilledRoleIds: r.unfilledRoleIds?.filter((id) => !removedDupIds.has(id)),
                }
              : r
          ),
        updatedAt: new Date().toISOString(),
      };
      onUpdateIdea(nextIdea);
      notifyIdeasUpdated();
      setEditingRoleId(null);
      showToast("Role updated.");
      return nextIdea;
    } catch (err: any) {
      setError(err.message || "Failed to update role.");
      return null;
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (role: EditIdeaRoleData) => {
    setError(null);
    const idsToDelete =
      role.unfilledRoleIds && role.unfilledRoleIds.length > 0
        ? role.unfilledRoleIds
        : [role.id];

    setDeletingRoleId(role.id);
    try {
      for (const roleId of idsToDelete) {
        const res = await fetch(`/api/ideas/${idea.id}/roles/${roleId}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error?.message || "Failed to remove role.");
        }
      }

      const deletedSet = new Set(idsToDelete);
      onUpdateIdea({
        ...idea,
        roles: (idea.roles || []).filter((r) => !deletedSet.has(r.id)),
        updatedAt: new Date().toISOString(),
      });
      notifyIdeasUpdated();
      if (editingRoleId === role.id) {
        setEditingRoleId(null);
      }
      showToast("Role removed.");
    } catch (err: any) {
      setError(err.message || "Failed to remove role.");
    } finally {
      setDeletingRoleId(null);
    }
  };

  const handleAddNewRoleSkill = (rawSkill: string) => {
    const trimmed = rawSkill.trim().replace(/,$/, "");
    if (!trimmed) return;
    if (!newRole.skills.includes(trimmed)) {
      setNewRole((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
    }
    setNewRoleSkillInput("");
  };

  const submitAddRole = async (
    baseIdea: EditIdeaData = idea
  ): Promise<EditIdeaData | null> => {
    setError(null);
    if (newRole.title.trim().length < 2) {
      setError("Role title must be at least 2 characters.");
      return null;
    }
    if (
      newRole.compensationType === "Fixed" &&
      (!newRole.compensationAmount || Number(newRole.compensationAmount) <= 0)
    ) {
      setError("Fixed compensation requires an amount greater than 0 NPR.");
      return null;
    }

    setAddingRole(true);
    try {
      const res = await fetch(`/api/ideas/${baseIdea.id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newRole.title.trim(),
          description: newRole.description.trim() || null,
          skills: newRole.skills,
          quantityNeeded: newRole.quantityNeeded,
          compensationType: newRole.compensationType,
          compensationAmount:
            newRole.compensationType === "Fixed" ? Number(newRole.compensationAmount) : null,
          compensationCurrency: "NPR",
          compensationRateType: "PerPerson",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to add role.");
      }

      const createdRole: EditIdeaRoleData = {
        ...json.data,
        acceptedCount: 0,
        status: "Open",
      };
      const nextIdea: EditIdeaData = {
        ...baseIdea,
        roles: [...(baseIdea.roles || []), createdRole],
        updatedAt: new Date().toISOString(),
      };
      onUpdateIdea(nextIdea);
      notifyIdeasUpdated();
      setNewRole({ ...EMPTY_NEW_ROLE });
      setNewRoleSkillInput("");
      setShowAddRole(false);
      showToast("New role added.");
      return nextIdea;
    } catch (err: any) {
      setError(err.message || "Failed to add role.");
      return null;
    } finally {
      setAddingRole(false);
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAddRole(idea);
  };

  const handleSaveRolesSection = async () => {
    setError(null);
    setSuccessMsg(null);

    let nextIdea: EditIdeaData = idea;
    let performedSave = false;

    if (editingRoleId) {
      const targetRole = consolidatedRoles.find((r) => r.id === editingRoleId);
      if (targetRole) {
        const updated = await handleSaveRoleEdit(targetRole, nextIdea);
        if (!updated) return;
        nextIdea = updated;
        performedSave = true;
      }
    } else if (
      showAddRole &&
      canEditRoles &&
      (newRole.title.trim().length > 0 ||
        newRole.description.trim().length > 0 ||
        newRole.skills.length > 0)
    ) {
      const updated = await submitAddRole(nextIdea);
      if (!updated) return;
      nextIdea = updated;
      performedSave = true;
    }

    const detailsDirty =
      title.trim() !== (nextIdea.title || "").trim() ||
      category.trim() !== (nextIdea.category || IDEA_CATEGORIES[0]).trim() ||
      description.trim() !== (nextIdea.description || "").trim() ||
      (coverImage.trim() || null) !== (nextIdea.coverImage?.trim() || null);

    if (detailsDirty) {
      const updated = await saveIdeaDetails(nextIdea);
      if (!updated) return;
      performedSave = true;
    }

    if (!performedSave) {
      notifyIdeasUpdated();
      showToast("Role changes saved.");
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#203B35]/60 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !savingDetails && !changingStatus) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-3xl bg-[#FAF8F3] rounded-3xl shadow-2xl border border-[#203B35]/15 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-white/90 border-b border-[#203B35]/10 px-6 sm:px-8 pt-6 pb-5 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#2E7D5B]">
                  <CelestialSpark className="h-3 w-3" />
                  <span>Edit Creative Idea</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusInfo.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dotClass}`} />
                  {statusInfo.label}
                </span>
              </div>
              <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#203B35] tracking-tight truncate">
                {idea.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={savingDetails || changingStatus}
              className="rounded-full p-2 text-[#5D635F] hover:text-[#203B35] hover:bg-[#EFECE2] transition-colors shrink-0 disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Section Tabs */}
          <div className="mt-5 flex items-center gap-2 border-b border-[#203B35]/10 -mb-5 pb-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab("details");
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "details"
                  ? "border-[#203B35] text-[#203B35]"
                  : "border-transparent text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Concept & Status</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("roles");
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "roles"
                  ? "border-[#203B35] text-[#203B35]"
                  : "border-transparent text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Roles ({consolidatedRoles.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("requests");
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
                activeTab === "requests"
                  ? "border-[#203B35] text-[#203B35]"
                  : "border-transparent text-[#5D635F] hover:text-[#203B35]"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Requests ({ideaRequests.length})</span>
              {pendingRequestsCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E5A93C] px-1 text-[10px] font-bold text-[#203B35]">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Alerts */}
        {(error || successMsg) && (
          <div className="px-6 sm:px-8 pt-4 shrink-0">
            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && !error && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#4E9F76]/30 bg-[#4E9F76]/10 px-4 py-2.5 text-sm font-medium text-[#1F5C41]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2E7D5B]" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
          {activeTab === "details" && (
            <form id="edit-idea-details-form" onSubmit={handleSaveDetails} className="space-y-6">
              {/* Lifecycle Status Control */}
              <div className="rounded-2xl border border-[#203B35]/10 bg-white p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[#2E7D5B]" />
                      <span className="text-sm font-bold text-[#203B35]">Idea Status</span>
                    </div>
                    <p className="text-xs text-[#5D635F] mt-0.5">{statusInfo.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {statusTransitions.map((opt) => (
                      <button
                        key={opt.target}
                        type="button"
                        disabled={changingStatus}
                        onClick={() => handleStatusChange(opt.target)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${opt.style}`}
                      >
                        {changingStatus && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-sm font-bold text-[#203B35] mb-1.5">
                  Idea Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={150}
                  placeholder="e.g. A Fantasy Animation Short Film"
                  className="w-full rounded-2xl border border-[#203B35]/15 bg-white px-4 py-3 text-sm text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/10"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-bold text-[#203B35] mb-2">
                  Category <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {IDEA_CATEGORIES.map((cat) => {
                    const selected = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold border transition-all ${
                          selected
                            ? "bg-[#203B35] text-[#FAF8F3] border-[#203B35] shadow-sm"
                            : "bg-white text-[#5D635F] border-[#203B35]/15 hover:border-[#203B35]/35 hover:text-[#203B35]"
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 text-[#E5A93C]" />}
                        <span>{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-bold text-[#203B35]">
                    Creative Concept Description <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] font-medium text-[#5D635F]">
                    {description.trim().length} / 5000 chars
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={5000}
                  placeholder="Describe the creative concept, goals, visual/audio direction, and what collaborators will build together..."
                  className="w-full rounded-2xl border border-[#203B35]/15 bg-white px-4 py-3 text-sm text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none focus:ring-2 focus:ring-[#203B35]/10 resize-y"
                />
              </div>

              {/* Cover Image URL + Upload */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="block text-sm font-bold text-[#203B35]">
                      Cover Image <span className="font-normal text-[#5D635F]">(Optional)</span>
                    </label>
                    <p className="text-[11px] text-[#5D635F]">
                      Upload an image (PNG, JPG, WebP, max 10MB) or paste an image URL.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleCoverFileSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingCover || savingDetails}
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECE2] hover:bg-[#E5DEC9] px-3.5 py-2 text-xs font-bold text-[#203B35] transition-colors border border-[#203B35]/12 disabled:opacity-50"
                    >
                      {isUploadingCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isUploadingCover
                          ? "Uploading..."
                          : coverImage
                          ? "Replace Image"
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
                        className="inline-flex items-center gap-1 rounded-full bg-red-50 hover:bg-red-100 px-3 py-2 text-xs font-semibold text-red-700 transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {!coverImage.startsWith("data:") && !(Boolean(coverFileName) && isUploadcareCdnUrl(coverImage)) ? (
                  <div className="relative">
                    <ImageIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#92958F]" />
                    <input
                      type="url"
                      value={coverImage}
                      onChange={(e) => {
                        setCoverImage(e.target.value);
                        setCoverFileName(null);
                        setCoverPreviewError(false);
                        setCoverUploadError(null);
                      }}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] pl-10 pr-4 py-2.5 text-sm text-[#203B35] placeholder:text-[#92958F] focus:border-[#203B35] focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl bg-[#EFECE2]/60 px-3.5 py-2 text-xs text-[#203B35]">
                    <span className="truncate font-medium">
                      Uploaded image{coverFileName ? `: ${coverFileName}` : ""}
                    </span>
                  </div>
                )}

                {coverUploadError && (
                  <p className="text-xs text-red-600">{coverUploadError}</p>
                )}

                {coverImage.trim() && !coverPreviewError && (
                  <div className="relative h-44 w-full overflow-hidden rounded-xl border border-[#203B35]/10 bg-[#EFECE2]">
                    <img
                      src={coverImage.trim()}
                      alt="Cover preview"
                      className="h-full w-full object-cover"
                      onError={() => setCoverPreviewError(true)}
                    />
                  </div>
                )}
                {coverPreviewError && (
                  <p className="text-xs text-amber-700">
                    Unable to preview this image URL. Check that it points directly to an image.
                  </p>
                )}
              </div>
            </form>
          )}

          {activeTab === "roles" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#203B35]">
                    Collaborator Roles
                  </h3>
                  <p className="text-xs text-[#5D635F]">
                    Edit role requirements, add new roles, or remove unfilled roles.
                  </p>
                </div>

                {canEditRoles && !showAddRole && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddRole(true);
                      setEditingRoleId(null);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-bold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Role</span>
                  </button>
                )}
              </div>

              {!canEditRoles && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                  Roles cannot be added or modified while this Idea is {statusInfo.label}.
                </div>
              )}

              {/* Add New Role Form */}
              {showAddRole && canEditRoles && (
                <form
                  onSubmit={handleAddRole}
                  className="rounded-2xl border-2 border-[#203B35]/20 bg-white p-5 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif text-base font-bold text-[#203B35]">
                      Add Collaborator Role
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowAddRole(false)}
                      className="text-xs font-semibold text-[#5D635F] hover:text-[#203B35]"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#203B35] mb-1">
                        Role Title <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={newRole.title}
                        onChange={(e) => setNewRole((p) => ({ ...p, title: e.target.value }))}
                        placeholder="e.g. Sound Designer"
                        className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#203B35] mb-1">
                        Needed
                      </label>
                      <div className="flex items-center justify-between rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setNewRole((p) => ({
                              ...p,
                              quantityNeeded: Math.max(1, p.quantityNeeded - 1),
                            }))
                          }
                          className="rounded-lg p-1.5 text-[#5D635F] hover:bg-white hover:text-[#203B35]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-sm font-bold text-[#203B35]">
                          {newRole.quantityNeeded}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setNewRole((p) => ({
                              ...p,
                              quantityNeeded: p.quantityNeeded + 1,
                            }))
                          }
                          className="rounded-lg p-1.5 text-[#5D635F] hover:bg-white hover:text-[#203B35]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#203B35] mb-1">
                      Role Description
                    </label>
                    <textarea
                      rows={2}
                      value={newRole.description}
                      onChange={(e) => setNewRole((p) => ({ ...p, description: e.target.value }))}
                      placeholder="What will this collaborator create or contribute?"
                      className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#203B35] mb-1">
                      Required Skills
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {newRole.skills.map((sk) => (
                        <span
                          key={sk}
                          className="inline-flex items-center gap-1 rounded-full bg-[#EFECE2] px-2.5 py-1 text-xs font-medium text-[#203B35]"
                        >
                          {sk}
                          <button
                            type="button"
                            onClick={() =>
                              setNewRole((p) => ({
                                ...p,
                                skills: p.skills.filter((s) => s !== sk),
                              }))
                            }
                            className="text-[#5D635F] hover:text-red-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newRoleSkillInput}
                        onChange={(e) => setNewRoleSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault();
                            handleAddNewRoleSkill(newRoleSkillInput);
                          }
                        }}
                        placeholder="Type a skill and press Enter"
                        className="flex-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddNewRoleSkill(newRoleSkillInput)}
                        className="rounded-xl bg-[#EFECE2] px-3 py-2 text-xs font-bold text-[#203B35] hover:bg-[#E5DEC9]"
                      >
                        Add Skill
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#203B35] mb-1">
                        Compensation Arrangement
                      </label>
                      <select
                        value={newRole.compensationType}
                        onChange={(e) =>
                          setNewRole((p) => ({
                            ...p,
                            compensationType: e.target.value as "Fixed" | "Negotiable" | "Unpaid",
                            compensationAmount:
                              e.target.value === "Fixed" ? p.compensationAmount : "",
                          }))
                        }
                        className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                      >
                        <option value="Negotiable">Open to negotiation</option>
                        <option value="Fixed">Fixed amount (NPR)</option>
                        <option value="Unpaid">Unpaid / Credit & Portfolio</option>
                      </select>
                    </div>
                    {newRole.compensationType === "Fixed" && (
                      <div>
                        <label className="block text-xs font-bold text-[#203B35] mb-1">
                          Proposed Amount (NPR) <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={newRole.compensationAmount}
                          onChange={(e) =>
                            setNewRole((p) => ({
                              ...p,
                              compensationAmount:
                                e.target.value === "" ? "" : Number(e.target.value),
                            }))
                          }
                          placeholder="e.g. 5000"
                          className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddRole(false)}
                      className="rounded-full px-4 py-2 text-xs font-bold text-[#5D635F] hover:bg-[#EFECE2]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={addingRole}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-bold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50"
                    >
                      {addingRole && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Save New Role</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Existing Roles List */}
              {consolidatedRoles.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white/70 p-8 text-center">
                  <p className="text-sm font-semibold text-[#203B35]">No roles added yet</p>
                  <p className="text-xs text-[#5D635F] mt-1">
                    Add at least one collaborator role so creators know how they can contribute.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {consolidatedRoles.map((role) => {
                    const isEditingThis = editingRoleId === role.id;
                    const isUnfilled = role.acceptedCount === 0;
                    const roleIdSet = new Set(
                      role.roleIds && role.roleIds.length > 0 ? role.roleIds : [role.id]
                    );
                    const normalizedTitle = (role.title || "").trim().toLowerCase();
                    const assignedParticipants = participants.filter(
                      (p) =>
                        roleIdSet.has(p.roleId) ||
                        (normalizedTitle &&
                          (p.roleTitle || "").trim().toLowerCase() === normalizedTitle)
                    );
                    const compLabel =
                      role.compensationType === "Fixed" && role.compensationAmount
                        ? `NPR ${Number(role.compensationAmount).toLocaleString()}`
                        : role.compensationType === "Unpaid"
                        ? "Unpaid"
                        : "Open to negotiation";

                    return (
                      <div
                        key={role.id}
                        className="rounded-2xl border border-[#203B35]/12 bg-white p-4 sm:p-5 space-y-3"
                      >
                        {!isEditingThis ? (
                          <>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-serif text-base font-bold text-[#203B35]">
                                    {role.title}
                                  </h4>
                                  <span className="rounded-full bg-[#EFECE2] px-2.5 py-0.5 text-[11px] font-bold text-[#203B35]">
                                    {role.acceptedCount} / {role.quantityNeeded} assigned
                                  </span>
                                  <span className="rounded-full bg-[#FAF8F3] border border-[#203B35]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#5D635F]">
                                    {compLabel}
                                  </span>
                                </div>
                                {role.description && (
                                  <p className="text-xs text-[#5D635F] mt-1.5 leading-relaxed">
                                    {role.description}
                                  </p>
                                )}
                              </div>

                              {canEditRoles && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startEditingRole(role)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] hover:bg-[#EFECE2] px-3 py-1.5 text-xs font-bold text-[#203B35] transition-colors"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>Edit</span>
                                  </button>
                                  {isUnfilled && (
                                    <button
                                      type="button"
                                      disabled={deletingRoleId === role.id}
                                      onClick={() => handleDeleteRole(role)}
                                      className="inline-flex items-center gap-1 rounded-full bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors disabled:opacity-50"
                                      title="Remove unfilled role"
                                    >
                                      {deletingRoleId === role.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-3 w-3" />
                                      )}
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {role.skills && role.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {role.skills.map((sk) => (
                                  <span
                                    key={sk}
                                    className="rounded-full bg-[#FAF8F3] border border-[#203B35]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#5D635F]"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Assigned Collaborators */}
                            <div className="pt-2.5 border-t border-[#203B35]/10">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D635F] mb-2">
                                Assigned To
                              </p>
                              {assignedParticipants.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                  {assignedParticipants.map((p) => {
                                    const displayName =
                                      p.user?.displayName || p.user?.username || "Collaborator";
                                    const initials = displayName
                                      .split(/\s+/)
                                      .filter(Boolean)
                                      .slice(0, 2)
                                      .map((part) => part[0]?.toUpperCase() || "")
                                      .join("");
                                    return (
                                      <Link
                                        key={p.id}
                                        href={`/profile/${p.user?.username || ""}`}
                                        target="_blank"
                                        className="group inline-flex items-center gap-2 rounded-full border border-[#203B35]/12 bg-[#FAF8F3] hover:bg-[#EFECE2] pl-1.5 pr-3 py-1 transition-colors"
                                      >
                                        {p.user?.avatarUrl ? (
                                          <img
                                            src={p.user.avatarUrl}
                                            alt={displayName}
                                            className="h-6 w-6 rounded-full object-cover border border-[#203B35]/10"
                                          />
                                        ) : (
                                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#203B35] text-[10px] font-bold text-[#FAF8F3]">
                                            {initials || "C"}
                                          </span>
                                        )}
                                        <span className="text-xs font-semibold text-[#203B35]">
                                          {displayName}
                                        </span>
                                        {p.user?.username && (
                                          <span className="text-[11px] text-[#5D635F]">
                                            @{p.user.username}
                                          </span>
                                        )}
                                        <ExternalLink className="h-3 w-3 text-[#5D635F] group-hover:text-[#203B35]" />
                                      </Link>
                                    );
                                  })}
                                </div>
                              ) : loadingParticipants && role.acceptedCount > 0 ? (
                                <p className="text-xs text-[#5D635F] italic">
                                  Loading assigned collaborators...
                                </p>
                              ) : (
                                <p className="text-xs text-[#5D635F] italic">
                                  No collaborator assigned yet
                                </p>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-[#2E7D5B]">
                                Editing Role
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingRoleId(null)}
                                className="text-xs font-semibold text-[#5D635F] hover:text-[#203B35]"
                              >
                                Cancel
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-[#203B35] mb-1">
                                  Role Title
                                </label>
                                <input
                                  type="text"
                                  value={roleDraft.title}
                                  onChange={(e) =>
                                    setRoleDraft((p) => ({ ...p, title: e.target.value }))
                                  }
                                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-[#203B35] mb-1">
                                  Needed
                                </label>
                                <div className="flex items-center justify-between rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-2 py-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoleDraft((p) => ({
                                        ...p,
                                        quantityNeeded: Math.max(1, p.quantityNeeded - 1),
                                      }))
                                    }
                                    className="rounded-lg p-1.5 text-[#5D635F] hover:bg-white hover:text-[#203B35]"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="text-sm font-bold text-[#203B35]">
                                    {roleDraft.quantityNeeded}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoleDraft((p) => ({
                                        ...p,
                                        quantityNeeded: p.quantityNeeded + 1,
                                      }))
                                    }
                                    className="rounded-lg p-1.5 text-[#5D635F] hover:bg-white hover:text-[#203B35]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-[#203B35] mb-1">
                                Role Description
                              </label>
                              <textarea
                                rows={2}
                                value={roleDraft.description}
                                onChange={(e) =>
                                  setRoleDraft((p) => ({ ...p, description: e.target.value }))
                                }
                                className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-[#203B35] mb-1">
                                Required Skills
                              </label>
                              <div className="flex flex-wrap gap-1.5 mb-2">
                                {roleDraft.skills.map((sk) => (
                                  <span
                                    key={sk}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#EFECE2] px-2.5 py-1 text-xs font-medium text-[#203B35]"
                                  >
                                    {sk}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRoleDraft((p) => ({
                                          ...p,
                                          skills: p.skills.filter((s) => s !== sk),
                                        }))
                                      }
                                      className="text-[#5D635F] hover:text-red-600"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={roleSkillInput}
                                  onChange={(e) => setRoleSkillInput(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === ",") {
                                      e.preventDefault();
                                      handleAddDraftSkill(roleSkillInput);
                                    }
                                  }}
                                  placeholder="Type a skill and press Enter"
                                  className="flex-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddDraftSkill(roleSkillInput)}
                                  className="rounded-xl bg-[#EFECE2] px-3 py-2 text-xs font-bold text-[#203B35] hover:bg-[#E5DEC9]"
                                >
                                  Add Skill
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-[#203B35] mb-1">
                                  Compensation Arrangement
                                </label>
                                <select
                                  value={roleDraft.compensationType}
                                  onChange={(e) =>
                                    setRoleDraft((p) => ({
                                      ...p,
                                      compensationType: e.target.value as
                                        | "Fixed"
                                        | "Negotiable"
                                        | "Unpaid",
                                      compensationAmount:
                                        e.target.value === "Fixed" ? p.compensationAmount : "",
                                    }))
                                  }
                                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                                >
                                  <option value="Negotiable">Open to negotiation</option>
                                  <option value="Fixed">Fixed amount (NPR)</option>
                                  <option value="Unpaid">Unpaid / Credit & Portfolio</option>
                                </select>
                              </div>
                              {roleDraft.compensationType === "Fixed" && (
                                <div>
                                  <label className="block text-xs font-bold text-[#203B35] mb-1">
                                    Proposed Amount (NPR)
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={roleDraft.compensationAmount}
                                    onChange={(e) =>
                                      setRoleDraft((p) => ({
                                        ...p,
                                        compensationAmount:
                                          e.target.value === "" ? "" : Number(e.target.value),
                                      }))
                                    }
                                    className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#203B35] focus:border-[#203B35] focus:bg-white focus:outline-none"
                                  />
                                </div>
                              )}
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingRoleId(null)}
                                className="rounded-full px-4 py-1.5 text-xs font-bold text-[#5D635F] hover:bg-[#EFECE2]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingRole}
                                onClick={() => handleSaveRoleEdit(role)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-bold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50"
                              >
                                {savingRole && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                <span>Save Role</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "requests" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#203B35]">Collaboration Requests</h3>
                  <p className="text-xs text-[#5D635F]">
                    Review creator applications submitted for roles on this idea.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "pending", label: "Pending" },
                      { id: "accepted", label: "Accepted" },
                      { id: "rejected", label: "Declined" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRequestsFilter(f.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        requestsFilter === f.id
                          ? "bg-[#203B35] text-[#FAF8F3]"
                          : "bg-[#EFECE2]/70 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingRequests ? (
                <div className="flex items-center justify-center py-12 text-xs text-[#5D635F] gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#203B35]" />
                  <span>Loading requests...</span>
                </div>
              ) : (() => {
                const filtered = ideaRequests.filter((req) => {
                  if (requestsFilter === "pending") return req.status === "Pending";
                  if (requestsFilter === "accepted") return req.status === "Accepted";
                  if (requestsFilter === "rejected") {
                    return (
                      req.status === "Rejected" ||
                      req.status === "Declined" ||
                      req.status === "Withdrawn" ||
                      req.status === "Canceled"
                    );
                  }
                  return true;
                });

                if (filtered.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-10 text-center space-y-2">
                      <Briefcase className="h-7 w-7 text-[#203B35]/30 mx-auto" />
                      <p className="text-sm font-bold text-[#203B35]">
                        No collaboration requests yet
                      </p>
                      <p className="text-xs text-[#5D635F]">
                        When creators apply to collaborate on this idea, their requests will appear here.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {filtered.map((req) => {
                      const isPending = req.status === "Pending";
                      const isBusy = decidingAppId === req.id;

                      return (
                        <div
                          key={req.id}
                          className="rounded-2xl border border-[#203B35]/12 bg-white p-4 sm:p-5 space-y-3 shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {req.applicant?.avatarUrl ? (
                                <img
                                  src={req.applicant.avatarUrl}
                                  alt={req.applicant.displayName}
                                  className="h-10 w-10 rounded-full object-cover shrink-0 border border-[#203B35]/10"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#203B35] text-xs font-bold text-[#FAF8F3] shrink-0">
                                  {req.applicant?.displayName?.[0] || "C"}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-[#203B35] truncate">
                                    {req.applicant?.displayName || req.applicant?.username}
                                  </span>
                                  <span className="text-xs text-[#5D635F]">
                                    @{req.applicant?.username}
                                  </span>
                                </div>
                                <p className="text-xs text-[#5D635F] mt-0.5">
                                  Applied for{" "}
                                  <strong className="text-[#203B35]">{req.role?.title}</strong>
                                </p>
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                isPending
                                  ? "bg-amber-100 text-amber-800"
                                  : req.status === "Accepted"
                                  ? "bg-[#4E9F76]/20 text-[#1F5C41]"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {isPending && <Clock className="h-3 w-3" />}
                              {req.status === "Accepted" && <CheckCircle2 className="h-3 w-3" />}
                              {(req.status === "Rejected" || req.status === "Declined") && (
                                <XCircle className="h-3 w-3" />
                              )}
                              <span>{req.status}</span>
                            </span>
                          </div>

                          {req.message && (
                            <p className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] italic">
                              &ldquo;{req.message}&rdquo;
                            </p>
                          )}

                          {req.skillsAndExperience && (
                            <p className="text-xs text-[#5D635F]">
                              <strong className="text-[#203B35]">Experience:</strong>{" "}
                              {req.skillsAndExperience}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#203B35]/08">
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5D635F]">
                              <span>
                                Terms:{" "}
                                <strong className="text-[#203B35]">
                                  {req.agreedAmount
                                    ? `NPR ${Number(req.agreedAmount).toLocaleString()}`
                                    : req.proposedAmount
                                    ? `NPR ${Number(req.proposedAmount).toLocaleString()}`
                                    : req.role?.compensationType === "Fixed" &&
                                      req.role?.compensationAmount
                                    ? `NPR ${Number(req.role.compensationAmount).toLocaleString()}`
                                    : req.role?.compensationType || "Negotiable"}
                                </strong>
                              </span>
                              <span>•</span>
                              <span>Submitted {new Date(req.createdAt).toLocaleDateString()}</span>
                            </div>

                            {isPending && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRequestDecision(req.id, "reject")}
                                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                                  <span>Decline</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRequestDecision(req.id, "accept")}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50"
                                >
                                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                                  <span>Accept</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white/95 border-t border-[#203B35]/10 px-6 sm:px-8 py-4 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-5 py-2.5 text-xs font-bold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
          >
            Close
          </button>

          {activeTab === "details" ? (
            <button
              type="submit"
              form="edit-idea-details-form"
              disabled={savingDetails}
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-6 py-2.5 text-xs font-bold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50"
            >
              {savingDetails ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-[#E5A93C]" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          ) : activeTab === "roles" ? (
            <button
              type="button"
              onClick={handleSaveRolesSection}
              disabled={savingDetails || savingRole || addingRole}
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-6 py-2.5 text-xs font-bold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50"
            >
              {savingDetails || savingRole || addingRole ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-[#E5A93C]" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
