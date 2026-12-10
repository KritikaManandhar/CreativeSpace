"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Eye,
  FolderKanban,
  History,
  Layers,
  Lightbulb,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  createAdminCategory,
  deleteAdminCategory,
  fetchAdminCategories,
  fetchAdminContent,
  fetchAdminContentDetail,
  moderateAdminContent,
  resolveAdminReport,
  updateAdminCategory,
  type AdminActivityRecord,
  type AdminCategoryRecord,
  type AdminContentDetailPayload,
  type AdminContentItem,
  type AdminContentSummary,
  type AdminContentType,
  type AdminContentVisibility,
} from "@/lib/features/admin";

type ContentConsoleTab = "directory" | "categories" | "history";
type TypeFilter = "ALL" | AdminContentType;
type VisibilityFilter = "ALL" | AdminContentVisibility;

const EMPTY_SUMMARY: AdminContentSummary = {
  totalIdeas: 0,
  activeIdeas: 0,
  removedIdeas: 0,
  totalProjects: 0,
  publicProjects: 0,
  removedProjects: 0,
  totalServices: 0,
  activeServices: 0,
  removedServices: 0,
  totalRemoved: 0,
  openContentReports: 0,
};

const POLICY_REASON_PRESETS = [
  "Spam, misleading claims, or duplicate solicitation",
  "Harassment, hate speech, or abusive material",
  "Copyright or intellectual property infringement",
  "Prohibited or unsafe service / content listing",
  "Malicious external links or deceptive media",
];

function formatDateShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getTypeBadge(type: AdminContentType) {
  if (type === "Idea") {
    return {
      icon: Lightbulb,
      label: "Idea",
      cls: "bg-[#C8BDE0]/35 text-[#203B35] border-[#C8BDE0]/60",
    };
  }
  if (type === "Project") {
    return {
      icon: FolderKanban,
      label: "Project",
      cls: "bg-[#9DB5A5]/28 text-[#203B35] border-[#9DB5A5]/55",
    };
  }
  return {
    icon: Briefcase,
    label: "Service",
    cls: "bg-[#EFECE2] text-[#203B35] border-[#203B35]/20",
  };
}

function getVisibilityClass(visibility: AdminContentVisibility): string {
  switch (visibility) {
    case "Public":
      return "bg-[#9DB5A5]/25 text-[#203B35] border-[#9DB5A5]/50";
    case "CollaboratorsOnly":
      return "bg-[#C8BDE0]/25 text-[#203B35] border-[#C8BDE0]/50";
    default:
      return "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15";
  }
}

export function AdminContentClient({ initialTab = "directory" }: { initialTab?: string }) {
  const resolvedInitialTab: ContentConsoleTab =
    initialTab === "categories"
      ? "categories"
      : initialTab === "history"
      ? "history"
      : "directory";

  const initialTypeFilter: TypeFilter =
    initialTab === "ideas"
      ? "Idea"
      : initialTab === "projects"
      ? "Project"
      : initialTab === "services"
      ? "Service"
      : "ALL";

  const [consoleTab, setConsoleTab] = useState<ContentConsoleTab>(resolvedInitialTab);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialTypeFilter);
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [summary, setSummary] = useState<AdminContentSummary>(EMPTY_SUMMARY);
  const [items, setItems] = useState<AdminContentItem[]>([]);
  const [moderationHistory, setModerationHistory] = useState<AdminActivityRecord[]>([]);
  const [categories, setCategories] = useState<AdminCategoryRecord[]>([]);

  // Inspection Modal
  const [inspectTarget, setInspectTarget] = useState<AdminContentItem | null>(null);
  const [inspectDetail, setInspectDetail] = useState<AdminContentDetailPayload | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Moderation Action Modal (Remove or Restore)
  const [actionModal, setActionModal] = useState<{
    item: AdminContentItem;
    mode: "remove" | "restore";
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [resolveReportsOnRemove, setResolveReportsOnRemove] = useState(true);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Report Resolution inside Inspect Modal
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);

  // Category Create / Edit / Delete
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [savingCat, setSavingCat] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategoryRecord | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatActive, setEditCatActive] = useState(true);
  const [editCatSyncContent, setEditCatSyncContent] = useState(true);
  const [deletingCategory, setDeletingCategory] = useState<AdminCategoryRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [contentRes, catsRes] = await Promise.all([
        fetchAdminContent({
          q: debouncedSearch || undefined,
          type: typeFilter,
          visibility: visibilityFilter,
          status: statusFilter,
          category: categoryFilter,
        }),
        fetchAdminCategories(),
      ]);
      setSummary(contentRes.summary);
      setItems(contentRes.items || []);
      setModerationHistory(contentRes.moderationHistory || []);
      setCategories(catsRes || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load content management data");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, visibilityFilter, statusFilter, categoryFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openInspect = async (item: AdminContentItem) => {
    setInspectTarget(item);
    setInspectDetail(null);
    setInspectLoading(true);
    try {
      const detail = await fetchAdminContentDetail(item.contentType, item.id);
      setInspectDetail(detail);
    } catch (err: any) {
      setError(err?.message || "Failed to inspect content item");
    } finally {
      setInspectLoading(false);
    }
  };

  const refreshInspectIfOpen = async (type: AdminContentType, id: string) => {
    if (!inspectTarget || inspectTarget.id !== id) return;
    try {
      const detail = await fetchAdminContentDetail(type, id);
      setInspectDetail(detail);
      setInspectTarget(detail.item);
    } catch {
      // ignore background refresh failures
    }
  };

  const handleSubmitModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    if (actionModal.mode === "remove" && actionReason.trim().length < 3) {
      setError("Please specify a clear policy reason (at least 3 characters).");
      return;
    }

    setSubmittingAction(true);
    setError(null);
    try {
      await moderateAdminContent({
        targetType: actionModal.item.contentType,
        targetId: actionModal.item.id,
        action: actionModal.mode,
        reason: actionReason.trim() || undefined,
        resolveOpenReports: actionModal.mode === "remove" ? resolveReportsOnRemove : undefined,
      });
      const verb = actionModal.mode === "remove" ? "Removed" : "Restored";
      showToast(`${verb} ${actionModal.item.contentType.toLowerCase()} "${actionModal.item.title}".`);
      const refreshedTarget = actionModal.item;
      setActionModal(null);
      setActionReason("");
      await Promise.all([
        loadData(),
        refreshInspectIfOpen(refreshedTarget.contentType, refreshedTarget.id),
      ]);
    } catch (err: any) {
      setError(err?.message || "Failed to update content moderation status");
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReportDecision = async (
    reportId: string,
    status: "Resolved" | "Dismissed"
  ) => {
    if (!inspectTarget) return;
    setReportBusyId(reportId);
    setError(null);
    try {
      await resolveAdminReport(
        reportId,
        status,
        `${status} from Content Moderation Console`
      );
      showToast(`Report marked as ${status}.`);
      await Promise.all([
        loadData(),
        refreshInspectIfOpen(inspectTarget.contentType, inspectTarget.id),
      ]);
    } catch (err: any) {
      setError(err?.message || "Failed to resolve report");
    } finally {
      setReportBusyId(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCatName.trim().length < 2) return;
    setSavingCat(true);
    setError(null);
    try {
      await createAdminCategory({
        name: newCatName.trim(),
        description: newCatDesc.trim() || null,
        isActive: true,
      });
      showToast(`Created category "${newCatName.trim()}".`);
      setNewCatName("");
      setNewCatDesc("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create category");
    } finally {
      setSavingCat(false);
    }
  };

  const openEditCategory = (cat: AdminCategoryRecord) => {
    setEditingCategory(cat);
    setEditCatName(cat.name);
    setEditCatDesc(cat.description || "");
    setEditCatActive(cat.isActive !== false);
    setEditCatSyncContent(true);
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || editCatName.trim().length < 2) return;
    setSavingCat(true);
    setError(null);
    try {
      await updateAdminCategory(editingCategory.id, {
        name: editCatName.trim(),
        description: editCatDesc.trim() || null,
        isActive: editCatActive,
        syncContentCategories: editCatSyncContent,
      });
      showToast(`Updated category "${editCatName.trim()}".`);
      setEditingCategory(null);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update category");
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategoryActive = async (cat: AdminCategoryRecord) => {
    setSavingCat(true);
    setError(null);
    try {
      await updateAdminCategory(cat.id, { isActive: !cat.isActive });
      showToast(
        `${cat.name} is now ${!cat.isActive ? "Active" : "Archived"}.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update category status");
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deletingCategory) return;
    setSavingCat(true);
    setError(null);
    try {
      await deleteAdminCategory(deletingCategory.id);
      showToast(`Deleted category "${deletingCategory.name}".`);
      setDeletingCategory(null);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to delete category");
    } finally {
      setSavingCat(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editorial Header + KPI Cards */}
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
                Creative Catalog &amp; Oversight
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
              Content <span className="italic">Management</span>
            </h1>
            <p className="mt-2 text-[14px] text-[#5D635F] max-w-2xl">
              Oversee Ideas, Projects, Services, and platform Categories. Inspect ownership and
              publication history, remove policy-violating work, or restore cleared listings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-4 py-2 text-[12.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Interactive Summary Cards */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => {
              setConsoleTab("directory");
              setTypeFilter("Idea");
            }}
            className={`text-left rounded-2xl border p-4 transition-all ${
              consoleTab === "directory" && typeFilter === "Idea"
                ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                : "border-[#203B35]/12 bg-[#F6F3EB] text-[#203B35] hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                  consoleTab === "directory" && typeFilter === "Idea"
                    ? "text-[#9DB5A5]"
                    : "text-[#5D635F]"
                }`}
              >
                Ideas
              </span>
              <Lightbulb className="h-4 w-4" />
            </div>
            <p className="mt-2 font-serif text-3xl">{summary.totalIdeas}</p>
            <p
              className={`mt-1 text-[11px] ${
                consoleTab === "directory" && typeFilter === "Idea"
                  ? "text-[#F6F3EB]/75"
                  : "text-[#5D635F]"
              }`}
            >
              {summary.activeIdeas} active · {summary.removedIdeas} removed
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setConsoleTab("directory");
              setTypeFilter("Project");
            }}
            className={`text-left rounded-2xl border p-4 transition-all ${
              consoleTab === "directory" && typeFilter === "Project"
                ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                : "border-[#203B35]/12 bg-[#F6F3EB] text-[#203B35] hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                  consoleTab === "directory" && typeFilter === "Project"
                    ? "text-[#9DB5A5]"
                    : "text-[#5D635F]"
                }`}
              >
                Projects
              </span>
              <FolderKanban className="h-4 w-4" />
            </div>
            <p className="mt-2 font-serif text-3xl">{summary.totalProjects}</p>
            <p
              className={`mt-1 text-[11px] ${
                consoleTab === "directory" && typeFilter === "Project"
                  ? "text-[#F6F3EB]/75"
                  : "text-[#5D635F]"
              }`}
            >
              {summary.publicProjects} public · {summary.removedProjects} removed
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setConsoleTab("directory");
              setTypeFilter("Service");
            }}
            className={`text-left rounded-2xl border p-4 transition-all ${
              consoleTab === "directory" && typeFilter === "Service"
                ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                : "border-[#203B35]/12 bg-[#F6F3EB] text-[#203B35] hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                  consoleTab === "directory" && typeFilter === "Service"
                    ? "text-[#9DB5A5]"
                    : "text-[#5D635F]"
                }`}
              >
                Services
              </span>
              <Briefcase className="h-4 w-4" />
            </div>
            <p className="mt-2 font-serif text-3xl">{summary.totalServices}</p>
            <p
              className={`mt-1 text-[11px] ${
                consoleTab === "directory" && typeFilter === "Service"
                  ? "text-[#F6F3EB]/75"
                  : "text-[#5D635F]"
              }`}
            >
              {summary.activeServices} live · {summary.removedServices} removed
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setConsoleTab("directory");
              setTypeFilter("ALL");
              setStatusFilter("Removed");
            }}
            className="text-left rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/70 p-4 text-[#203B35] hover:border-[#203B35]/30 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                Removed Policy
              </span>
              <ShieldAlert className="h-4 w-4 text-rose-700" />
            </div>
            <p className="mt-2 font-serif text-3xl">{summary.totalRemoved}</p>
            <p className="mt-1 text-[11px] text-[#5D635F]">
              {summary.openContentReports} open reports
            </p>
          </button>

          <button
            type="button"
            onClick={() => setConsoleTab("categories")}
            className={`text-left rounded-2xl border p-4 transition-all ${
              consoleTab === "categories"
                ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                : "border-[#203B35]/12 bg-[#9DB5A5]/20 text-[#203B35] hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                  consoleTab === "categories" ? "text-[#9DB5A5]" : "text-[#5D635F]"
                }`}
              >
                Categories
              </span>
              <Tag className="h-4 w-4" />
            </div>
            <p className="mt-2 font-serif text-3xl">{categories.length}</p>
            <p
              className={`mt-1 text-[11px] ${
                consoleTab === "categories" ? "text-[#F6F3EB]/75" : "text-[#5D635F]"
              }`}
            >
              {categories.filter((c) => c.isActive !== false).length} active disciplines
            </p>
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#203B35]/10 pt-4">
          {[
            { id: "directory" as const, label: "Content Directory", icon: Layers },
            { id: "categories" as const, label: "Categories", icon: Tag },
            { id: "history" as const, label: "Moderation History", icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = consoleTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setConsoleTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "border border-[#203B35]/12 bg-[#F6F3EB] text-[#203B35] hover:bg-[#EFECE2]"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-[#9DB5A5]" : "text-[#5D635F]"}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {toast && (
        <div className="rounded-2xl border border-[#9DB5A5] bg-[#9DB5A5]/20 px-4 py-3 text-[13px] font-medium text-[#203B35] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#203B35]" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline text-[#5D635F]"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-900 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: UNIFIED CONTENT DIRECTORY (IDEAS, PROJECTS, SERVICES)        */}
      {/* =================================================================== */}
      {consoleTab === "directory" && (
        <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)] space-y-5">
          {/* Search & Filters */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title, creator name, @username, or category..."
                className="w-full rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-10 pr-4 py-2 text-[13px] text-[#203B35] placeholder:text-[#5D635F] focus:outline-none focus:border-[#203B35]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                aria-label="Filter by content type"
                className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              >
                <option value="ALL">All Types</option>
                <option value="Idea">Ideas</option>
                <option value="Project">Projects</option>
                <option value="Service">Services</option>
              </select>

              <select
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as VisibilityFilter)}
                aria-label="Filter by visibility"
                className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              >
                <option value="ALL">All Visibility</option>
                <option value="Public">Public</option>
                <option value="CollaboratorsOnly">Collaborators Only</option>
                <option value="Private">Private / Draft</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              >
                <option value="ALL">All Statuses</option>
                <option value="Live">Live / Published</option>
                <option value="Removed">Removed (Policy)</option>
                <option value="Reported">Has Open Reports</option>
                <option value="Recruiting">Idea: Recruiting</option>
                <option value="Draft">Idea: Draft</option>
                <option value="InProgress">In Progress</option>
                <option value="InReview">Project: In Review</option>
                <option value="Completed">Completed</option>
                <option value="Archived">Idea: Archived</option>
                <option value="Active">Service: Active</option>
                <option value="Paused">Service: Paused</option>
              </select>

              {categories.length > 0 && (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}

              {(typeFilter !== "ALL" ||
                visibilityFilter !== "ALL" ||
                statusFilter !== "ALL" ||
                categoryFilter !== "ALL" ||
                search.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter("ALL");
                    setVisibilityFilter("ALL");
                    setStatusFilter("ALL");
                    setCategoryFilter("ALL");
                    setSearch("");
                  }}
                  className="rounded-full border border-[#203B35]/15 px-3 py-2 text-[12px] text-[#5D635F] hover:text-[#203B35] hover:bg-[#EFECE2]"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Directory Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <p className="py-12 text-center text-[13px] text-[#5D635F]">
                Loading platform content...
              </p>
            ) : items.length === 0 ? (
              <div className="py-12 text-center">
                <Layers className="h-8 w-8 text-[#9DB5A5] mx-auto mb-2" />
                <p className="font-serif text-lg text-[#203B35]">No matching content found</p>
                <p className="text-[12.5px] text-[#5D635F] mt-1">
                  Try adjusting your title/creator search or type, visibility, and status filters.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#203B35]/10 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    <th className="py-2.5 pr-3 font-medium">Content &amp; Category</th>
                    <th className="py-2.5 px-3 font-medium">Ownership</th>
                    <th className="py-2.5 px-3 font-medium">Visibility &amp; Status</th>
                    <th className="py-2.5 px-3 font-medium">Created / Published</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#203B35]/08">
                  {items.map((item) => {
                    const typeBadge = getTypeBadge(item.contentType);
                    const TypeIcon = typeBadge.icon;
                    return (
                      <tr
                        key={`${item.contentType}:${item.id}`}
                        className={`hover:bg-[#EFECE2]/40 transition-colors ${
                          item.isRemoved ? "bg-rose-50/45" : ""
                        }`}
                      >
                        <td className="py-3.5 pr-3 align-top max-w-[280px]">
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider shrink-0 ${typeBadge.cls}`}
                            >
                              <TypeIcon className="h-3 w-3" />
                              {typeBadge.label}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openInspect(item)}
                                className="text-left font-medium text-[#203B35] hover:underline line-clamp-1"
                              >
                                {item.title}
                              </button>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[#5D635F]">
                                <span>{item.category}</span>
                                <span>·</span>
                                <span>
                                  {item.metrics.primaryValue} {item.metrics.primaryLabel}
                                </span>
                                {item.openReportsCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 font-mono text-[10px] text-amber-900">
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    {item.openReportsCount} open report
                                    {item.openReportsCount === 1 ? "" : "s"}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="min-w-0">
                            <p className="font-medium text-[#203B35] truncate">
                              {item.owner.displayName}
                            </p>
                            <p className="text-[11.5px] text-[#5D635F] truncate">
                              @{item.owner.username}
                            </p>
                            {item.owner.isSuspended && (
                              <span className="mt-1 inline-block rounded-full bg-rose-100 px-2 py-0.5 font-mono text-[9.5px] uppercase text-rose-800">
                                Suspended Owner
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getVisibilityClass(
                                item.visibility
                              )}`}
                            >
                              {item.visibility === "CollaboratorsOnly"
                                ? "Collaborators"
                                : item.visibility}
                            </span>

                            {item.isRemoved ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
                                Removed
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                                {item.status}
                              </span>
                            )}
                          </div>
                          {item.isRemoved && item.removedReason && (
                            <p className="mt-1 text-[11px] text-rose-700 line-clamp-1">
                              {item.removedReason}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top text-[12px] text-[#5D635F] whitespace-nowrap">
                          <p>
                            <span className="text-[#92958F]">Created:</span>{" "}
                            {formatDateShort(item.createdAt)}
                          </p>
                          <p className="mt-0.5">
                            <span className="text-[#92958F]">Published:</span>{" "}
                            {item.publishedAt ? formatDateShort(item.publishedAt) : "Unpublished"}
                          </p>
                        </td>

                        <td className="py-3.5 pl-3 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openInspect(item)}
                              title="Inspect ownership, dates & moderation history"
                              aria-label={`Inspect ${item.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#203B35]/15 bg-[#F6F3EB] text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {!item.isRemoved ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActionReason("");
                                  setResolveReportsOnRemove(true);
                                  setActionModal({ item, mode: "remove" });
                                }}
                                title="Remove content violating platform policies"
                                aria-label={`Remove ${item.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-500/30 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setActionReason("");
                                  setActionModal({ item, mode: "restore" });
                                }}
                                title="Restore removed content"
                                aria-label={`Restore ${item.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#203B35]/20 bg-[#9DB5A5]/25 text-[#203B35] hover:bg-[#9DB5A5]/45 transition-colors"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CATEGORIES MANAGEMENT (CREATE, EDIT, MANAGE)                 */}
      {/* =================================================================== */}
      {consoleTab === "categories" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create Category Form */}
          <section className="lg:col-span-4 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)] h-fit">
            <div className="flex items-center gap-2 pb-4 border-b border-[#203B35]/10">
              <Plus className="h-4 w-4 text-[#203B35]" />
              <h2 className="font-serif text-xl text-[#203B35]">Create Category</h2>
            </div>

            <form onSubmit={handleCreateCategory} className="mt-4 space-y-3.5">
              <div>
                <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Sound Design, Spatial Art..."
                  required
                  minLength={2}
                  maxLength={50}
                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Discipline guidelines or scope for creators..."
                  maxLength={240}
                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                />
              </div>

              <button
                type="submit"
                disabled={savingCat || newCatName.trim().length < 2}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#203B35] px-4 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50 transition-colors"
              >
                <Plus className="h-4 w-4 text-[#9DB5A5]" />
                <span>Add Category</span>
              </button>
            </form>
          </section>

          {/* Manage Categories List */}
          <section className="lg:col-span-8 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#203B35]/10">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-[#203B35]" />
                <h2 className="font-serif text-xl text-[#203B35]">
                  Platform Taxonomy ({categories.length})
                </h2>
              </div>
              <span className="text-[12px] text-[#5D635F]">
                Rename syncs existing Ideas, Projects &amp; Services
              </span>
            </div>

            {categories.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[#5D635F]">
                No categories created yet. Add a category on the left to begin organizing content.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#203B35]/10">
                {categories.map((cat) => {
                  const counts = cat.usageCount || {
                    ideas: 0,
                    projects: 0,
                    services: 0,
                    total: 0,
                  };
                  return (
                    <div
                      key={cat.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium text-[14.5px] text-[#203B35]">{cat.name}</h3>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${
                              cat.isActive !== false
                                ? "border-[#9DB5A5]/60 bg-[#9DB5A5]/25 text-[#203B35]"
                                : "border-[#203B35]/15 bg-[#EFECE2] text-[#5D635F]"
                            }`}
                          >
                            {cat.isActive !== false ? "Active" : "Archived"}
                          </span>
                          <span className="font-mono text-[11px] text-[#5D635F]">
                            {counts.total} items ({counts.ideas} ideas · {counts.projects} projects ·{" "}
                            {counts.services} services)
                          </span>
                        </div>
                        {cat.description && (
                          <p className="mt-1 text-[12.5px] text-[#5D635F]">{cat.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          title="Edit category name or description"
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1.5 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingCat}
                          onClick={() => handleToggleCategoryActive(cat)}
                          title={cat.isActive !== false ? "Archive category" : "Reactivate category"}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1.5 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                        >
                          <Archive className="h-3 w-3" />
                          <span>{cat.isActive !== false ? "Archive" : "Activate"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingCategory(cat)}
                          title="Delete category"
                          aria-label={`Delete ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-500/25 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CONTENT MODERATION & GOVERNANCE HISTORY                      */}
      {/* =================================================================== */}
      {consoleTab === "history" && (
        <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
            <div>
              <h2 className="font-serif text-2xl text-[#203B35]">Content Moderation History</h2>
              <p className="text-[12.5px] text-[#5D635F] mt-0.5">
                Audit timeline of policy removals, restorations, content reports, and category
                changes.
              </p>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5D635F]">
              {moderationHistory.length} events
            </span>
          </div>

          {moderationHistory.length === 0 ? (
            <div className="py-12 text-center">
              <ShieldCheck className="h-8 w-8 text-[#9DB5A5] mx-auto mb-2" />
              <p className="font-serif text-lg text-[#203B35]">No content moderation events yet</p>
              <p className="text-[12.5px] text-[#5D635F] mt-1">
                Every content removal, restoration, and category update will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#203B35]/10">
              {moderationHistory.map((entry) => {
                const isRemoval = entry.action === "CONTENT_REMOVED";
                const isRestore = entry.action === "CONTENT_RESTORED";
                const metaReason =
                  entry.metadata &&
                  typeof entry.metadata === "object" &&
                  "reason" in entry.metadata &&
                  typeof entry.metadata.reason === "string"
                    ? entry.metadata.reason
                    : null;

                return (
                  <div
                    key={entry.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                            isRemoval
                              ? "border-rose-500/35 bg-rose-500/12 text-rose-800"
                              : isRestore
                              ? "border-[#9DB5A5]/60 bg-[#9DB5A5]/25 text-[#203B35]"
                              : "border-[#203B35]/15 bg-[#EFECE2] text-[#203B35]"
                          }`}
                        >
                          {entry.action.replace(/_/g, " ")}
                        </span>
                        <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                          {entry.targetType}
                        </span>
                      </div>
                      <p className="text-[13.5px] font-medium text-[#203B35]">{entry.summary}</p>
                      {metaReason && (
                        <p className="text-[12px] text-[#5D635F]">Reason: {metaReason}</p>
                      )}
                      <p className="text-[11.5px] text-[#5D635F]">
                        Actor: {entry.admin?.displayName || "Admin"} (@
                        {entry.admin?.username || "admin"})
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#92958F] shrink-0">
                      {formatDateTimeShort(entry.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: INSPECT CONTENT (OWNERSHIP, DATES, REPORTS, HISTORY)       */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(inspectTarget)}
        onClose={() => {
          setInspectTarget(null);
          setInspectDetail(null);
        }}
        eyebrow={inspectTarget ? `${inspectTarget.contentType} Oversight` : "Content Oversight"}
        title={inspectTarget?.title || "Inspect Content"}
        subtitle={
          inspectTarget
            ? `${inspectTarget.category} · Owned by ${inspectTarget.owner.displayName} (@${inspectTarget.owner.username})`
            : undefined
        }
        maxWidth="3xl"
      >
        {inspectLoading || !inspectTarget ? (
          <p className="py-10 text-center text-[13px] text-[#5D635F]">
            Loading full content details and moderation history...
          </p>
        ) : (
          <div className="space-y-5">
            {/* Policy Removal Notice */}
            {inspectTarget.isRemoved && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
                <p className="font-semibold">Removed from public CreativeSpace visibility</p>
                {inspectTarget.removedReason && (
                  <p className="mt-1">Reason: {inspectTarget.removedReason}</p>
                )}
                {inspectTarget.removedAt && (
                  <p className="mt-1 text-[11.5px] text-rose-700">
                    Removed on {formatDateTimeShort(inspectTarget.removedAt)}
                  </p>
                )}
              </div>
            )}

            {/* Ownership & Lifecycle Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  Content Ownership
                </p>
                <p className="text-[14px] font-semibold text-[#203B35]">
                  {inspectTarget.owner.displayName}
                </p>
                <p className="text-[12.5px] text-[#5D635F]">
                  @{inspectTarget.owner.username}
                  {inspectTarget.owner.email ? ` · ${inspectTarget.owner.email}` : ""}
                </p>
                <p className="text-[11.5px] text-[#5D635F]">
                  Account Status:{" "}
                  <span
                    className={
                      inspectTarget.owner.isSuspended ? "text-rose-700 font-medium" : "text-[#203B35]"
                    }
                  >
                    {inspectTarget.owner.isSuspended ? "Suspended" : "Active"}
                  </span>
                </p>
              </div>

              <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  Creation &amp; Publication Dates
                </p>
                <p className="text-[12.5px] text-[#203B35]">
                  <span className="text-[#5D635F]">Created:</span>{" "}
                  {formatDateTimeShort(inspectTarget.createdAt)}
                </p>
                <p className="text-[12.5px] text-[#203B35]">
                  <span className="text-[#5D635F]">Published:</span>{" "}
                  {inspectTarget.publishedAt
                    ? formatDateTimeShort(inspectTarget.publishedAt)
                    : "Not yet published"}
                </p>
                <p className="text-[12.5px] text-[#203B35]">
                  <span className="text-[#5D635F]">Visibility / Status:</span>{" "}
                  {inspectTarget.visibility} ·{" "}
                  {inspectTarget.isRemoved ? "Removed" : inspectTarget.status}
                </p>
              </div>
            </div>

            {/* Content Summary */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  Content Overview
                </p>
                {!inspectTarget.isRemoved && (
                  <Link
                    href={inspectTarget.publicHref}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#203B35] hover:underline"
                  >
                    <span>Open Public View</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
              <p className="text-[13.5px] text-[#282B2A] leading-relaxed whitespace-pre-line">
                {inspectDetail?.item?.description ||
                  inspectTarget.description ||
                  "No description provided."}
              </p>
            </div>

            {/* Reports Against This Content */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-4 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                Submitted Reports ({inspectDetail?.reports?.length ?? 0})
              </p>

              {!inspectDetail?.reports?.length ? (
                <p className="text-[12.5px] text-[#5D635F]">
                  No user reports filed against this {inspectTarget.contentType.toLowerCase()}.
                </p>
              ) : (
                <div className="divide-y divide-[#203B35]/10">
                  {inspectDetail.reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                              rep.status === "Open"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-[#EFECE2] text-[#5D635F]"
                            }`}
                          >
                            {rep.status}
                          </span>
                          <span className="text-[11.5px] text-[#5D635F]">
                            by @{rep.reporter?.username || "member"} ·{" "}
                            {formatDateShort(rep.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-[#203B35]">{rep.reason}</p>
                      </div>

                      {rep.status === "Open" && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={reportBusyId === rep.id}
                            onClick={() => handleReportDecision(rep.id, "Resolved")}
                            className="rounded-full bg-[#203B35] px-3 py-1 text-[11px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            disabled={reportBusyId === rep.id}
                            onClick={() => handleReportDecision(rep.id, "Dismissed")}
                            className="rounded-full border border-[#203B35]/20 px-3 py-1 text-[11px] font-medium text-[#5D635F] hover:bg-[#EFECE2] disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Per-Item Moderation History */}
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-4 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                Moderation History ({inspectDetail?.moderationHistory?.length ?? 0})
              </p>

              {!inspectDetail?.moderationHistory?.length ? (
                <p className="text-[12.5px] text-[#5D635F]">
                  No administrative moderation actions recorded for this item.
                </p>
              ) : (
                <div className="divide-y divide-[#203B35]/10">
                  {inspectDetail.moderationHistory.map((log) => (
                    <div key={log.id} className="py-2 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[12.5px] font-medium text-[#203B35]">{log.summary}</p>
                        <p className="text-[11px] text-[#5D635F]">
                          {log.action.replace(/_/g, " ")} · by @
                          {log.admin?.username || "admin"}
                        </p>
                      </div>
                      <span className="font-mono text-[10.5px] text-[#92958F] shrink-0">
                        {formatDateTimeShort(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#203B35]/10">
              {!inspectTarget.isRemoved ? (
                <button
                  type="button"
                  onClick={() => {
                    setActionReason("");
                    setResolveReportsOnRemove(true);
                    setActionModal({ item: inspectTarget, mode: "remove" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-rose-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Violating Content</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActionReason("");
                    setActionModal({ item: inspectTarget, mode: "restore" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#9DB5A5]" />
                  <span>Restore Content</span>
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 2: REMOVE / RESTORE CONTENT CONFIRMATION                      */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        eyebrow="Content Moderation"
        title={
          actionModal?.mode === "remove"
            ? `Remove ${actionModal.item.contentType}`
            : `Restore ${actionModal?.item.contentType || "Content"}`
        }
        subtitle={actionModal?.item.title}
        maxWidth="md"
      >
        {actionModal && (
          <form onSubmit={handleSubmitModeration} className="space-y-4">
            {actionModal.mode === "remove" ? (
              <>
                <p className="text-[13px] text-[#5D635F]">
                  Removing this {actionModal.item.contentType.toLowerCase()} hides it from Explore,
                  creator profiles, and active promotions. You can restore it later if cleared.
                </p>

                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F] mb-2">
                    Quick Policy Reasons
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POLICY_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setActionReason(preset)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                          actionReason === preset
                            ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                            : "border-[#203B35]/15 bg-[#F6F3EB] text-[#203B35] hover:bg-[#EFECE2]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                    Policy Violation Reason *
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={3}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Specify which platform policy was violated (recorded in Audit Logs)..."
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                  />
                </div>

                {actionModal.item.openReportsCount > 0 && (
                  <label className="flex items-center gap-2 text-[12.5px] text-[#203B35]">
                    <input
                      type="checkbox"
                      checked={resolveReportsOnRemove}
                      onChange={(e) => setResolveReportsOnRemove(e.target.checked)}
                      className="rounded border-[#203B35]/30"
                    />
                    <span>
                      Mark {actionModal.item.openReportsCount} open report(s) on this item as
                      Resolved
                    </span>
                  </label>
                )}
              </>
            ) : (
              <>
                <p className="text-[13px] text-[#5D635F]">
                  Restoring this {actionModal.item.contentType.toLowerCase()} makes it visible again
                  according to its creator&apos;s visibility settings.
                </p>
                <div>
                  <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                    Restoration Note (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Optional note for Audit Logs explaining why this content was restored..."
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-full border border-[#203B35]/15 px-4 py-2 text-[12.5px] font-medium text-[#5D635F] hover:bg-[#EFECE2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className={`rounded-full px-5 py-2 text-[12.5px] font-medium text-white disabled:opacity-50 ${
                  actionModal.mode === "remove"
                    ? "bg-rose-700 hover:bg-rose-800"
                    : "bg-[#203B35] hover:bg-[#162A26]"
                }`}
              >
                {submittingAction
                  ? "Saving..."
                  : actionModal.mode === "remove"
                  ? "Confirm Removal"
                  : "Confirm Restore"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 3: EDIT CATEGORY                                              */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(editingCategory)}
        onClose={() => setEditingCategory(null)}
        eyebrow="Category Governance"
        title={`Edit Category: ${editingCategory?.name || ""}`}
        maxWidth="md"
      >
        {editingCategory && (
          <form onSubmit={handleUpdateCategory} className="space-y-4">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Category Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={editCatName}
                onChange={(e) => setEditCatName(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Description
              </label>
              <textarea
                rows={3}
                maxLength={240}
                value={editCatDesc}
                onChange={(e) => setEditCatDesc(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-[13px] text-[#203B35]">
                <input
                  type="checkbox"
                  checked={editCatActive}
                  onChange={(e) => setEditCatActive(e.target.checked)}
                />
                <span>Category is Active</span>
              </label>
              <label className="flex items-center gap-2 text-[12.5px] text-[#5D635F]">
                <input
                  type="checkbox"
                  checked={editCatSyncContent}
                  onChange={(e) => setEditCatSyncContent(e.target.checked)}
                />
                <span>Update existing Ideas, Projects &amp; Services if category is renamed</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="rounded-full border border-[#203B35]/15 px-4 py-2 text-[12.5px] font-medium text-[#5D635F] hover:bg-[#EFECE2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCat || editCatName.trim().length < 2}
                className="rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
              >
                {savingCat ? "Saving..." : "Save Category"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL 4: DELETE CATEGORY CONFIRMATION                               */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        eyebrow="Category Governance"
        title="Delete Category"
        subtitle={deletingCategory?.name}
        maxWidth="sm"
      >
        {deletingCategory && (
          <div className="space-y-4">
            <p className="text-[13px] text-[#5D635F]">
              Are you sure you want to delete{" "}
              <strong className="text-[#203B35]">{deletingCategory.name}</strong>?{" "}
              {(deletingCategory.usageCount?.total || 0) > 0
                ? `Currently ${deletingCategory.usageCount?.total} content items reference this label; their text labels will remain intact.`
                : "No content items currently reference this category."}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingCategory(null)}
                className="rounded-full border border-[#203B35]/15 px-4 py-2 text-[12.5px] font-medium text-[#5D635F] hover:bg-[#EFECE2]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingCat}
                onClick={handleDeleteCategory}
                className="rounded-full bg-rose-700 px-5 py-2 text-[12.5px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {savingCat ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
