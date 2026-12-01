"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  Users,
  DollarSign,
  MessageSquare,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Send,
  ExternalLink,
  Sparkles,
  ArrowRight,
  Clock,
} from "lucide-react";

export interface ApplicationDetailData {
  id: string;
  ideaId: string;
  idea: {
    id: string;
    title: string;
    category: string;
    coverImage?: string | null;
    status: string;
  };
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
  proposals?: Array<{
    id: string;
    proposerId: string;
    proposer: {
      id: string;
      displayName: string;
      username: string;
    };
    amount: number;
    explanation?: string | null;
    status: string;
    createdAt: string | Date;
  }>;
}

interface ReviewApplicationModalProps {
  application: ApplicationDetailData | null;
  isOpen: boolean;
  onClose: () => void;
  onDecisionSuccess: (appId: string, action: "accept" | "reject") => void;
  onCounterSuccess?: (appId: string, newProposal: any) => void;
  onOpenChat?: (userId: string, username: string) => void;
}

export function ReviewApplicationModal({
  application,
  isOpen,
  onClose,
  onDecisionSuccess,
  onCounterSuccess,
  onOpenChat,
}: ReviewApplicationModalProps) {
  const [mounted, setMounted] = useState(false);
  const [isCounterOpen, setIsCounterOpen] = useState(false);
  const [counterAmount, setCounterAmount] = useState<number | "">("");
  const [counterExplanation, setCounterExplanation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setIsCounterOpen(false);
      setCounterAmount("");
      setCounterExplanation("");
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen || !mounted || !application) return null;

  const handleDecision = async (action: "accept" | "reject") => {
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/ideas/${application.ideaId}/applications/${application.id}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || `Failed to ${action} application`);
      }

      onDecisionSuccess(application.id, action);
      onClose();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendCounteroffer = async () => {
    if (!counterAmount || Number(counterAmount) <= 0) {
      setError("Please specify a valid counteroffer amount in NPR");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/ideas/${application.ideaId}/applications/${application.id}/negotiate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(counterAmount),
            explanation: counterExplanation.trim() || undefined,
          }),
        }
      );

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to submit counteroffer");
      }

      if (onCounterSuccess) {
        onCounterSuccess(application.id, json.data);
      }
      setIsCounterOpen(false);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to submit counteroffer");
    } finally {
      setSubmitting(false);
    }
  };

  const isPending = application.status === "Pending";

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-app-title"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto"
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl border border-[#203B35]/20 bg-[#FAF8F3] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35]/08 text-[#203B35]">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2 py-0.5 rounded-full">
                Application Review
              </span>
              <h2
                id="review-app-title"
                className="font-serif text-lg font-medium text-[#203B35] truncate max-w-md mt-0.5"
              >
                {application.role.title} — {application.idea.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#203B35]/08 hover:text-[#203B35] transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Applicant Profile Card */}
          <div className="rounded-2xl border border-[#203B35]/12 bg-white p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              {application.applicant.avatarUrl ? (
                <img
                  src={application.applicant.avatarUrl}
                  alt={application.applicant.displayName}
                  className="h-12 w-12 rounded-full object-cover border border-[#203B35]/10"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#203B35] font-serif text-base font-bold text-[#FAF8F3]">
                  {application.applicant.displayName?.[0] ||
                    application.applicant.username?.[0] ||
                    "A"}
                </div>
              )}
              <div>
                <h3 className="text-sm font-semibold text-[#203B35]">
                  {application.applicant.displayName || application.applicant.username}
                </h3>
                <p className="text-xs text-[#5D635F] font-mono">
                  @{application.applicant.username}
                </p>
                {application.applicant.bio && (
                  <p className="mt-1 text-xs text-[#282B2A]/80 line-clamp-2">
                    {application.applicant.bio}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/creators/${application.applicant.username}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                <span>Profile</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              {onOpenChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChat(
                      application.applicant.id,
                      application.applicant.username
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35]/08 px-3 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#203B35]/15 transition-colors"
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Message</span>
                </button>
              )}
            </div>
          </div>

          {/* Application Details */}
          <div className="rounded-2xl border border-[#203B35]/12 bg-white p-5 space-y-4 shadow-sm">
            <div>
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                Cover Statement & Motivation
              </span>
              <p className="mt-1.5 text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed bg-[#FAF8F3] p-3.5 rounded-xl border border-[#203B35]/08">
                {application.message || "No statement provided."}
              </p>
            </div>

            {application.skillsAndExperience && (
              <div>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Relevant Skills & Experience
                </span>
                <p className="mt-1.5 text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed bg-[#FAF8F3] p-3.5 rounded-xl border border-[#203B35]/08">
                  {application.skillsAndExperience}
                </p>
              </div>
            )}

            {application.contribution && (
              <div>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Proposed Contribution
                </span>
                <p className="mt-1.5 text-xs text-[#282B2A]/90 whitespace-pre-wrap leading-relaxed bg-[#FAF8F3] p-3.5 rounded-xl border border-[#203B35]/08">
                  {application.contribution}
                </p>
              </div>
            )}
          </div>

          {/* Compensation Terms & Negotiation Section */}
          <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#203B35] font-semibold flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5 text-[#203B35]" />
                <span>Compensation Terms</span>
              </span>
              <span className="font-mono text-[11px] text-[#5D635F]">
                Negotiation Status:{" "}
                <span className="font-semibold text-[#203B35]">
                  {application.negotiationStatus || "Standard"}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white p-3 border border-[#203B35]/10 space-y-1">
                <span className="text-[11px] text-[#5D635F]">Original Role Terms</span>
                <p className="font-bold text-[#203B35]">
                  {application.role.compensationType === "Fixed" &&
                  application.role.compensationAmount
                    ? `${application.role.compensationCurrency || "NPR"} ${Number(
                        application.role.compensationAmount
                      ).toLocaleString()}`
                    : application.role.compensationType === "Unpaid"
                    ? "Unpaid"
                    : "Negotiable"}
                </p>
              </div>

              <div className="rounded-xl bg-white p-3 border border-[#203B35]/10 space-y-1">
                <span className="text-[11px] text-[#5D635F]">Applicant's Proposal</span>
                <p className="font-bold text-[#203B35]">
                  {application.proposedAmount
                    ? `NPR ${Number(application.proposedAmount).toLocaleString()}`
                    : "Accepted original terms"}
                </p>
                {application.proposedExplanation && (
                  <p className="text-[10.5px] text-[#5D635F] italic">
                    "{application.proposedExplanation}"
                  </p>
                )}
              </div>
            </div>

            {/* Negotiation History if any */}
            {application.proposals && application.proposals.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#203B35]/10">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  Proposal History ({application.proposals.length})
                </span>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {application.proposals.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-[#203B35]/06"
                    >
                      <div>
                        <span className="font-semibold text-[#203B35]">
                          {p.proposer.displayName}:
                        </span>{" "}
                        <span className="text-[#5D635F]">{p.explanation || "Counteroffer"}</span>
                      </div>
                      <span className="font-mono font-bold text-[#203B35]">
                        NPR {p.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Make Counteroffer Drawer */}
            {isCounterOpen && (
              <div className="rounded-xl border border-[#203B35]/20 bg-white p-4 space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#203B35]">
                    Propose Counteroffer
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsCounterOpen(false)}
                    className="text-[#5D635F] hover:text-[#203B35] text-xs"
                  >
                    Cancel
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                      Counter Amount (NPR)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={counterAmount}
                      onChange={(e) =>
                        setCounterAmount(
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                      placeholder="e.g. 12000"
                      className="w-full sm:w-48 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                      Explanation / Note
                    </label>
                    <textarea
                      rows={2}
                      value={counterExplanation}
                      onChange={(e) => setCounterExplanation(e.target.value)}
                      placeholder="Explain your budget or scope adjustment..."
                      className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSendCounteroffer}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    <span>Send Counteroffer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="flex flex-wrap items-center justify-between border-t border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0 gap-3">
          <div>
            {isPending && !isCounterOpen && (
              <button
                type="button"
                onClick={() => setIsCounterOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                <span>Make Counteroffer</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isPending ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDecision("reject")}
                  className="rounded-full border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  Decline Application
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDecision("accept")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#E5A93C]" />
                  <span>{submitting ? "Processing..." : "Accept Application"}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#203B35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
