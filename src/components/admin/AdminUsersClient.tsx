"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  Eye,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { AdminUserInspectionModal } from "@/components/admin/AdminUserInspectionModal";
import {
  deleteAdminUser,
  fetchAdminUsers,
  updateAdminUser,
  type AdminUserRecord,
  type AdminUsersSummary,
} from "@/lib/features/admin";

type UserStatusTab = "all" | "active" | "suspended" | "reported" | "recent";
type DateRangeOption = "all" | "7d" | "30d" | "90d" | "custom";

function formatShortDate(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminUsersClient({
  initialStatus = "all",
  initialUserId = "",
}: {
  initialStatus?: string;
  initialUserId?: string;
}) {
  const normalizedInitial: UserStatusTab =
    initialStatus === "active" ||
    initialStatus === "suspended" ||
    initialStatus === "reported" ||
    initialStatus === "recent"
      ? initialStatus
      : "all";

  const [statusFilter, setStatusFilter] = useState<UserStatusTab>(normalizedInitial);
  const [dateRange, setDateRange] = useState<DateRangeOption>("all");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");
  const [search, setSearch] = useState("");

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [summary, setSummary] = useState<AdminUsersSummary>({
    totalUsers: 0,
    activeUsers: 0,
    suspendedUsers: 0,
    recentUsers: 0,
    reportedUsers: 0,
    openReportedUsers: 0,
    filteredCount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  const [inspectUserId, setInspectUserId] = useState<string | null>(
    initialUserId?.trim() ? initialUserId.trim() : null
  );
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [reactivateTarget, setReactivateTarget] = useState<AdminUserRecord | null>(null);
  const [reactivateNote, setReactivateNote] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [deleteConfirmHandle, setDeleteConfirmHandle] = useState("");
  const [deleteReason, setDeleteReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        status: statusFilter,
        dateRange,
        registeredFrom: dateRange === "custom" ? registeredFrom || undefined : undefined,
        registeredTo: dateRange === "custom" ? registeredTo || undefined : undefined,
        q: search.trim() || undefined,
      });
      setSummary(res.summary);
      setUsers(res.users.filter((u) => u.role !== "ADMIN"));
    } catch (err: any) {
      setError(err?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, dateRange, registeredFrom, registeredTo, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      load();
    }, 180);
    return () => clearTimeout(timer);
  }, [load]);

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedUserId(id);
      setTimeout(() => setCopiedUserId(null), 1600);
    } catch {
      // Ignore clipboard permission denials cleanly.
    }
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setBusyId(suspendTarget.id);
    setError(null);
    setNotice(null);
    try {
      await updateAdminUser(suspendTarget.id, {
        action: "suspend",
        reason: suspendReason.trim() || "Suspended via User Management",
      });
      setNotice(`Suspended @${suspendTarget.username} and recorded entry in Audit Logs.`);
      setSuspendTarget(null);
      setSuspendReason("");
      setDetailRefreshKey((k) => k + 1);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to suspend user");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reactivateTarget) return;
    setBusyId(reactivateTarget.id);
    setError(null);
    setNotice(null);
    try {
      await updateAdminUser(reactivateTarget.id, {
        action: "unsuspend",
        reason: reactivateNote.trim() || undefined,
      });
      setNotice(`Reactivated @${reactivateTarget.username} and recorded entry in Audit Logs.`);
      setReactivateTarget(null);
      setReactivateNote("");
      setDetailRefreshKey((k) => k + 1);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to reactivate user");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    if (deleteConfirmHandle.trim() !== deleteTarget.username) {
      setError(`Type "${deleteTarget.username}" exactly to confirm permanent deletion.`);
      return;
    }
    if (deleteReason.trim().length < 5) {
      setError("Please enter a policy justification of at least 5 characters.");
      return;
    }

    setBusyId(deleteTarget.id);
    setError(null);
    setNotice(null);
    try {
      await deleteAdminUser(deleteTarget.id, deleteReason.trim());
      if (inspectUserId === deleteTarget.id) {
        setInspectUserId(null);
      }
      setNotice(
        `Permanently deleted @${deleteTarget.username} (${deleteTarget.email}) and recorded Audit Log.`
      );
      setDeleteTarget(null);
      setDeleteConfirmHandle("");
      setDeleteReason("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to delete user");
    } finally {
      setBusyId(null);
    }
  };

  const handleClearFilters = () => {
    setStatusFilter("all");
    setDateRange("all");
    setRegisteredFrom("");
    setRegisteredTo("");
    setSearch("");
  };

  const hasActiveFilters =
    statusFilter !== "all" ||
    dateRange !== "all" ||
    Boolean(registeredFrom) ||
    Boolean(registeredTo) ||
    Boolean(search.trim());

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_10px_rgba(32,59,53,0.04)]">
        <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
          User <span className="italic">Management</span>
        </h1>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`text-left rounded-2xl border p-4 transition-colors ${
              statusFilter === "all"
                ? "border-[#203B35] bg-[#EFECE2]"
                : "border-[#203B35]/10 bg-[#F6F3EB] hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Total</span>
              <Users className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.totalUsers}</p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("active")}
            className={`text-left rounded-2xl border p-4 transition-colors ${
              statusFilter === "active"
                ? "border-[#203B35] bg-[#9DB5A5]/30"
                : "border-[#203B35]/10 bg-[#9DB5A5]/18 hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Active</span>
              <UserCheck className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.activeUsers}</p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("suspended")}
            className={`text-left rounded-2xl border p-4 transition-colors ${
              statusFilter === "suspended"
                ? "border-[#203B35] bg-[#C8BDE0]/40"
                : "border-[#203B35]/10 bg-[#C8BDE0]/22 hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">
                Suspended
              </span>
              <UserX className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.suspendedUsers}</p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("reported")}
            className={`text-left rounded-2xl border p-4 transition-colors ${
              statusFilter === "reported"
                ? "border-amber-700 bg-amber-100/70"
                : "border-[#203B35]/10 bg-amber-50/80 hover:border-amber-600/40"
            }`}
          >
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Reported</span>
              <AlertTriangle className="h-4 w-4 text-amber-800" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.openReportedUsers ?? summary.reportedUsers ?? 0}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("recent")}
            className={`text-left rounded-2xl border p-4 transition-colors col-span-2 sm:col-span-1 ${
              statusFilter === "recent"
                ? "border-[#203B35] bg-[#EFECE2]"
                : "border-[#203B35]/10 bg-[#EFECE2]/65 hover:border-[#203B35]/30"
            }`}
          >
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">
                New (30d)
              </span>
              <Shield className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.recentUsers}</p>
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        {/* Search & Primary Status Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#203B35]/10">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-1">
            {(
              [
                { id: "all", label: "All Accounts" },
                { id: "active", label: "Active" },
                { id: "suspended", label: "Suspended" },
                { id: "reported", label: "Reported" },
                { id: "recent", label: "Recently Registered" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  statusFilter === tab.id
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, @handle, or User ID..."
              aria-label="Search users by name, email, username, or user ID"
              className="w-full rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-9 pr-4 py-2 text-[13px] text-[#282B2A] placeholder:text-[#92958F] focus:outline-none focus:border-[#203B35]"
            />
          </div>
        </div>

        {/* Registration Date Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#5D635F]" />
              <label
                htmlFor="user-date-range"
                className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#5D635F]"
              >
                Registered
              </label>
              <select
                id="user-date-range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
                className="bg-transparent text-[12px] font-medium text-[#203B35] focus:outline-none"
              >
                <option value="all">Any Date</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {dateRange === "custom" && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Registered from date"
                  value={registeredFrom}
                  onChange={(e) => setRegisteredFrom(e.target.value)}
                  className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1 text-[12px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                />
                <span className="text-[12px] text-[#5D635F]">to</span>
                <input
                  type="date"
                  aria-label="Registered to date"
                  value={registeredTo}
                  onChange={(e) => setRegisteredTo(e.target.value)}
                  className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-1 text-[12px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-[12px] text-[#5D635F]">
            <span>
              Showing <strong className="text-[#203B35]">{users.length}</strong>
              {typeof summary.filteredCount === "number" &&
              summary.filteredCount > users.length
                ? ` of ${summary.filteredCount}`
                : ""}{" "}
              accounts
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="rounded-full border border-[#203B35]/20 px-3 py-1 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="mt-4 rounded-xl border border-[#203B35]/20 bg-[#9DB5A5]/20 px-4 py-2.5 text-[13px] text-[#203B35]">
            {notice}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-900">
            {error}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#203B35]/10 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                <th className="py-3 pr-4 font-medium">Account & User ID</th>
                <th className="py-3 px-3 font-medium">Status & Reports</th>
                <th className="py-3 px-3 font-medium">Activity & Content</th>
                <th className="py-3 px-3 font-medium">Registered</th>
                <th className="py-3 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203B35]/08">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#5D635F]">
                    Loading registered users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#5D635F]">
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const suspended = u.isSuspended || Boolean(u.suspendedAt);
                  const counts = u._count;
                  const isBusy = busyId === u.id;
                  const openReports = u.openReportsCount ?? 0;

                  return (
                    <tr key={u.id} className="hover:bg-[#EFECE2]/40 transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#203B35]">{u.displayName}</div>
                        <div className="font-mono text-[11px] text-[#5D635F]">
                          @{u.username} · {u.email}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyId(u.id)}
                            title={`Copy full User ID: ${u.id}`}
                            className="inline-flex items-center gap-1 rounded border border-[#203B35]/12 bg-[#F6F3EB] px-1.5 py-0.5 font-mono text-[10px] text-[#5D635F] hover:text-[#203B35]"
                          >
                            <span>ID: {u.id.slice(0, 8)}...</span>
                            {copiedUserId === u.id ? (
                              <Check className="h-2.5 w-2.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-2.5 w-2.5" />
                            )}
                          </button>
                          {(u.moderationHistoryCount ?? 0) > 0 && (
                            <span className="rounded bg-[#EFECE2] px-1.5 py-0.5 font-mono text-[10px] text-[#5D635F]">
                              {u.moderationHistoryCount} audit{" "}
                              {u.moderationHistoryCount === 1 ? "event" : "events"}
                            </span>
                          )}
                        </div>
                        {suspended && u.suspendedReason && (
                          <div className="mt-1 text-[11px] text-rose-700">
                            Reason: {u.suspendedReason}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              suspended
                                ? "bg-rose-100 text-rose-800"
                                : "bg-[#9DB5A5]/28 text-[#203B35]"
                            }`}
                          >
                            {suspended ? "Suspended" : "Active"}
                          </span>

                          {openReports > 0 && (
                            <button
                              type="button"
                              onClick={() => setInspectUserId(u.id)}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-900 hover:bg-amber-200/80"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {openReports} Open Report{openReports === 1 ? "" : "s"}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-[12px] text-[#5D635F]">
                        <div>
                          {counts
                            ? `${counts.createdProjects} proj · ${counts.createdIdeas} ideas · ${counts.creatorServices} svc`
                            : "—"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#92958F]">
                          Last active:{" "}
                          {u.lastActiveAt ? formatShortDate(u.lastActiveAt) : "No session"}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-[12px] text-[#5D635F] whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </td>

                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectUserId(u.id)}
                            title="Inspect account"
                            aria-label={`Inspect @${u.username}`}
                            className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#203B35]/20 bg-[#F6F3EB] text-[#203B35] hover:bg-[#EFECE2]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md bg-[#203B35] px-2 py-1 text-[10.5px] font-medium text-[#F6F3EB] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 z-20">
                              Inspect
                            </span>
                          </button>

                          {suspended ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setReactivateTarget(u);
                                setReactivateNote("");
                              }}
                              title="Reactivate account"
                              aria-label={`Reactivate @${u.username}`}
                              className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#203B35]/25 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md bg-[#203B35] px-2 py-1 text-[10.5px] font-medium text-[#F6F3EB] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 z-20">
                                Reactivate
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSuspendTarget(u);
                                setSuspendReason("");
                              }}
                              title="Suspend account"
                              aria-label={`Suspend @${u.username}`}
                              className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              <span className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md bg-[#203B35] px-2 py-1 text-[10.5px] font-medium text-[#F6F3EB] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 z-20">
                                Suspend
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setDeleteTarget(u);
                              setDeleteConfirmHandle("");
                              setDeleteReason("");
                            }}
                            title="Delete account"
                            aria-label={`Delete @${u.username}`}
                            className="group relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md bg-[#203B35] px-2 py-1 text-[10.5px] font-medium text-[#F6F3EB] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 z-20">
                              Delete
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Account Dossier Modal */}
      <AdminUserInspectionModal
        userId={inspectUserId}
        refreshKey={detailRefreshKey}
        onClose={() => setInspectUserId(null)}
        onRequestSuspend={(user) => {
          setSuspendTarget(user);
          setSuspendReason("");
        }}
        onRequestReactivate={(user) => {
          setReactivateTarget(user);
          setReactivateNote("");
        }}
        onRequestDelete={(user) => {
          setDeleteTarget(user);
          setDeleteConfirmHandle("");
          setDeleteReason("");
        }}
        onMutated={load}
        busy={Boolean(busyId)}
      />

      {/* Suspend Account Modal */}
      <Modal
        isOpen={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        eyebrow="Policy Enforcement"
        title={`Suspend @${suspendTarget?.username || ""}`}
        subtitle="Suspended accounts cannot sign in or access protected studio actions until reactivated. Recorded in Audit Logs."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmSuspend} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#5D635F] mb-1.5">
              Suspension Reason
            </label>
            <textarea
              required
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Describe the policy violation or moderation justification..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSuspendTarget(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[12.5px] text-[#5D635F] hover:text-[#203B35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === suspendTarget?.id}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              Confirm Suspension
            </button>
          </div>
        </form>
      </Modal>

      {/* Reactivate Account Modal */}
      <Modal
        isOpen={Boolean(reactivateTarget)}
        onClose={() => setReactivateTarget(null)}
        eyebrow="Account Recovery"
        title={`Reactivate @${reactivateTarget?.username || ""}`}
        subtitle="Restores standard account sign-in and platform access. Recorded in Audit Logs."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmReactivate} className="space-y-4">
          {reactivateTarget?.suspendedReason && (
            <div className="rounded-xl border border-[#203B35]/12 bg-[#EFECE2]/70 px-3.5 py-2.5 text-[12px] text-[#5D635F]">
              Previous suspension reason:{" "}
              <strong className="text-[#203B35]">{reactivateTarget.suspendedReason}</strong>
            </div>
          )}
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#5D635F] mb-1.5">
              Reactivation Note (Optional)
            </label>
            <textarea
              rows={2}
              value={reactivateNote}
              onChange={(e) => setReactivateNote(e.target.value)}
              placeholder="Optional note for the audit trail (e.g., appeal approved)..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReactivateTarget(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[12.5px] text-[#5D635F] hover:text-[#203B35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === reactivateTarget?.id}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              Confirm Reactivation
            </button>
          </div>
        </form>
      </Modal>

      {/* Permanent Account Deletion Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        eyebrow="Irreversible Action"
        title={`Permanently Delete @${deleteTarget?.username || ""}`}
        subtitle="Permanently removes this account, projects, bookings, and profile data. This action cannot be undone and is recorded in Audit Logs."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmDelete} className="space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-900">
            Account: <strong>{deleteTarget?.displayName}</strong> ({deleteTarget?.email})
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#5D635F] mb-1.5">
              Policy Justification (Required)
            </label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Document the policy violation or verified deletion request..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-[13px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#5D635F] mb-1.5">
              Type <span className="text-[#203B35]">{deleteTarget?.username}</span> to confirm
            </label>
            <input
              required
              type="text"
              value={deleteConfirmHandle}
              onChange={(e) => setDeleteConfirmHandle(e.target.value)}
              placeholder={deleteTarget?.username || ""}
              className="w-full rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-[13px] text-[#282B2A] focus:outline-none focus:border-rose-700"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[12.5px] text-[#5D635F] hover:text-[#203B35]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                busyId === deleteTarget?.id ||
                deleteConfirmHandle.trim() !== deleteTarget?.username ||
                deleteReason.trim().length < 5
              }
              className="rounded-full bg-rose-700 px-5 py-2 text-[12.5px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              Permanently Delete Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
