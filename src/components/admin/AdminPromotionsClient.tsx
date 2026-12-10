"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Layers,
  Lightbulb,
  Megaphone,
  Package,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  createAdminPromotion,
  createAdminPromotionPackage,
  deleteAdminPromotion,
  fetchAdminPromotions,
  updateAdminPromotion,
  updateAdminPromotionPackage,
  verifyAdminPromotionPayment,
  type AdminPromotionPackageRecord,
  type AdminPromotionPaymentRecord,
  type AdminPromotionRecord,
  type AdminPromotionsSummary,
  type PromotionPlacementValue,
  type PromotionStatusValue,
  type PromotionTargetTypeValue,
  type PromotionTypeValue,
} from "@/lib/features/admin";

type AdminPromoTab = "campaigns" | "packages" | "payments" | "analytics";
type StatusFilterOption = "ALL" | "Pending" | "Active" | "Expired" | "Rejected" | "Paused";
type TargetTypeFilter = "ALL" | PromotionTargetTypeValue;

const EMPTY_SUMMARY: AdminPromotionsSummary = {
  totalPromotions: 0,
  activePromotions: 0,
  pendingPromotions: 0,
  expiredPromotions: 0,
  rejectedPromotions: 0,
  totalImpressions: 0,
  totalClicks: 0,
  totalRedemptions: 0,
  averageCtr: 0,
  totalRevenueNpr: 0,
  completedPaymentsCount: 0,
  pendingPaymentsCount: 0,
  contentBreakdown: [],
};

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

function formatRemainingDuration(endsAt?: string | null, status?: PromotionStatusValue): string {
  if (status === "Pending") return "Awaiting review";
  if (status === "Rejected") return "Rejected";
  if (status === "Draft") return "Awaiting payment";
  if (status === "Expired" || status === "Ended") return "Expired";
  if (!endsAt) return "Ongoing";

  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (diffMs <= 0) return "Expired";
  const totalHours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (totalHours < 24) return `${totalHours}h remaining`;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
}

function formatPlacementLabel(scope?: PromotionPlacementValue | string | null): string {
  if (scope === "Home") return "Home Page";
  if (scope === "Explore") return "Explore Page";
  if (scope === "HomeAndExplore") return "Home & Explore";
  return scope || "Home & Explore";
}

function getStatusBadgeClass(status: PromotionStatusValue): string {
  switch (status) {
    case "Active":
      return "bg-[#9DB5A5]/28 text-[#203B35] border-[#9DB5A5]/60";
    case "Pending":
      return "bg-amber-500/15 text-amber-800 border-amber-500/35";
    case "Rejected":
      return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    case "Expired":
    case "Ended":
      return "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15";
    case "Paused":
      return "bg-[#C8BDE0]/28 text-[#203B35] border-[#C8BDE0]/55";
    default:
      return "bg-[#F6F3EB] text-[#5D635F] border-[#203B35]/15";
  }
}

function getPaymentStatusClass(status: string): string {
  switch (status) {
    case "Completed":
      return "bg-[#9DB5A5]/28 text-[#203B35] border-[#9DB5A5]/60";
    case "Initiated":
    case "Pending":
      return "bg-amber-500/15 text-amber-800 border-amber-500/35";
    case "Failed":
    case "Expired":
      return "bg-rose-500/12 text-rose-700 border-rose-500/30";
    case "Refunded":
      return "bg-[#C8BDE0]/30 text-[#203B35] border-[#C8BDE0]/55";
    default:
      return "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15";
  }
}

function ContentTypeIcon({ targetType }: { targetType?: PromotionTargetTypeValue | null }) {
  if (targetType === "Idea") return <Lightbulb className="h-3.5 w-3.5 text-[#203B35]" />;
  if (targetType === "Service") return <Briefcase className="h-3.5 w-3.5 text-[#203B35]" />;
  if (targetType === "Project") return <Layers className="h-3.5 w-3.5 text-[#203B35]" />;
  return <Megaphone className="h-3.5 w-3.5 text-[#203B35]" />;
}

export function AdminPromotionsClient() {
  const [activeTab, setActiveTab] = useState<AdminPromoTab>("campaigns");
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>("ALL");
  const [typeFilter, setTypeFilter] = useState<TargetTypeFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [summary, setSummary] = useState<AdminPromotionsSummary>(EMPTY_SUMMARY);
  const [promotions, setPromotions] = useState<AdminPromotionRecord[]>([]);
  const [packages, setPackages] = useState<AdminPromotionPackageRecord[]>([]);
  const [payments, setPayments] = useState<AdminPromotionPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New platform campaign modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState<PromotionTypeValue>("PlatformBanner");
  const [status, setStatus] = useState<PromotionStatusValue>("Active");
  const [placementScope, setPlacementScope] = useState<PromotionPlacementValue>("HomeAndExplore");
  const [durationDaysInput, setDurationDaysInput] = useState("14");
  const [priorityInput, setPriorityInput] = useState("25");
  const [creating, setCreating] = useState(false);

  // Review & eligibility modal
  const [reviewingPromo, setReviewingPromo] = useState<AdminPromotionRecord | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [eligibilityNotes, setEligibilityNotes] = useState("");

  // Visibility & placement editor modal
  const [editingPlacementPromo, setEditingPlacementPromo] = useState<AdminPromotionRecord | null>(null);
  const [editPlacementScope, setEditPlacementScope] =
    useState<PromotionPlacementValue>("HomeAndExplore");
  const [editPriorityScore, setEditPriorityScore] = useState(25);
  const [editFeaturedPlacement, setEditFeaturedPlacement] = useState(true);
  const [editEndsAtDate, setEditEndsAtDate] = useState("");

  // Package create / edit modal
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<AdminPromotionPackageRecord | null>(null);
  const [pkgName, setPkgName] = useState("");
  const [pkgTagline, setPkgTagline] = useState("");
  const [pkgDescription, setPkgDescription] = useState("");
  const [pkgPriceNpr, setPkgPriceNpr] = useState("299");
  const [pkgDurationDays, setPkgDurationDays] = useState("7");
  const [pkgPriorityWeight, setPkgPriorityWeight] = useState("15");
  const [pkgDefaultPlacement, setPkgDefaultPlacement] =
    useState<PromotionPlacementValue>("HomeAndExplore");
  const [pkgBadgeLabel, setPkgBadgeLabel] = useState("Promoted");
  const [pkgContentTypes, setPkgContentTypes] = useState<PromotionTargetTypeValue[]>([
    "Project",
    "Idea",
    "Service",
  ]);
  const [pkgFeaturesText, setPkgFeaturesText] = useState("");
  const [pkgIsActive, setPkgIsActive] = useState(true);
  const [savingPackage, setSavingPackage] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminPromotions({
        status: statusFilter,
        targetType: typeFilter,
        q: searchQuery,
      });
      setSummary(res.summary);
      setPackages(res.packages);
      setPromotions(res.promotions);
      setPayments(res.payments);
    } catch (err: any) {
      setError(err?.message || "Failed to load promotions");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, searchQuery]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await createAdminPromotion({
        title: title.trim(),
        description: description.trim() || undefined,
        code: code.trim() || null,
        type,
        status,
        targetScope: "All Creators",
        placement: formatPlacementLabel(placementScope),
        placementScope,
        durationDays: Math.max(1, Number(durationDaysInput) || 14),
        priorityScore: Math.max(1, Number(priorityInput) || 25),
      });
      setCreateModalOpen(false);
      setTitle("");
      setDescription("");
      setCode("");
      showToast("Promotion campaign created.");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to create promotion");
    } finally {
      setCreating(false);
    }
  };

  const handleApprove = async (promo: AdminPromotionRecord) => {
    setBusyId(promo.id);
    setError(null);
    try {
      await updateAdminPromotion(promo.id, {
        action: "approve",
        eligibilityNotes: eligibilityNotes.trim() || null,
      });
      setReviewingPromo(null);
      setRejectionReason("");
      setEligibilityNotes("");
      showToast(`Approved "${promo.title}" — now live on ${formatPlacementLabel(promo.placementScope)}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to approve promotion");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (promo: AdminPromotionRecord) => {
    setBusyId(promo.id);
    setError(null);
    try {
      await updateAdminPromotion(promo.id, {
        action: "reject",
        rejectionReason:
          rejectionReason.trim() || "Content or payment did not pass promotion eligibility review.",
        eligibilityNotes: eligibilityNotes.trim() || null,
      });
      setReviewingPromo(null);
      setRejectionReason("");
      setEligibilityNotes("");
      showToast(`Rejected "${promo.title}".`);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to reject promotion");
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusAction = async (
    promo: AdminPromotionRecord,
    action: "pause" | "resume" | "expire"
  ) => {
    setBusyId(promo.id);
    setError(null);
    try {
      await updateAdminPromotion(promo.id, { action });
      showToast(`Updated "${promo.title}" (${action}).`);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update promotion");
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlacementPromo) return;
    setBusyId(editingPlacementPromo.id);
    setError(null);
    try {
      await updateAdminPromotion(editingPlacementPromo.id, {
        action: "update",
        placementScope: editPlacementScope,
        priorityScore: Number(editPriorityScore) || 15,
        isFeaturedPlacement: editFeaturedPlacement,
        endsAt: editEndsAtDate ? new Date(`${editEndsAtDate}T23:59:59Z`).toISOString() : undefined,
      });
      setEditingPlacementPromo(null);
      showToast("Updated visibility, placement, and schedule.");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update placement");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (promoId: string) => {
    if (!confirm("Delete this promotion record permanently?")) return;
    setBusyId(promoId);
    setError(null);
    try {
      await deleteAdminPromotion(promoId);
      showToast("Promotion deleted.");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to delete promotion");
    } finally {
      setBusyId(null);
    }
  };

  const openPackageModal = (pkg?: AdminPromotionPackageRecord) => {
    if (pkg) {
      setEditingPackage(pkg);
      setPkgName(pkg.name);
      setPkgTagline(pkg.tagline || "");
      setPkgDescription(pkg.description || "");
      setPkgPriceNpr(String(pkg.priceNpr));
      setPkgDurationDays(String(pkg.durationDays));
      setPkgPriorityWeight(String(pkg.priorityWeight));
      setPkgDefaultPlacement(pkg.defaultPlacement);
      setPkgBadgeLabel(pkg.badgeLabel);
      setPkgContentTypes(
        pkg.supportedContentTypes.length > 0
          ? pkg.supportedContentTypes
          : ["Project", "Idea", "Service"]
      );
      setPkgFeaturesText((pkg.features || []).join("\n"));
      setPkgIsActive(pkg.isActive);
    } else {
      setEditingPackage(null);
      setPkgName("");
      setPkgTagline("");
      setPkgDescription("");
      setPkgPriceNpr("499");
      setPkgDurationDays("14");
      setPkgPriorityWeight("30");
      setPkgDefaultPlacement("HomeAndExplore");
      setPkgBadgeLabel("Promoted");
      setPkgContentTypes(["Project", "Idea", "Service"]);
      setPkgFeaturesText("Priority visibility in Home & Explore\nReal-time impressions & click analytics");
      setPkgIsActive(true);
    }
    setPackageModalOpen(true);
  };

  const togglePackageContentType = (t: PromotionTargetTypeValue) => {
    setPkgContentTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((item) => item !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPackage(true);
    setError(null);
    try {
      const payload = {
        name: pkgName.trim(),
        tagline: pkgTagline.trim() || null,
        description: pkgDescription.trim() || null,
        priceNpr: Math.max(10, Number(pkgPriceNpr) || 100),
        durationDays: Math.max(1, Number(pkgDurationDays) || 7),
        priorityWeight: Math.max(1, Number(pkgPriorityWeight) || 10),
        defaultPlacement: pkgDefaultPlacement,
        supportedContentTypes: pkgContentTypes,
        badgeLabel: pkgBadgeLabel.trim() || "Promoted",
        features: pkgFeaturesText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
        isActive: pkgIsActive,
      };

      if (editingPackage) {
        await updateAdminPromotionPackage(editingPackage.id, payload);
        showToast(`Updated package "${payload.name}".`);
      } else {
        await createAdminPromotionPackage({
          ...payload,
          sortOrder: packages.length + 1,
        });
        showToast(`Created package "${payload.name}".`);
      }

      setPackageModalOpen(false);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to save package");
    } finally {
      setSavingPackage(false);
    }
  };

  const handleVerifyPayment = async (payment: AdminPromotionPaymentRecord) => {
    setBusyId(payment.id);
    setError(null);
    try {
      const res = await verifyAdminPromotionPayment(payment.id);
      showToast(
        `Khalti Lookup (${res.lookup.pidx}): ${res.lookup.status} — NPR ${(
          (res.lookup.total_amount || payment.amountPaisa) / 100
        ).toLocaleString()}`
      );
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to verify Khalti payment");
    } finally {
      setBusyId(null);
    }
  };

  const openPlacementModal = (promo: AdminPromotionRecord) => {
    setEditingPlacementPromo(promo);
    setEditPlacementScope(promo.placementScope || "HomeAndExplore");
    setEditPriorityScore(promo.priorityScore ?? promo.package?.priorityWeight ?? 20);
    setEditFeaturedPlacement(promo.isFeaturedPlacement ?? true);
    setEditEndsAtDate(promo.endsAt ? new Date(promo.endsAt).toISOString().slice(0, 10) : "");
  };

  const topPerformers = useMemo(() => {
    return [...promotions]
      .sort((a, b) => b.clicks + b.impressions * 0.05 - (a.clicks + a.impressions * 0.05))
      .slice(0, 6);
  }, [promotions]);

  return (
    <div className="space-y-6">
      {/* Header + Primary KPI Strip */}
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
                Revenue &amp; Discovery Visibility · Khalti Powered
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
              Promotions <span className="italic">Management</span>
            </h1>
            <p className="mt-2 text-[14px] text-[#5D635F] max-w-2xl">
              Configure promotion packages, review creator promotion requests for Projects, Ideas,
              and Services, manage Home &amp; Explore placements, and verify Khalti payments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openPackageModal()}
              className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-2.5 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
            >
              <Package className="h-4 w-4 text-[#203B35]" />
              New Package
            </button>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
            >
              <Plus className="h-4 w-4 text-[#9DB5A5]" />
              New Campaign
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#9DB5A5]/22 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Active
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.activePromotions}</p>
            <p className="mt-1 text-[11px] text-[#5D635F]">Live in Home &amp; Explore</p>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              summary.pendingPromotions > 0
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-[#203B35]/10 bg-[#F6F3EB]"
            }`}
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Pending Review
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.pendingPromotions}</p>
            <p className="mt-1 text-[11px] text-[#5D635F]">Requests awaiting action</p>
          </div>

          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Expired / Rejected
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.expiredPromotions}
              <span className="text-lg text-[#5D635F]"> / {summary.rejectedPromotions}</span>
            </p>
            <p className="mt-1 text-[11px] text-[#5D635F]">Ended or declined</p>
          </div>

          <div className="rounded-2xl border border-[#203B35]/10 bg-[#EFECE2]/80 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Khalti Revenue
            </p>
            <p className="mt-2 font-serif text-2xl sm:text-3xl text-[#203B35]">
              NPR {summary.totalRevenueNpr.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#5D635F]">
              {summary.completedPaymentsCount} verified payments
            </p>
          </div>

          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Impressions
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.totalImpressions.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[#5D635F]">Boosted reach</p>
          </div>

          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
              Clicks &amp; CTR
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.totalClicks.toLocaleString()}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#203B35]">{summary.averageCtr}% avg CTR</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-6 pt-5 border-t border-[#203B35]/10 flex flex-wrap items-center gap-2">
          {(
            [
              {
                key: "campaigns",
                label: "Requests & Campaigns",
                count: summary.totalPromotions,
                icon: Megaphone,
              },
              {
                key: "packages",
                label: "Promotion Packages",
                count: packages.length,
                icon: Package,
              },
              {
                key: "payments",
                label: "Khalti Payments",
                count: payments.length,
                icon: CreditCard,
              },
              {
                key: "analytics",
                label: "Performance Statistics",
                count: null,
                icon: BarChart3,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-medium transition-colors ${
                  active
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "border border-[#203B35]/15 bg-[#F6F3EB] text-[#203B35] hover:bg-[#EFECE2]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      active ? "bg-[#F6F3EB]/20 text-[#F6F3EB]" : "bg-[#203B35]/10 text-[#203B35]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {toast && (
        <div className="rounded-2xl border border-[#9DB5A5] bg-[#9DB5A5]/20 px-4 py-3 text-[13px] text-[#203B35] flex items-center justify-between gap-2">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: REQUESTS & PROMOTIONS MONITOR                                */}
      {/* =================================================================== */}
      {activeTab === "campaigns" && (
        <section className="space-y-4">
          {/* Filter Controls */}
          <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["ALL", "Pending", "Active", "Expired", "Rejected", "Paused"] as const).map(
                (st) => {
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                        active
                          ? "bg-[#203B35] text-[#F6F3EB]"
                          : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2]"
                      }`}
                    >
                      {st === "ALL" ? "All Statuses" : st}
                    </button>
                  );
                }
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TargetTypeFilter)}
                aria-label="Filter by content type"
                className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
              >
                <option value="ALL">All Content Types</option>
                <option value="Project">Projects Only</option>
                <option value="Idea">Ideas Only</option>
                <option value="Service">Services Only</option>
              </select>

              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#5D635F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, creator, package..."
                  className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-9 pr-4 py-2 text-[12.5px] text-[#203B35] placeholder:text-[#5D635F] focus:outline-none focus:border-[#203B35] w-56 sm:w-64"
                />
              </div>
            </div>
          </div>

          {/* Promotions List */}
          {loading ? (
            <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-10 text-center text-sm text-[#5D635F]">
              Loading promotions and eligibility telemetry...
            </div>
          ) : promotions.length === 0 ? (
            <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-10 text-center text-sm text-[#5D635F]">
              No promotions match the selected status or content filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {promotions.map((promo) => {
                const eligibilityPassed = promo.eligibility?.eligible ?? true;
                const remainingLabel = formatRemainingDuration(promo.endsAt, promo.status);
                const payment = promo.latestPayment;

                return (
                  <article
                    key={promo.id}
                    className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_2px_8px_rgba(32,59,53,0.03)]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#203B35]">
                              <ContentTypeIcon targetType={promo.targetType} />
                              <span>{promo.targetType || promo.type}</span>
                            </span>
                            {promo.package && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-2.5 py-0.5 text-[10.5px] font-medium text-[#203B35]">
                                <Sparkles className="h-3 w-3 text-[#9DB5A5]" />
                                {promo.package.name} · Priority +{promo.priorityScore ?? promo.package.priorityWeight}
                              </span>
                            )}
                            {promo.code && (
                              <span className="rounded-full border border-[#203B35]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#203B35]">
                                {promo.code}
                              </span>
                            )}
                          </div>

                          <h3 className="font-serif text-xl sm:text-2xl text-[#203B35] line-clamp-1">
                            {promo.targetTitle || promo.title}
                          </h3>

                          {promo.creator && (
                            <p className="text-[12.5px] text-[#5D635F]">
                              Creator:{" "}
                              <Link
                                href={`/profile/${encodeURIComponent(promo.creator.username)}`}
                                className="font-medium text-[#203B35] hover:underline"
                              >
                                {promo.creator.displayName} (@{promo.creator.username})
                              </Link>
                            </p>
                          )}
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10.5px] font-medium ${getStatusBadgeClass(
                            promo.status
                          )}`}
                        >
                          {promo.status}
                        </span>
                      </div>

                      {promo.description && (
                        <p className="text-[13px] text-[#5D635F] line-clamp-2">{promo.description}</p>
                      )}

                      {/* Eligibility, Duration & Placement Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl bg-[#F6F3EB] border border-[#203B35]/10 p-3 text-[12px]">
                        <div>
                          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                            Placement
                          </p>
                          <p className="mt-0.5 font-medium text-[#203B35]">
                            {formatPlacementLabel(promo.placementScope || promo.placement)}
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                            Duration Monitor
                          </p>
                          <p className="mt-0.5 font-medium text-[#203B35] inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-[#9DB5A5]" />
                            <span>{remainingLabel}</span>
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                            Expires
                          </p>
                          <p className="mt-0.5 font-medium text-[#203B35]">
                            {formatDateShort(promo.endsAt)}
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                            Eligibility
                          </p>
                          <p
                            className={`mt-0.5 font-medium ${
                              eligibilityPassed ? "text-[#203B35]" : "text-rose-700"
                            }`}
                          >
                            {eligibilityPassed ? "Eligible" : "Needs Review"}
                          </p>
                        </div>
                      </div>

                      {/* Payment & Performance Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#5D635F]">
                        <div className="flex flex-wrap items-center gap-3">
                          <span>
                            Impressions:{" "}
                            <strong className="text-[#203B35]">
                              {promo.impressions.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            Clicks:{" "}
                            <strong className="text-[#203B35]">
                              {promo.clicks.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            CTR:{" "}
                            <strong className="text-[#203B35]">
                              {promo.ctr ?? 0}%
                            </strong>
                          </span>
                        </div>

                        {payment && (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${getPaymentStatusClass(
                              payment.status
                            )}`}
                          >
                            <CreditCard className="h-3 w-3" />
                            Khalti NPR {payment.amountNpr.toLocaleString()} · {payment.status}
                          </span>
                        )}
                      </div>

                      {promo.status === "Rejected" && promo.rejectionReason && (
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/8 px-3 py-2 text-[12px] text-rose-700">
                          Rejection reason: {promo.rejectionReason}
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#203B35]/10">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {promo.eligibility?.targetHref && (
                          <Link
                            href={promo.eligibility.targetHref}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Content</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setReviewingPromo(promo);
                            setRejectionReason(promo.rejectionReason || "");
                            setEligibilityNotes(promo.eligibilityNotes || "");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#203B35]" />
                          <span>{promo.status === "Pending" ? "Review Request" : "Eligibility"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openPlacementModal(promo)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>Placement &amp; Priority</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {promo.status === "Pending" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === promo.id}
                              onClick={() => handleApprove(promo)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-3.5 py-1.5 text-[11.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#9DB5A5]" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === promo.id}
                              onClick={() => {
                                setReviewingPromo(promo);
                                setRejectionReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11.5px] font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {(promo.status === "Active" || promo.status === "Paused") && (
                          <button
                            type="button"
                            disabled={busyId === promo.id}
                            onClick={() =>
                              handleStatusAction(
                                promo,
                                promo.status === "Active" ? "pause" : "resume"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                          >
                            {promo.status === "Active" ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" />
                                <span>Resume</span>
                              </>
                            )}
                          </button>
                        )}

                        {promo.status === "Active" && (
                          <button
                            type="button"
                            disabled={busyId === promo.id}
                            onClick={() => handleStatusAction(promo, "expire")}
                            className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#EFECE2] px-3 py-1.5 text-[11.5px] font-medium text-[#5D635F] hover:text-[#203B35]"
                          >
                            <span>Expire</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyId === promo.id}
                          onClick={() => handleDelete(promo.id)}
                          aria-label="Delete promotion"
                          title="Delete promotion"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PROMOTION PACKAGES (3 CONFIGURABLE TIERS)                    */}
      {/* =================================================================== */}
      {activeTab === "packages" && (
        <section className="space-y-4">
          <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl text-[#203B35]">
                Promotion Packages &amp; Priority Tiers
              </h2>
              <p className="mt-1 text-[13px] text-[#5D635F]">
                Configure NPR pricing, campaign duration (expiry window), visibility priority weight,
                and supported content types (Projects, Ideas, Services).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPackageModal()}
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] self-start sm:self-auto"
            >
              <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
              Add Package
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {packages.map((pkg, idx) => (
              <div
                key={pkg.id}
                className={`rounded-3xl border p-6 flex flex-col justify-between gap-5 ${
                  pkg.isActive
                    ? idx === 2
                      ? "border-[#203B35] bg-[#FAF8F3] shadow-[0_14px_34px_-22px_rgba(32,59,53,0.3)]"
                      : "border-[#203B35]/15 bg-[#FAF8F3]"
                    : "border-[#203B35]/10 bg-[#EFECE2]/60 opacity-75"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2.5 py-0.5 font-mono text-[10px] text-[#F6F3EB]">
                        <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
                        {pkg.badgeLabel}
                      </span>
                      <h3 className="mt-2 font-serif text-2xl text-[#203B35]">{pkg.name}</h3>
                      {pkg.tagline && (
                        <p className="mt-0.5 text-[12.5px] text-[#5D635F]">{pkg.tagline}</p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] border ${
                        pkg.isActive
                          ? "bg-[#9DB5A5]/25 text-[#203B35] border-[#9DB5A5]/50"
                          : "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/15"
                      }`}
                    >
                      {pkg.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[#F6F3EB] border border-[#203B35]/10 p-4 flex items-baseline justify-between">
                    <div>
                      <span className="font-serif text-3xl text-[#203B35]">
                        NPR {pkg.priceNpr.toLocaleString()}
                      </span>
                      <span className="ml-1.5 text-[12px] text-[#5D635F]">
                        / {pkg.durationDays} days
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#203B35]">
                      Priority +{pkg.priorityWeight}
                    </span>
                  </div>

                  {pkg.description && (
                    <p className="text-[13px] leading-relaxed text-[#282B2A]/80">
                      {pkg.description}
                    </p>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                      Placement &amp; Eligible Content
                    </p>
                    <p className="text-[12.5px] font-medium text-[#203B35]">
                      {formatPlacementLabel(pkg.defaultPlacement)}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {pkg.supportedContentTypes.map((ct) => (
                        <span
                          key={ct}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#EFECE2]/80 px-2.5 py-0.5 font-mono text-[10px] text-[#203B35]"
                        >
                          <ContentTypeIcon targetType={ct} />
                          {ct}s
                        </span>
                      ))}
                    </div>
                  </div>

                  {pkg.features?.length > 0 && (
                    <ul className="space-y-1.5 pt-2 border-t border-[#203B35]/10 text-[12.5px] text-[#282B2A]/85">
                      {pkg.features.map((feat, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#416E5D] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-[#203B35]/10 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#5D635F]">
                    {pkg._count?.promotions ?? 0} campaigns
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyId(pkg.id);
                        try {
                          await updateAdminPromotionPackage(pkg.id, { isActive: !pkg.isActive });
                          await load();
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                    >
                      {pkg.isActive ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openPackageModal(pkg)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-1.5 text-[11.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
                    >
                      <Pencil className="h-3 w-3" />
                      Configure
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 3: KHALTI PAYMENT RECORDS & VERIFICATION                        */}
      {/* =================================================================== */}
      {activeTab === "payments" && (
        <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl text-[#203B35]">
                Khalti Promotion Payment Records
              </h2>
              <p className="mt-1 text-[13px] text-[#5D635F]">
                Inspect creator-to-platform Khalti checkout transactions and run live Khalti
                verification lookups by <code className="font-mono text-xs">pidx</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-2 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2] self-start sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Records
            </button>
          </div>

          {payments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#F6F3EB] p-10 text-center text-sm text-[#5D635F]">
              No Khalti promotion payment transactions recorded yet. Creators will appear here when
              they initiate promotion checkout.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[#203B35]/12 font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                    <th className="py-3 pr-4">Order / Khalti PIDX</th>
                    <th className="py-3 pr-4">Creator</th>
                    <th className="py-3 pr-4">Content &amp; Package</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Payment Status</th>
                    <th className="py-3 pr-4">Verified At</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#203B35]/8">
                  {payments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-[#F6F3EB]/60">
                      <td className="py-3.5 pr-4 align-top">
                        <p className="font-mono text-[12px] font-semibold text-[#203B35]">
                          {pay.purchaseOrderId}
                        </p>
                        <p className="font-mono text-[10.5px] text-[#5D635F] mt-0.5">
                          pidx: {pay.pidx || "—"}
                        </p>
                        {pay.transactionId && (
                          <p className="font-mono text-[10.5px] text-[#416E5D]">
                            txn: {pay.transactionId}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        {pay.payer ? (
                          <div>
                            <p className="font-medium text-[#203B35]">{pay.payer.displayName}</p>
                            <p className="font-mono text-[11px] text-[#5D635F]">
                              @{pay.payer.username}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#5D635F]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        <p className="font-medium text-[#203B35]">
                          {pay.promotion?.targetTitle || pay.promotion?.title || "Promotion"}
                        </p>
                        <p className="text-[11.5px] text-[#5D635F]">
                          {pay.package?.name || "Custom"} · {pay.promotion?.targetType || "Campaign"}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 align-top font-mono font-semibold text-[#203B35]">
                        NPR {pay.amountNpr.toLocaleString()}
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${getPaymentStatusClass(
                            pay.status
                          )}`}
                        >
                          {pay.status}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 align-top text-[12px] text-[#5D635F]">
                        {formatDateShort(pay.verifiedAt)}
                      </td>
                      <td className="py-3.5 align-top text-right">
                        <button
                          type="button"
                          disabled={!pay.pidx || busyId === pay.id}
                          onClick={() => handleVerifyPayment(pay)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#203B35] hover:text-[#F6F3EB] disabled:opacity-45 transition-colors"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{busyId === pay.id ? "Checking..." : "Verify Khalti"}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 4: PERFORMANCE STATISTICS                                       */}
      {/* =================================================================== */}
      {activeTab === "analytics" && (
        <section className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {summary.contentBreakdown.map((item) => (
              <div
                key={item.targetType}
                className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-serif text-xl text-[#203B35]">
                    <ContentTypeIcon targetType={item.targetType} />
                    Promoted {item.targetType}s
                  </span>
                  <span className="rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[11px] text-[#203B35]">
                    {item.total} total
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F6F3EB] border border-[#203B35]/10 p-3 text-center">
                  <div>
                    <p className="font-mono text-[9.5px] uppercase text-[#5D635F]">Active</p>
                    <p className="font-serif text-xl text-[#203B35]">{item.active}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[9.5px] uppercase text-[#5D635F]">Impressions</p>
                    <p className="font-serif text-xl text-[#203B35]">
                      {item.impressions.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[9.5px] uppercase text-[#5D635F]">CTR</p>
                    <p className="font-serif text-xl text-[#203B35]">{item.ctr}%</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6">
            <h3 className="font-serif text-2xl text-[#203B35] mb-4">
              Top Performing Promoted Work
            </h3>
            <div className="space-y-3">
              {topPerformers.map((promo) => {
                const maxImpr = Math.max(1, ...topPerformers.map((p) => p.impressions));
                const barWidth = Math.max(6, Math.round((promo.impressions / maxImpr) * 100));
                return (
                  <div
                    key={promo.id}
                    className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ContentTypeIcon targetType={promo.targetType} />
                        <span className="font-medium text-[#203B35] truncate">
                          {promo.targetTitle || promo.title}
                        </span>
                        <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[10px] text-[#5D635F]">
                          {promo.package?.name || promo.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 font-mono text-[11.5px] text-[#203B35]">
                        <span>{promo.impressions.toLocaleString()} impr</span>
                        <span>{promo.clicks.toLocaleString()} clicks</span>
                        <span>{promo.ctr ?? 0}% CTR</span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EFECE2] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#203B35]"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* MODAL: ELIGIBILITY & PROMOTION REQUEST REVIEW                       */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(reviewingPromo)}
        onClose={() => setReviewingPromo(null)}
        title="Promotion Eligibility & Review"
      >
        {reviewingPromo && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                {reviewingPromo.targetType || reviewingPromo.type} ·{" "}
                {reviewingPromo.package?.name || "Campaign"}
              </p>
              <h4 className="font-serif text-xl text-[#203B35]">
                {reviewingPromo.targetTitle || reviewingPromo.title}
              </h4>
              {reviewingPromo.creator && (
                <p className="text-[12.5px] text-[#5D635F]">
                  Submitted by {reviewingPromo.creator.displayName} (@
                  {reviewingPromo.creator.username})
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                Automated Eligibility Checks
              </p>
              <div className="space-y-2">
                {(reviewingPromo.eligibility?.checks ?? []).map((chk) => (
                  <div
                    key={chk.key}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] ${
                      chk.passed
                        ? "border-[#9DB5A5]/60 bg-[#9DB5A5]/15 text-[#203B35]"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-800"
                    }`}
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="h-4 w-4 text-[#416E5D] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold">{chk.label}</p>
                      <p className="text-[12px] opacity-90">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Review / Eligibility Note
              </label>
              <textarea
                rows={2}
                value={eligibilityNotes}
                onChange={(e) => setEligibilityNotes(e.target.value)}
                placeholder="Optional internal audit note..."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Rejection Reason (if rejecting)
              </label>
              <input
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Reason shown if request is rejected..."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewingPromo(null)}
                className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] text-[#203B35]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={busyId === reviewingPromo.id}
                onClick={() => handleReject(reviewingPromo)}
                className="rounded-full border border-rose-500/35 bg-rose-500/12 px-4 py-2 text-[13px] font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-50"
              >
                Reject Request
              </button>
              <button
                type="button"
                disabled={
                  busyId === reviewingPromo.id || reviewingPromo.eligibility?.eligible === false
                }
                onClick={() => handleApprove(reviewingPromo)}
                className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-45"
              >
                {busyId === reviewingPromo.id ? "Processing..." : "Approve & Activate"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL: PLACEMENT, PRIORITY & EXPIRY EDITOR                          */}
      {/* =================================================================== */}
      <Modal
        isOpen={Boolean(editingPlacementPromo)}
        onClose={() => setEditingPlacementPromo(null)}
        title="Placement, Priority & Schedule"
      >
        {editingPlacementPromo && (
          <form onSubmit={handleSavePlacement} className="space-y-4">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Visibility Placement
              </label>
              <select
                value={editPlacementScope}
                onChange={(e) => setEditPlacementScope(e.target.value as PromotionPlacementValue)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              >
                <option value="HomeAndExplore">Home Page &amp; Explore Page</option>
                <option value="Home">Home Page Only</option>
                <option value="Explore">Explore Page Only</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                  Priority Weight
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={editPriorityScore}
                  onChange={(e) => setEditPriorityScore(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={editEndsAtDate}
                  onChange={(e) => setEditEndsAtDate(e.target.value)}
                  className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-[#203B35] cursor-pointer">
              <input
                type="checkbox"
                checked={editFeaturedPlacement}
                onChange={(e) => setEditFeaturedPlacement(e.target.checked)}
                className="h-4 w-4 accent-[#203B35]"
              />
              <span>Enable promoted placement boost in live Home/Explore feeds</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlacementPromo(null)}
                className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] text-[#203B35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingPlacementPromo.id}
                className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
              >
                Save Visibility Settings
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* =================================================================== */}
      {/* MODAL: PACKAGE CONFIGURATOR                                         */}
      {/* =================================================================== */}
      <Modal
        isOpen={packageModalOpen}
        onClose={() => setPackageModalOpen(false)}
        title={editingPackage ? `Configure Package: ${editingPackage.name}` : "New Promotion Package"}
      >
        <form onSubmit={handleSavePackage} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Package Name
              </label>
              <input
                type="text"
                required
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="e.g. Studio Spotlight"
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Badge Label
              </label>
              <input
                type="text"
                required
                value={pkgBadgeLabel}
                onChange={(e) => setPkgBadgeLabel(e.target.value)}
                placeholder="e.g. Studio Spotlight"
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Tagline
            </label>
            <input
              type="text"
              value={pkgTagline}
              onChange={(e) => setPkgTagline(e.target.value)}
              placeholder="Concise visibility summary"
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Price (NPR)
              </label>
              <input
                type="number"
                required
                min={10}
                value={pkgPriceNpr}
                onChange={(e) => setPkgPriceNpr(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Duration (Days)
              </label>
              <input
                type="number"
                required
                min={1}
                max={365}
                value={pkgDurationDays}
                onChange={(e) => setPkgDurationDays(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Priority Weight
              </label>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={pkgPriorityWeight}
                onChange={(e) => setPkgPriorityWeight(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Default Placement
            </label>
            <select
              value={pkgDefaultPlacement}
              onChange={(e) => setPkgDefaultPlacement(e.target.value as PromotionPlacementValue)}
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            >
              <option value="HomeAndExplore">Home Page &amp; Explore Page</option>
              <option value="Explore">Explore Page</option>
              <option value="Home">Home Page</option>
            </select>
          </div>

          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1.5">
              Supported Content Types
            </label>
            <div className="flex flex-wrap gap-2">
              {(["Project", "Idea", "Service"] as const).map((ct) => {
                const selected = pkgContentTypes.includes(ct);
                return (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => togglePackageContentType(ct)}
                    className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium border transition-colors ${
                      selected
                        ? "bg-[#203B35] text-[#F6F3EB] border-[#203B35]"
                        : "bg-[#F6F3EB] text-[#203B35] border-[#203B35]/15"
                    }`}
                  >
                    {ct}s
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Package Description
            </label>
            <textarea
              rows={2}
              value={pkgDescription}
              onChange={(e) => setPkgDescription(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>

          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Highlights (one per line)
            </label>
            <textarea
              rows={3}
              value={pkgFeaturesText}
              onChange={(e) => setPkgFeaturesText(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>

          <label className="flex items-center gap-2 text-[13px] text-[#203B35] cursor-pointer">
            <input
              type="checkbox"
              checked={pkgIsActive}
              onChange={(e) => setPkgIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#203B35]"
            />
            <span>Available for creator checkout</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPackageModalOpen(false)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] text-[#203B35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPackage}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              {savingPackage ? "Saving..." : "Save Package"}
            </button>
          </div>
        </form>
      </Modal>

      {/* =================================================================== */}
      {/* MODAL: CREATE PLATFORM PROMOTION CAMPAIGN                           */}
      {/* =================================================================== */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Launch Promotion Campaign"
      >
        <form onSubmit={handleCreateCampaign} className="space-y-4">
          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Campaign Title
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Spring Visual Arts Feature"
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of campaign boost or eligibility..."
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Campaign Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PromotionTypeValue)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              >
                <option value="PlatformBanner">Platform Banner</option>
                <option value="FeaturedCreator">Featured Creator</option>
                <option value="CampaignBoost">Campaign Boost</option>
                <option value="SpotlightChallenge">Spotlight Challenge</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PromotionStatusValue)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              >
                <option value="Active">Active</option>
                <option value="Pending">Pending Review</option>
                <option value="Scheduled">Scheduled</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Placement
              </label>
              <select
                value={placementScope}
                onChange={(e) => setPlacementScope(e.target.value as PromotionPlacementValue)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              >
                <option value="HomeAndExplore">Home &amp; Explore</option>
                <option value="Home">Home Page</option>
                <option value="Explore">Explore Page</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Duration (Days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={durationDaysInput}
                onChange={(e) => setDurationDaysInput(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Priority Score
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={priorityInput}
                onChange={(e) => setPriorityInput(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
              Reference Code (Optional)
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. SPRINGBOOST"
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] text-[#203B35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Campaign"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
