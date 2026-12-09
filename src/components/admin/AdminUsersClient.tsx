"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Shield, UserCheck, UserX, Users } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  fetchAdminUsers,
  updateAdminUser,
  type AdminUserRecord,
} from "@/lib/features/admin";

export function AdminUsersClient({ initialStatus = "all" }: { initialStatus?: string }) {
  const normalizedInitial =
    initialStatus === "active" || initialStatus === "suspended" || initialStatus === "recent"
      ? initialStatus
      : "all";

  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended" | "recent">(
    normalizedInitial
  );
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [summary, setSummary] = useState({
    totalUsers: 0,
    activeUsers: 0,
    suspendedUsers: 0,
    recentUsers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({ status: statusFilter, q: search.trim() || undefined });
      setSummary(res.summary);
      setUsers(res.users);
    } catch (err: any) {
      setError(err?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setBusyId(suspendTarget.id);
    try {
      await updateAdminUser(suspendTarget.id, {
        action: "suspend",
        reason: suspendReason.trim() || "Policy violation",
      });
      setSuspendTarget(null);
      setSuspendReason("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to suspend user");
    } finally {
      setBusyId(null);
    }
  };

  const handleUnsuspend = async (userId: string) => {
    setBusyId(userId);
    try {
      await updateAdminUser(userId, { action: "unsuspend" });
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to reinstate user");
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (userId: string, role: "USER" | "ADMIN") => {
    setBusyId(userId);
    try {
      await updateAdminUser(userId, { action: "set_role", role });
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update role");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="inline-flex items-center gap-2 mb-2">
          <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
            Member Governance
          </span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
          Registered <span className="italic">Users</span>
        </h1>
        <p className="mt-2 text-[14px] text-[#5D635F]">
          Inspect active, suspended, and recently registered users, review contributions, and manage
          account status.
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Total</span>
              <Users className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.totalUsers}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#9DB5A5]/20 p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Active</span>
              <UserCheck className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.activeUsers}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#C8BDE0]/25 p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">
                Suspended
              </span>
              <UserX className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.suspendedUsers}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#EFECE2] p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">
                Recent (30d)
              </span>
              <Shield className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.recentUsers}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#203B35]/10">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-1">
            {(["all", "active", "suspended", "recent"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                  statusFilter === tab
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                {tab === "recent" ? "Recently Registered" : tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, @username, email..."
              className="w-full rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-9 pr-4 py-2 text-[13px] text-[#282B2A] placeholder:text-[#92958F] focus:outline-none focus:border-[#203B35]"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-900">
            {error}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#203B35]/10 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                <th className="py-3 pr-4 font-medium">User</th>
                <th className="py-3 px-3 font-medium">Role</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-3 font-medium">Platform Activity</th>
                <th className="py-3 px-3 font-medium">Joined</th>
                <th className="py-3 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203B35]/08">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5D635F]">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5D635F]">
                    No users match the selected filter.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const suspended = u.isSuspended || Boolean(u.suspendedAt);
                  const counts = u._count;
                  const isBusy = busyId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#EFECE2]/40 transition-colors">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#203B35]">{u.displayName}</div>
                        <div className="font-mono text-[11px] text-[#5D635F]">
                          @{u.username} · {u.email}
                        </div>
                        {suspended && u.suspendedReason && (
                          <div className="mt-1 text-[11px] text-rose-700">
                            Reason: {u.suspendedReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <select
                          aria-label={`Role for ${u.username}`}
                          disabled={isBusy}
                          value={u.role === "ADMIN" ? "ADMIN" : "USER"}
                          onChange={(e) =>
                            handleRoleChange(u.id, e.target.value as "USER" | "ADMIN")
                          }
                          className="rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3 py-1 font-mono text-[11px] text-[#203B35] focus:outline-none"
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            suspended
                              ? "bg-rose-100 text-rose-800"
                              : "bg-[#9DB5A5]/28 text-[#203B35]"
                          }`}
                        >
                          {suspended ? "Suspended" : "Active"}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-[12px] text-[#5D635F]">
                        {counts
                          ? `${counts.createdProjects} proj · ${counts.createdIdeas} ideas · ${counts.createdPosts} posts · ${counts.creatorServices} svc`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-[12px] text-[#5D635F] whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        {suspended ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUnsuspend(u.id)}
                            className="rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-3.5 py-1 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                          >
                            Reinstate
                          </button>
                        ) : (
                          u.role !== "ADMIN" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSuspendTarget(u);
                                setSuspendReason("");
                              }}
                              className="rounded-full border border-rose-300 bg-rose-50 px-3.5 py-1 text-[11.5px] font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Suspend
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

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
            <label className="block text-[12.5px] font-medium text-[#203B35] mb-1.5">
              Suspension Reason
            </label>
            <textarea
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
              disabled={Boolean(busyId)}
              className="rounded-full bg-rose-700 px-5 py-2 text-[13px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              Confirm Suspension
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
