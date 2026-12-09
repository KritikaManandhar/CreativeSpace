"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  FolderGit2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  fetchAdminUserDetail,
  resolveAdminReport,
  type AdminUserDetailResponse,
  type AdminUserRecord,
} from "@/lib/features/admin";

interface AdminUserInspectionModalProps {
  userId: string | null;
  refreshKey?: number;
  onClose: () => void;
  onRequestSuspend: (user: AdminUserRecord) => void;
  onRequestReactivate: (user: AdminUserRecord) => void;
  onRequestDelete: (user: AdminUserRecord) => void;
  onMutated: () => Promise<void>;
  busy?: boolean;
}

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function AdminUserInspectionModal({
  userId,
  refreshKey = 0,
  onClose,
  onRequestSuspend,
  onRequestReactivate,
  onRequestDelete,
  onMutated,
  busy = false,
}: AdminUserInspectionModalProps) {
  const [tab, setTab] = useState<"overview" | "portfolio" | "moderation">("overview");
  const [detail, setDetail] = useState<AdminUserDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [noteByReportId, setNoteByReportId] = useState<Record<string, string>>({});

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUserDetail(id);
      setDetail(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load user dossier");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setTab("overview");
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setDetail(null);
      return;
    }
    loadDetail(userId);
  }, [userId, refreshKey, loadDetail]);

  const handleCopyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted browser contexts.
    }
  };

  const handleResolveUserReport = async (
    reportId: string,
    status: "Resolved" | "Dismissed"
  ) => {
    if (!userId) return;
    setReportBusyId(reportId);
    setError(null);
    try {
      await resolveAdminReport(reportId, status, noteByReportId[reportId]);
      await Promise.all([loadDetail(userId), onMutated()]);
    } catch (err: any) {
      setError(err?.message || "Failed to update report status");
    } finally {
      setReportBusyId(null);
    }
  };

  const user = detail?.user;
  const isSuspended = Boolean(user?.isSuspended || user?.suspendedAt);
  const isAdmin = user?.role === "ADMIN";
  const openReportsCount =
    detail?.reportsAgainst.filter((report) => report.status === "Open").length || 0;

  const toUserRecord = (): AdminUserRecord | null => {
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      role: user.role === "ADMIN" ? "ADMIN" : "USER",
      isSuspended: user.isSuspended,
      suspendedAt: user.suspendedAt,
      suspendedReason: user.suspendedReason,
      disciplines: user.disciplines,
      lastActiveAt: user.lastActiveAt,
      createdAt: user.createdAt,
    };
  };

  const showcaseProjects =
    user?.portfolio?.portfolioProjects && user.portfolio.portfolioProjects.length > 0
      ? user.portfolio.portfolioProjects.map((entry) => ({
          id: entry.project.id,
          title: entry.project.title,
          description: entry.project.description,
          category: entry.project.category,
          status: entry.project.status,
          visibility: entry.project.visibility,
          createdAt: entry.project.createdAt,
          featured: entry.featured,
          _count: entry.project._count,
        }))
      : (user?.createdProjects || []).map((project) => ({
          ...project,
          featured: false,
        }));

  return (
    <Modal
      isOpen={Boolean(userId)}
      onClose={onClose}
      eyebrow="Account Dossier"
      title={user ? `${user.displayName} (@${user.username})` : "Inspect Account"}
      subtitle={user ? user.email : "Loading account profile, portfolio, and moderation history..."}
      maxWidth="2xl"
    >
      {loading && !detail ? (
        <div className="py-12 text-center text-[13px] text-[#5D635F]">
          Loading account inspection dossier...
        </div>
      ) : error && !detail ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
          {error}
        </div>
      ) : user ? (
        <div className="space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[12.5px] text-rose-900">
              {error}
            </div>
          )}

          {/* Sub-navigation tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3">
            <div className="inline-flex rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-1">
              <button
                type="button"
                onClick={() => setTab("overview")}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  tab === "overview"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                Account Overview
              </button>
              <button
                type="button"
                onClick={() => setTab("portfolio")}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  tab === "portfolio"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                Profile & Portfolio
              </button>
              <button
                type="button"
                onClick={() => setTab("moderation")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  tab === "moderation"
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                Reports & Moderation
                {(openReportsCount > 0 || (detail?.moderationHistory.length || 0) > 0) && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                      openReportsCount > 0
                        ? "bg-amber-200 text-amber-950"
                        : tab === "moderation"
                          ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                          : "bg-[#203B35]/10 text-[#203B35]"
                    }`}
                  >
                    {openReportsCount > 0
                      ? `${openReportsCount} open`
                      : detail?.moderationHistory.length}
                  </span>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  isSuspended
                    ? "bg-rose-100 text-rose-800"
                    : "bg-[#9DB5A5]/30 text-[#203B35]"
                }`}
              >
                {isSuspended ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                {isSuspended ? "Suspended" : "Active"}
              </span>
              {openReportsCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-900">
                  <AlertTriangle className="h-3 w-3" />
                  {openReportsCount} Open {openReportsCount === 1 ? "Report" : "Reports"}
                </span>
              )}
              <Link
                href={`/profile/${encodeURIComponent(user.username)}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1 text-[11px] font-medium text-[#203B35] hover:bg-[#F6F3EB]"
              >
                Public Profile
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {tab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-2.5">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    Identity & Access
                  </p>
                  <div className="space-y-1.5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5D635F]">User ID</span>
                      <button
                        type="button"
                        onClick={() => handleCopyId(user.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#203B35]/15 bg-[#F6F3EB] px-2 py-0.5 font-mono text-[11px] text-[#203B35] hover:bg-[#EFECE2]"
                        title="Copy User ID"
                      >
                        <span className="max-w-[175px] truncate">{user.id}</span>
                        {copiedId ? (
                          <Check className="h-3 w-3 text-emerald-700" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#5D635F]" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5D635F]">Display Name</span>
                      <span className="font-medium text-[#203B35]">{user.displayName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5D635F]">Handle</span>
                      <span className="font-mono text-[#203B35]">@{user.username}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5D635F]">Email</span>
                      <span className="text-[#203B35] truncate max-w-[210px]">{user.email}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-2.5">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    Registration & Activity
                  </p>
                  <div className="space-y-1.5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[#5D635F]">
                        <Calendar className="h-3.5 w-3.5" />
                        Registered
                      </span>
                      <span className="text-[#203B35]">{formatDateTime(user.createdAt)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[#5D635F]">
                        <Clock className="h-3.5 w-3.5" />
                        Last Active
                      </span>
                      <span className="text-[#203B35]">
                        {user.lastActiveAt ? formatDateTime(user.lastActiveAt) : "No session recorded"}
                      </span>
                    </div>
                  </div>

                  {isSuspended && (
                    <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-900">
                      <p className="font-medium">
                        Suspended {user.suspendedAt ? `on ${formatDateTime(user.suspendedAt)}` : ""}
                      </p>
                      {user.suspendedReason && (
                        <p className="mt-0.5 text-rose-800">Reason: {user.suspendedReason}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-3">
                  Platform Contributions & Reach
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
                  {[
                    { label: "Projects", value: user._count?.createdProjects ?? 0 },
                    { label: "Ideas", value: user._count?.createdIdeas ?? 0 },
                    { label: "Services", value: user._count?.creatorServices ?? 0 },
                    { label: "Bookings (Creator)", value: user._count?.bookingsAsCreator ?? 0 },
                    { label: "Bookings (Client)", value: user._count?.bookingsAsClient ?? 0 },
                    { label: "Reports Filed", value: user._count?.reports ?? 0 },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg border border-[#203B35]/08 bg-[#F6F3EB] px-3 py-2"
                    >
                      <p className="text-[11px] text-[#5D635F]">{stat.label}</p>
                      <p className="mt-0.5 font-serif text-xl text-[#203B35]">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "portfolio" && (
            <div className="space-y-4">

              <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    <FolderGit2 className="h-3.5 w-3.5 text-[#203B35]" />
                    Portfolio & Public Showcase ({showcaseProjects.length})
                  </p>
                </div>
                {showcaseProjects.length === 0 ? (
                  <p className="text-[12.5px] text-[#92958F]">
                    No portfolio or public projects published yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {showcaseProjects.map((project) => (
                      <div
                        key={project.id}
                        className="rounded-xl border border-[#203B35]/10 bg-[#F6F3EB] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-[13px] text-[#203B35]">
                              {project.title}
                            </p>
                            <p className="text-[11px] text-[#5D635F]">
                              {project.category} · {project.status} · {project.visibility}
                            </p>
                          </div>
                          {project.featured && (
                            <span className="rounded-full bg-[#9DB5A5]/30 px-2 py-0.5 font-mono text-[10px] text-[#203B35]">
                              Featured
                            </span>
                          )}
                        </div>
                        {project.description && (
                          <p className="mt-1.5 line-clamp-2 text-[12px] text-[#5D635F]">
                            {project.description}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[#5D635F]">
                          <span>
                            {project._count?.versions ?? 0} versions · {project._count?.likes ?? 0}{" "}
                            likes
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-2.5">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                  <Briefcase className="h-3.5 w-3.5 text-[#203B35]" />
                  Offered Services ({user.creatorServices.length})
                </p>
                {user.creatorServices.length === 0 ? (
                  <p className="text-[12.5px] text-[#92958F]">No creator services listed.</p>
                ) : (
                  <div className="divide-y divide-[#203B35]/08">
                    {user.creatorServices.map((svc) => (
                      <div key={svc.id} className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[13px] font-medium text-[#203B35]">{svc.title}</p>
                          <p className="text-[11.5px] text-[#5D635F]">
                            {svc.category} · {svc.pricingModel} · {svc.durationMinutes} min
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            svc.isActive
                              ? "bg-[#9DB5A5]/28 text-[#203B35]"
                              : "bg-[#EFECE2] text-[#5D635F]"
                          }`}
                        >
                          {svc.isActive ? "Active" : "Paused"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "moderation" && (
            <div className="space-y-4">
              {/* Reports Against Account */}
              <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    <ShieldAlert className="h-3.5 w-3.5 text-[#203B35]" />
                    Reports Against This Account ({detail?.reportsAgainst.length || 0})
                  </p>
                  {openReportsCount > 0 && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                      {openReportsCount} Unresolved
                    </span>
                  )}
                </div>

                {!detail?.reportsAgainst.length ? (
                  <p className="text-[12.5px] text-[#92958F]">
                    No user reports have been filed against this account.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.reportsAgainst.map((report) => {
                      const isReportBusy = reportBusyId === report.id;
                      return (
                        <div
                          key={report.id}
                          className="rounded-xl border border-[#203B35]/12 bg-[#F6F3EB] p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                report.status === "Open"
                                  ? "bg-amber-100 text-amber-900"
                                  : report.status === "Resolved"
                                    ? "bg-[#9DB5A5]/35 text-[#203B35]"
                                    : "bg-[#EFECE2] text-[#5D635F]"
                              }`}
                            >
                              {report.status}
                            </span>
                            <span className="font-mono text-[11px] text-[#5D635F]">
                              {formatDateTime(report.createdAt)}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#282B2A]">{report.reason}</p>
                          <p className="text-[11.5px] text-[#5D635F]">
                            Reported by:{" "}
                            {report.reporter
                              ? `${report.reporter.displayName} (@${report.reporter.username})`
                              : report.reporterId}
                          </p>
                          {report.resolutionNote && (
                            <p className="rounded-lg bg-[#EFECE2]/80 px-2.5 py-1.5 text-[12px] text-[#203B35]">
                              Resolution note: {report.resolutionNote}
                            </p>
                          )}

                          {report.status === "Open" && (
                            <div className="pt-1 flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={noteByReportId[report.id] || ""}
                                onChange={(e) =>
                                  setNoteByReportId((prev) => ({
                                    ...prev,
                                    [report.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional moderation resolution note..."
                                className="flex-1 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-[12px] text-[#282B2A] focus:outline-none focus:border-[#203B35]"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isReportBusy}
                                  onClick={() => handleResolveUserReport(report.id, "Resolved")}
                                  className="rounded-full bg-[#203B35] px-3 py-1.5 text-[11.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
                                >
                                  Resolve
                                </button>
                                <button
                                  type="button"
                                  disabled={isReportBusy}
                                  onClick={() => handleResolveUserReport(report.id, "Dismissed")}
                                  className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-[11.5px] font-medium text-[#5D635F] hover:text-[#203B35] disabled:opacity-50"
                                >
                                  Dismiss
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

              {/* Moderation Audit Timeline */}
              <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-3">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                  <FileText className="h-3.5 w-3.5 text-[#203B35]" />
                  Moderation & Audit History ({detail?.moderationHistory.length || 0})
                </p>
                {!detail?.moderationHistory.length ? (
                  <p className="text-[12.5px] text-[#92958F]">
                    No administrative moderation events recorded for this account.
                  </p>
                ) : (
                  <div className="divide-y divide-[#203B35]/08">
                    {detail.moderationHistory.map((entry) => {
                      const reason =
                        entry.metadata && typeof entry.metadata.reason === "string"
                          ? entry.metadata.reason
                          : null;
                      return (
                        <div key={entry.id} className="py-2.5 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-2.5 py-0.5 font-mono text-[10.5px] text-[#203B35]">
                              {entry.action}
                            </span>
                            <span className="font-mono text-[11px] text-[#5D635F]">
                              {formatDateTime(entry.createdAt)}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[#203B35]">{entry.summary}</p>
                          {reason && (
                            <p className="text-[12px] text-[#5D635F]">Reason: {reason}</p>
                          )}
                          <p className="text-[11px] text-[#92958F]">
                            Actor: {entry.admin ? `@${entry.admin.username}` : entry.adminId}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reports Submitted By This User */}
              {Boolean(detail?.reportsSubmitted.length) && (
                <div className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-4 space-y-2.5">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    Reports Submitted By User ({detail?.reportsSubmitted.length})
                  </p>
                  <div className="divide-y divide-[#203B35]/08">
                    {detail?.reportsSubmitted.map((item) => (
                      <div key={item.id} className="py-2 flex items-start justify-between gap-3">
                        <div className="text-[12px]">
                          <p className="font-medium text-[#203B35]">
                            {item.targetType} ({item.targetId.slice(0, 8)}...)
                          </p>
                          <p className="text-[#5D635F]">{item.reason}</p>
                        </div>
                        <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 text-[10.5px] text-[#5D635F] shrink-0">
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#203B35]/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[12.5px] text-[#5D635F] hover:text-[#203B35]"
            >
              Close Dossier
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {isSuspended ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const rec = toUserRecord();
                    if (rec) onRequestReactivate(rec);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/25 bg-[#F6F3EB] px-4 py-2 text-[12.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reactivate Account
                </button>
              ) : (
                !isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const rec = toUserRecord();
                      if (rec) onRequestSuspend(rec);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-[12.5px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Suspend Account
                  </button>
                )
              )}

              {!isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const rec = toUserRecord();
                    if (rec) onRequestDelete(rec);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-[12.5px] font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Permanently Delete
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
