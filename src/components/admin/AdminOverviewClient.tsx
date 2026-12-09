"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderKanban,
  Lightbulb,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  BookingActivityChart,
  ContentGrowthChart,
  PromotionActivityChart,
  UserGrowthChart,
} from "@/components/admin/AdminCharts";
import {
  fetchAdminOverview,
  resolveAdminReport,
  updateAdminUser,
  type AdminOverviewResponse,
  type AdminReportRecord,
  type AdminUserRecord,
} from "@/lib/features/admin";

function formatRelativeTime(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatMoney(minorUnits: number, currency: string) {
  const value = (minorUnits || 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `$${value.toFixed(0)}`;
  }
}

function DeltaPill({
  current,
  previous,
  bucketLabel,
  suffix = "",
}: {
  current: number;
  previous?: number | null;
  bucketLabel?: string;
  suffix?: string;
}) {
  const hasPrev = typeof previous === "number" && !Number.isNaN(previous);
  const diff = hasPrev ? current - previous : current;
  const isUp = current > 0 || diff > 0;
  const isDown = hasPrev && diff < 0 && current < previous;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] tracking-wide border ${
        isDown
          ? "bg-amber-50/90 text-amber-800 border-amber-200"
          : isUp
            ? "bg-[#9DB5A5]/22 text-[#162A26] border-[#9DB5A5]/45"
            : "bg-[#EFECE2] text-[#5D635F] border-[#203B35]/10"
      }`}
      title={
        hasPrev && bucketLabel
          ? `${current}${suffix} in ${bucketLabel} vs ${previous}${suffix} prior period`
          : undefined
      }
    >
      {isDown ? (
        <TrendingDown className="w-2.5 h-2.5 shrink-0" />
      ) : (
        <TrendingUp className="w-2.5 h-2.5 shrink-0" />
      )}
      <span>
        +{current.toLocaleString()}
        {suffix} {bucketLabel ? `(${bucketLabel})` : "this period"}
      </span>
    </span>
  );
}

export function AdminOverviewClient() {
  const [range, setRange] = useState<"30d" | "6m">("6m");
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [userTab, setUserTab] = useState<"recent" | "suspended">("recent");
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  const [reportModal, setReportModal] = useState<{
    report: AdminReportRecord;
    nextStatus: "Resolved" | "Dismissed";
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");

  const load = useCallback(async (selectedRange: "30d" | "6m") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview(selectedRange);
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load admin overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(range);
  }, [load, range]);

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setBusyAction(`user:${suspendTarget.id}`);
    setError(null);
    try {
      await updateAdminUser(suspendTarget.id, {
        action: "suspend",
        reason: suspendReason.trim() || "Policy violation",
      });
      setSuspendTarget(null);
      setSuspendReason("");
      await load(range);
    } catch (err: any) {
      setError(err?.message || "Failed to suspend user");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReinstateUser = async (userId: string) => {
    setBusyAction(`user:${userId}`);
    setError(null);
    try {
      await updateAdminUser(userId, { action: "unsuspend" });
      await load(range);
    } catch (err: any) {
      setError(err?.message || "Failed to reinstate user");
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmReportResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModal) return;
    setBusyAction(`report:${reportModal.report.id}`);
    setError(null);
    try {
      await resolveAdminReport(
        reportModal.report.id,
        reportModal.nextStatus,
        resolutionNote.trim() || undefined
      );
      setReportModal(null);
      setResolutionNote("");
      await load(range);
    } catch (err: any) {
      setError(err?.message || "Failed to update report");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-3xl bg-[#EFECE2] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-2xl bg-[#EFECE2] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-2xl bg-[#EFECE2] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="h-72 rounded-3xl bg-[#EFECE2] animate-pulse" />
          <div className="h-72 rounded-3xl bg-[#EFECE2] animate-pulse" />
        </div>
      </div>
    );
  }

  const stats = data?.stats;
  const deltas = stats?.deltas;

  const inventoryCards = stats
    ? [
        {
          label: "Total Users",
          value: stats.totalUsers,
          sub: `${stats.newUsersLast30Days} joined in 30d`,
          delta: (
            <DeltaPill
              current={deltas?.newUsers ?? 0}
              previous={deltas?.prevNewUsers}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: Users,
          href: "/admin/users",
          accent: "bg-[#203B35]/8 text-[#203B35]",
        },
        {
          label: "Active Users (7d)",
          value: stats.activeUsers7d,
          sub: `${stats.activeUsers30d} in 30d • ${stats.standingActiveUsers} standing`,
          delta: (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] bg-[#9DB5A5]/22 text-[#162A26] border border-[#9DB5A5]/45">
              {stats.totalUsers > 0
                ? `${Math.round((stats.activeUsers30d / stats.totalUsers) * 100)}% 30d active`
                : "0% active"}
            </span>
          ),
          icon: UserCheck,
          href: "/admin/users?status=active",
          accent: "bg-[#9DB5A5]/25 text-[#203B35]",
        },
        {
          label: "Total Ideas",
          value: stats.totalIdeas,
          sub: "Open creator pitches",
          delta: (
            <DeltaPill
              current={deltas?.newIdeas ?? 0}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: Lightbulb,
          href: "/admin/content",
          accent: "bg-[#C8BDE0]/35 text-[#203B35]",
        },
        {
          label: "Total Projects",
          value: stats.totalProjects,
          sub: `${stats.totalCategories} disciplines • ${stats.totalAssets} assets`,
          delta: (
            <DeltaPill
              current={deltas?.newProjects ?? 0}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: FolderKanban,
          href: "/admin/content",
          accent: "bg-[#203B35]/8 text-[#203B35]",
        },
        {
          label: "Total Posts",
          value: stats.totalPosts,
          sub: "Community studio updates",
          delta: (
            <DeltaPill
              current={deltas?.newPosts ?? 0}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: FileText,
          href: "/admin/content",
          accent: "bg-[#9DB5A5]/25 text-[#203B35]",
        },
        {
          label: "Total Services",
          value: stats.totalServices,
          sub: `${stats.activeServices} live listings`,
          delta: (
            <DeltaPill
              current={deltas?.newServices ?? 0}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: Briefcase,
          href: "/admin/content",
          accent: "bg-[#203B35]/8 text-[#203B35]",
        },
        {
          label: "Total Bookings",
          value: stats.totalBookings,
          sub: `${stats.completedBookings} completed • ${stats.closedBookings} closed`,
          delta: (
            <DeltaPill
              current={deltas?.newBookings ?? 0}
              previous={deltas?.prevNewBookings}
              bucketLabel={deltas?.bucketLabel}
            />
          ),
          icon: BookOpen,
          href: "/admin/bookings",
          accent: "bg-[#9DB5A5]/25 text-[#203B35]",
        },
        {
          label: "Active Promotions",
          value: stats.activePromotions,
          sub: `${stats.totalPromotions} total campaigns`,
          delta: (
            <DeltaPill
              current={deltas?.promoImpressions ?? 0}
              previous={deltas?.prevPromoImpressions}
              bucketLabel={deltas?.bucketLabel}
              suffix=" impr"
            />
          ),
          icon: Megaphone,
          href: "/admin/promotions",
          accent: "bg-[#C8BDE0]/40 text-[#203B35]",
        },
      ]
    : [];

  const shownUsers =
    userTab === "suspended" ? data?.users.suspended ?? [] : data?.users.recent ?? [];

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <section className="relative overflow-hidden rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_12px_rgba(32,59,53,0.04)]">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#C8BDE0]/25 blur-3xl pointer-events-none" />
        <div className="absolute right-24 -bottom-16 w-52 h-52 rounded-full bg-[#9DB5A5]/20 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 mb-2.5">
              <CelestialSpark className="w-3.5 h-3.5 text-[#203B35]" />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.22em] text-[#5D635F]">
                Platform Operations Console
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#203B35]">
              CreativeSpace Executive Overview
            </h1>
            <p className="mt-2 text-[14px] text-[#5D635F] max-w-2xl leading-relaxed">
              Prioritized moderation alerts, verified user activity telemetry, marketplace bookings,
              campaigns, and governance audit logs across the entire platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-full border border-[#203B35]/15 bg-[#EFECE2] p-1">
              {(["30d", "6m"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setRange(opt)}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                    range === opt
                      ? "bg-[#203B35] text-[#FAF8F3]"
                      : "text-[#5D635F] hover:text-[#203B35]"
                  }`}
                >
                  {opt === "30d" ? "Last 30 Days" : "Last 6 Months"}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => load(range)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-4 py-2 text-[12.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-800 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Interactive Alert Banner when Open Reports > 0 */}
      {stats && stats.pendingReports > 0 ? (
        <section
          aria-label="Urgent moderation notice"
          className="rounded-2xl border border-amber-400/55 bg-amber-50/85 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-[0_2px_8px_rgba(180,83,9,0.06)]"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[13.5px] font-medium text-[#203B35]">
                {stats.pendingReports} open moderation{" "}
                {stats.pendingReports === 1 ? "case requires" : "cases require"} review
              </p>
              <p className="text-[12px] text-[#5D635F]">
                {stats.resolvedReports} resolved and {stats.dismissedReports} dismissed to date.
                Review target context directly below.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#moderation-queue"
              className="rounded-full bg-[#203B35] px-4 py-1.5 text-[12px] font-medium text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
            >
              Jump to Queue
            </a>
            <Link
              href="/admin/moderation"
              className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-1.5 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
            >
              Full Console
            </Link>
          </div>
        </section>
      ) : null}

      {/* Prioritized Needs Attention Strip */}
      {stats ? (
        <section aria-label="Needs Attention">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5D635F]">
              Needs Attention
            </h2>
            <span className="text-[12px] text-[#5D635F]">
              Operational signals requiring triage
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Pending Reports */}
            <a
              href="#moderation-queue"
              className={`group rounded-2xl border p-5 transition-all flex flex-col justify-between gap-3 ${
                stats.pendingReports > 0
                  ? "border-amber-300 bg-[#FAF8F3] hover:border-amber-400 shadow-[0_2px_10px_rgba(180,83,9,0.06)]"
                  : "border-[#203B35]/12 bg-[#FAF8F3] hover:border-[#203B35]/28"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#5D635F]">
                  Pending Reports
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    stats.pendingReports > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-[#9DB5A5]/25 text-[#203B35]"
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-serif text-3xl text-[#203B35] leading-none">
                    {stats.pendingReports}
                  </p>
                  <p className="mt-1.5 text-[12px] text-[#5D635F]">
                    {stats.pendingReports > 0
                      ? `${stats.totalReports} total filed • review below`
                      : `Queue clear • ${stats.totalReports} total filed`}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5D635F] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </a>

            {/* Suspended Users */}
            <button
              type="button"
              onClick={() => {
                setUserTab("suspended");
                document.getElementById("users-overview")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group text-left rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 hover:border-[#203B35]/28 transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#5D635F]">
                  Suspended Users
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    stats.suspendedUsers > 0
                      ? "bg-rose-100 text-rose-800"
                      : "bg-[#203B35]/8 text-[#203B35]"
                  }`}
                >
                  <UserX className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="font-serif text-3xl text-[#203B35] leading-none">
                    {stats.suspendedUsers}
                  </p>
                  <p className="mt-1.5 text-[12px] text-[#5D635F]">
                    {stats.suspendedUsers > 0
                      ? "Click to inspect & reinstate in Users Overview"
                      : "All accounts currently in good standing"}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5D635F] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </button>

            {/* Active Bookings */}
            <Link
              href="/admin/bookings"
              className="group rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 hover:border-[#203B35]/28 transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#5D635F]">
                  Active Bookings
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#C8BDE0]/40 text-[#203B35] flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <p className="font-serif text-3xl text-[#203B35] leading-none">
                      {stats.activeBookings}
                    </p>
                    <DeltaPill
                      current={deltas?.completedBookings ?? 0}
                      previous={deltas?.prevCompletedBookings}
                      bucketLabel={deltas?.bucketLabel}
                      suffix=" done"
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] text-[#5D635F]">
                    {stats.completedBookings} completed • {stats.totalBookings} total sessions
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5D635F] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </Link>
          </div>
        </section>
      ) : null}

      {/* Platform Inventory & Growth Telemetry */}
      <section aria-label="Platform Inventory">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5D635F]">
            Platform Inventory & Growth
          </h2>
          <span className="text-[12px] text-[#5D635F]">
            {stats?.totalStorageMB ?? 0} MB media stored •{" "}
            {deltas?.bucketLabel ? `Deltas show ${deltas.bucketLabel}` : "Live counts"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {inventoryCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                href={card.href}
                className="group rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-4 sm:p-5 shadow-[0_1px_6px_rgba(32,59,53,0.03)] hover:border-[#203B35]/30 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${card.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {card.delta}
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#5D635F]">
                    {card.label}
                  </p>
                  <p className="font-serif text-2xl sm:text-[26px] text-[#203B35] leading-tight mt-0.5">
                    {card.value.toLocaleString()}
                  </p>
                  <p className="text-[11.5px] text-[#5D635F] mt-0.5 line-clamp-1">{card.sub}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Growth & Activity Charts */}
      {data?.charts ? (
        <section aria-label="Platform Analytics Charts">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5D635F]">
              Growth & Activity Telemetry
            </h2>
            <span className="text-[12px] text-[#5D635F]">
              Hover, click, or Tab through data points to inspect period buckets
            </span>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <UserGrowthChart data={data.charts.userGrowth} />
            <ContentGrowthChart data={data.charts.contentGrowth} />
            <BookingActivityChart data={data.charts.bookingActivity} />
            <PromotionActivityChart data={data.charts.promotionActivity} />
          </div>
        </section>
      ) : null}

      {/* Users & Moderation Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Users Overview with Recent | Suspended toggle */}
        <div
          id="users-overview"
          className="xl:col-span-7 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">
                User Directory Snapshot
              </p>
              <h2 className="font-serif text-2xl text-[#203B35]">
                {userTab === "suspended" ? "Suspended Accounts" : "Recently Registered Users"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="tablist"
                aria-label="User list view"
                className="inline-flex rounded-full border border-[#203B35]/15 bg-[#EFECE2] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={userTab === "recent"}
                  onClick={() => setUserTab("recent")}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    userTab === "recent"
                      ? "bg-[#203B35] text-[#FAF8F3]"
                      : "text-[#5D635F] hover:text-[#203B35]"
                  }`}
                >
                  Recent ({data?.users.recent.length ?? 0})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={userTab === "suspended"}
                  onClick={() => setUserTab("suspended")}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    userTab === "suspended"
                      ? "bg-[#203B35] text-[#FAF8F3]"
                      : "text-[#5D635F] hover:text-[#203B35]"
                  }`}
                >
                  Suspended ({data?.stats.suspendedUsers ?? 0})
                </button>
              </div>

              <Link
                href="/admin/users"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#203B35] hover:underline"
              >
                All Users <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
            <div className="rounded-xl bg-[#EFECE2]/80 px-3 py-2">
              <p className="font-mono text-[10px] uppercase text-[#5D635F]">Active 7d</p>
              <p className="font-serif text-lg text-[#203B35]">{data?.stats.activeUsers7d ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#EFECE2]/80 px-3 py-2">
              <p className="font-mono text-[10px] uppercase text-[#5D635F]">Standing</p>
              <p className="font-serif text-lg text-[#203B35]">{data?.users.activeCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#EFECE2]/80 px-3 py-2">
              <p className="font-mono text-[10px] uppercase text-[#5D635F]">Suspended</p>
              <p className="font-serif text-lg text-[#203B35]">{data?.users.suspendedCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-[#EFECE2]/80 px-3 py-2">
              <p className="font-mono text-[10px] uppercase text-[#5D635F]">Joined 7d</p>
              <p className="font-serif text-lg text-[#203B35]">{data?.stats.recentUsersCount ?? 0}</p>
            </div>
          </div>

          <div className="divide-y divide-[#203B35]/10">
            {shownUsers.length === 0 ? (
              <p className="py-6 text-[13px] text-[#5D635F]">
                {userTab === "suspended"
                  ? "No accounts are currently suspended."
                  : "No registered users found yet."}
              </p>
            ) : (
              shownUsers.map((user) => {
                const isSuspended = user.isSuspended || Boolean(user.suspendedAt);
                const isBusy = busyAction === `user:${user.id}`;
                return (
                  <div
                    key={user.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-[14px] text-[#282B2A] truncate">
                          {user.displayName}
                        </span>
                        <span className="font-mono text-[11px] text-[#5D635F]">@{user.username}</span>
                        <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[10px] uppercase text-[#203B35]">
                          {user.role}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            isSuspended
                              ? "bg-rose-100 text-rose-800"
                              : "bg-[#9DB5A5]/30 text-[#162A26]"
                          }`}
                        >
                          {isSuspended ? "Suspended" : "Active"}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#5D635F] truncate mt-0.5">
                        {isSuspended && user.suspendedReason
                          ? `Reason: ${user.suspendedReason}`
                          : `${user.email} • Joined ${formatRelativeTime(user.createdAt)} • Seen ${
                              user.lastActiveAt ? formatRelativeTime(user.lastActiveAt) : "not yet"
                            }`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {user.role !== "ADMIN" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isSuspended) {
                              handleReinstateUser(user.id);
                            } else {
                              setSuspendReason("");
                              setSuspendTarget(user);
                            }
                          }}
                          className={`rounded-full px-3 py-1 text-[11.5px] font-medium border transition-colors disabled:opacity-50 ${
                            isSuspended
                              ? "border-[#203B35]/20 text-[#203B35] hover:bg-[#9DB5A5]/25"
                              : "border-rose-300 text-rose-800 hover:bg-rose-50"
                          }`}
                        >
                          {isBusy ? "Updating..." : isSuspended ? "Reinstate" : "Suspend"}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#5D635F]">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#203B35]" /> Admin
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Enriched Moderation Queue */}
        <div
          id="moderation-queue"
          className="xl:col-span-5 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)] flex flex-col"
        >
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">
                Trust & Safety
              </p>
              <h2 className="font-serif text-2xl text-[#203B35]">Pending Reports</h2>
            </div>
            <Link
              href="/admin/moderation"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#203B35] hover:underline"
            >
              Moderation <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 divide-y divide-[#203B35]/10">
            {(data?.moderation.pendingReports.length ?? 0) === 0 ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="w-8 h-8 text-[#9DB5A5] mx-auto mb-2" />
                <p className="font-serif text-lg text-[#203B35]">Moderation queue is clear</p>
                <p className="text-[12.5px] text-[#5D635F] mt-1">
                  All user reports and unresolved moderation cases have been handled.
                </p>
              </div>
            ) : (
              data?.moderation.pendingReports.map((report) => {
                const isBusy = busyAction === `report:${report.id}`;
                return (
                  <div key={report.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#C8BDE0]/45 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#203B35]">
                        {report.targetType}
                      </span>
                      <span className="font-mono text-[11px] text-[#92958F]">
                        {formatRelativeTime(report.createdAt)}
                      </span>
                    </div>

                    {report.targetTitle ? (
                      <div className="rounded-xl bg-[#EFECE2]/75 px-3 py-2 border border-[#203B35]/8">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[12.5px] font-medium text-[#203B35] truncate">
                            {report.targetTitle}
                          </p>
                          {report.targetHref ? (
                            <Link
                              href={report.targetHref}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#203B35] hover:underline shrink-0"
                            >
                              Inspect <ExternalLink className="w-3 h-3" />
                            </Link>
                          ) : null}
                        </div>
                        {report.targetSubtitle ? (
                          <p className="text-[11px] text-[#5D635F] truncate mt-0.5">
                            {report.targetSubtitle}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <p className="text-[13px] text-[#282B2A] leading-snug">{report.reason}</p>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11.5px] text-[#5D635F]">
                        Reported by @{report.reporter?.username || "member"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setResolutionNote("");
                            setReportModal({ report, nextStatus: "Resolved" });
                          }}
                          className="rounded-full bg-[#203B35] px-3 py-1 text-[11px] font-medium text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setResolutionNote("");
                            setReportModal({ report, nextStatus: "Dismissed" });
                          }}
                          className="rounded-full border border-[#203B35]/20 px-3 py-1 text-[11px] font-medium text-[#5D635F] hover:bg-[#EFECE2] disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Bookings & Promotions Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">
                Service Marketplace
              </p>
              <h2 className="font-serif text-2xl text-[#203B35]">Active & Completed Bookings</h2>
            </div>
            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#203B35] hover:underline"
            >
              Manage Bookings <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {[...(data?.bookings.active ?? []), ...(data?.bookings.completed ?? [])]
              .slice(0, 6)
              .map((booking) => (
                <div
                  key={booking.id}
                  className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB]/75 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#203B35] truncate">
                      {booking.projectTitle || booking.service?.title || "Creator Booking"}
                    </p>
                    <p className="text-[12px] text-[#5D635F] truncate">
                      @{booking.client?.username || "client"} {"->"} @{booking.creator?.username || "creator"}
                      {booking.scheduledDateLabel ? ` • ${booking.scheduledDateLabel}` : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[12px] font-medium text-[#203B35]">
                      {formatMoney(booking.agreedPriceInMinorUnits, booking.currency)}
                    </p>
                    <span
                      className={`inline-block mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        booking.status === "Completed"
                          ? "bg-[#9DB5A5]/30 text-[#162A26]"
                          : "bg-[#C8BDE0]/40 text-[#203B35]"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                </div>
              ))}
            {(data?.bookings.active.length ?? 0) + (data?.bookings.completed.length ?? 0) === 0 ? (
              <p className="py-6 text-[13px] text-[#5D635F]">No active or completed bookings yet.</p>
            ) : null}
          </div>
        </div>

        <div className="xl:col-span-6 rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">
                Campaign Management
              </p>
              <h2 className="font-serif text-2xl text-[#203B35]">Active Promotions</h2>
            </div>
            <Link
              href="/admin/promotions"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#203B35] hover:underline"
            >
              Manage Promotions <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {(data?.promotions.active ?? []).map((promo) => (
              <div
                key={promo.id}
                className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB]/75 px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[13.5px] font-medium text-[#203B35] truncate">{promo.title}</p>
                    {promo.code ? (
                      <span className="rounded-md bg-[#EFECE2] px-2 py-0.5 font-mono text-[10px] text-[#203B35]">
                        {promo.code}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[12px] text-[#5D635F] truncate mt-0.5">
                    {promo.placement} • {promo.targetScope}
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono text-[11px] text-[#5D635F]">
                  <div>
                    <strong className="text-[#203B35]">{promo.impressions.toLocaleString()}</strong> impr
                  </div>
                  <div>
                    <strong className="text-[#203B35]">{promo.clicks}</strong> clicks •{" "}
                    <strong className="text-[#203B35]">{promo.redemptions}</strong> uses
                  </div>
                </div>
              </div>
            ))}
            {(data?.promotions.active.length ?? 0) === 0 ? (
              <p className="py-6 text-[13px] text-[#5D635F]">
                No active promotions running right now.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Recent Administrative Activities */}
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)]">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#203B35]/8 text-[#203B35] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">
                Governance Audit Trail
              </p>
              <h2 className="font-serif text-2xl text-[#203B35]">Recent Administrative Activities</h2>
            </div>
          </div>
          <Link
            href="/admin/activity"
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#203B35] hover:underline"
          >
            Full Log <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#203B35]/10">
          {(data?.recentAdminActivities ?? []).map((entry) => (
            <div
              key={entry.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#203B35] shrink-0">
                  {entry.action.replace(/_/g, " ")}
                </span>
                <p className="text-[13px] text-[#282B2A] truncate">{entry.summary}</p>
              </div>
              <div className="flex items-center gap-2.5 text-[11.5px] text-[#5D635F] shrink-0">
                <span>@{entry.admin?.username || "admin"}</span>
                <span className="font-mono">{formatRelativeTime(entry.createdAt)}</span>
              </div>
            </div>
          ))}
          {(data?.recentAdminActivities.length ?? 0) === 0 ? (
            <p className="py-6 text-[13px] text-[#5D635F]">No administrative activities logged yet.</p>
          ) : null}
        </div>
      </section>

      {/* Suspend User Confirmation Modal */}
      <Modal
        isOpen={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        eyebrow="Account Action"
        title={`Suspend @${suspendTarget?.username || ""}`}
        subtitle="Suspended accounts cannot sign in or access protected studio actions until reinstated."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmSuspend} className="space-y-4">
          <div>
            <label
              htmlFor="overview-suspend-reason"
              className="block text-[12.5px] font-medium text-[#203B35] mb-1.5"
            >
              Suspension Reason
            </label>
            <textarea
              id="overview-suspend-reason"
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Provide a clear moderation note for the audit log..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2.5 text-[13.5px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSuspendTarget(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className="rounded-full bg-rose-700 px-5 py-2 text-[13px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              {busyAction ? "Suspending..." : "Confirm Suspension"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Report Resolution / Dismissal Modal with Optional Note */}
      <Modal
        isOpen={Boolean(reportModal)}
        onClose={() => setReportModal(null)}
        eyebrow="Moderation Review"
        title={`${reportModal?.nextStatus === "Resolved" ? "Resolve" : "Dismiss"} ${
          reportModal?.report.targetType || "Report"
        } Case`}
        subtitle={reportModal?.report.targetTitle || reportModal?.report.reason}
        maxWidth="md"
      >
        <form onSubmit={handleConfirmReportResolution} className="space-y-4">
          <div>
            <label
              htmlFor="overview-resolution-note"
              className="block text-[12.5px] font-medium text-[#203B35] mb-1.5"
            >
              Resolution Note (optional)
            </label>
            <textarea
              id="overview-resolution-note"
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder={
                reportModal?.nextStatus === "Resolved"
                  ? "Document the enforcement or corrective action taken..."
                  : "Optionally record why this report was dismissed..."
              }
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2.5 text-[13.5px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReportModal(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className={`rounded-full px-5 py-2 text-[13px] font-medium text-[#FAF8F3] disabled:opacity-50 ${
                reportModal?.nextStatus === "Resolved"
                  ? "bg-[#203B35] hover:bg-[#162A26]"
                  : "bg-[#5D635F] hover:bg-[#282B2A]"
              }`}
            >
              {busyAction
                ? "Saving..."
                : reportModal?.nextStatus === "Resolved"
                  ? "Confirm Resolve"
                  : "Confirm Dismiss"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
