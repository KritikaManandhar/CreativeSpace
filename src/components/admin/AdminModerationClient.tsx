"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  fetchAdminReports,
  resolveAdminReport,
  type AdminReportRecord,
  type ModerationReportStatus,
} from "@/lib/features/admin";

export function AdminModerationClient() {
  const [filter, setFilter] = useState<"ALL" | ModerationReportStatus>("Open");
  const [reports, setReports] = useState<AdminReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<AdminReportRecord | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [decisionStatus, setDecisionStatus] = useState<"Resolved" | "Dismissed">("Resolved");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminReports(filter === "ALL" ? undefined : filter);
      setReports(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load moderation reports");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReport) return;
    setBusyId(activeReport.id);
    try {
      await resolveAdminReport(activeReport.id, decisionStatus, resolutionNote.trim() || undefined);
      setActiveReport(null);
      setResolutionNote("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update moderation case");
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickReopen = async (reportId: string) => {
    setBusyId(reportId);
    try {
      await resolveAdminReport(reportId, "Open");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to reopen case");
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
            Trust &amp; Safety Queue
          </span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
          Reports &amp; <span className="italic">Moderation Cases</span>
        </h1>
        <p className="mt-2 text-[14px] text-[#5D635F]">
          Review pending reports, inspect target content context, and resolve or dismiss unresolved
          moderation cases.
        </p>
      </section>

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-1">
            {(["Open", "Resolved", "Dismissed", "ALL"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                  filter === status
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                {status === "Open" ? "Pending / Unresolved" : status === "ALL" ? "All Cases" : status}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11.5px] text-[#5D635F]">
            {reports.length} case{reports.length === 1 ? "" : "s"}
          </span>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-900">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-3">
          {loading ? (
            <p className="py-10 text-center text-[13px] text-[#5D635F]">Loading reports...</p>
          ) : reports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShieldCheck className="h-9 w-9 text-[#9DB5A5]" />
              <p className="mt-2 font-serif text-xl text-[#203B35]">Queue is clear</p>
              <p className="mt-1 text-[13px] text-[#5D635F]">
                No moderation reports in this status category.
              </p>
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB]/75 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#C8BDE0]/35 px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[#203B35]">
                      <ShieldAlert className="h-3 w-3" />
                      {rep.targetType}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        rep.status === "Open"
                          ? "bg-amber-100 text-amber-900"
                          : rep.status === "Resolved"
                          ? "bg-[#9DB5A5]/30 text-[#203B35]"
                          : "bg-[#EFECE2] text-[#5D635F]"
                      }`}
                    >
                      {rep.status === "Resolved" && <CheckCircle2 className="h-3 w-3" />}
                      {rep.status}
                    </span>
                    <span className="font-mono text-[11px] text-[#5D635F]">
                      Target ID: {rep.targetId.slice(0, 8)}…
                    </span>
                  </div>

                  <p className="text-[14px] font-medium text-[#203B35]">{rep.reason}</p>
                  <p className="text-[12px] text-[#5D635F]">
                    Reported by {rep.reporter?.displayName || "User"} (@
                    {rep.reporter?.username || "member"}) on{" "}
                    {new Date(rep.createdAt).toLocaleDateString()}
                  </p>
                  {rep.resolutionNote && (
                    <p className="text-[12px] text-[#203B35]/80 bg-[#FAF8F3] border border-[#203B35]/10 rounded-lg px-3 py-1.5">
                      Resolution note: {rep.resolutionNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {rep.status === "Open" ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={() => {
                          setActiveReport(rep);
                          setDecisionStatus("Resolved");
                          setResolutionNote("");
                        }}
                        className="rounded-full bg-[#203B35] px-4 py-1.5 text-[12px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rep.id}
                        onClick={() => {
                          setActiveReport(rep);
                          setDecisionStatus("Dismissed");
                          setResolutionNote("");
                        }}
                        className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-1.5 text-[12px] font-medium text-[#282B2A] hover:bg-[#EFECE2]"
                      >
                        Dismiss
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleQuickReopen(rep.id)}
                      className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-1.5 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                    >
                      Reopen Case
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <Modal
        isOpen={Boolean(activeReport)}
        onClose={() => setActiveReport(null)}
        eyebrow="Moderation Decision"
        title={`${decisionStatus === "Resolved" ? "Resolve" : "Dismiss"} Report`}
        subtitle={`Target: ${activeReport?.targetType || ""} (${activeReport?.targetId || ""})`}
        maxWidth="md"
      >
        <form onSubmit={handleSubmitDecision} className="space-y-4">
          <div>
            <label className="block text-[12.5px] font-medium text-[#203B35] mb-1.5">
              Resolution Note (optional)
            </label>
            <textarea
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Document what action was taken or why the report was dismissed..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:border-[#203B35]"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setActiveReport(null)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              Confirm {decisionStatus}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
