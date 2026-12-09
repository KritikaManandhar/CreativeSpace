"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Flag, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useSession } from "@/components/providers/AuthProvider";
import { reportCreator } from "@/lib/features/profile";

const REPORT_CATEGORIES = [
  "Harassment or abusive behavior",
  "Spam, scam, or misleading offer",
  "Impersonation or stolen work",
  "Inappropriate or prohibited content",
  "Other policy violation",
] as const;

export interface ReportProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorId?: string | null;
  creatorUsername?: string | null;
  creatorDisplayName?: string | null;
  sourceContext?: string;
}

export function ReportProfileModal({
  isOpen,
  onClose,
  creatorId,
  creatorUsername,
  creatorDisplayName,
  sourceContext,
}: ReportProfileModalProps) {
  const { data: session, status } = useSession();
  const user = session?.user ?? null;
  const [category, setCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCategory(REPORT_CATEGORIES[0]);
    setReason("");
    setError(null);
    setSubmitted(false);
  }, [isOpen, creatorId, creatorUsername]);

  const targetLabel = creatorDisplayName || (creatorUsername ? `@${creatorUsername}` : "this creator");
  const isSelf = Boolean(
    user &&
      ((creatorId && user.id === creatorId) ||
        (!creatorId &&
          creatorUsername &&
          user.username.toLowerCase() === creatorUsername.trim().toLowerCase()))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSelf) {
      setError("You cannot report your own profile.");
      return;
    }

    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Please describe the issue in at least 5 characters.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await reportCreator(creatorId || undefined, trimmed, {
        creatorUsername: creatorUsername || undefined,
        category,
        sourceContext,
      });
      setSubmitted(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to submit creator report.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      eyebrow="Trust & Safety"
      title={`Report ${targetLabel}`}
      subtitle={
        creatorUsername
          ? `Submit a profile report for @${creatorUsername} to CreativeSpace moderation.`
          : "Submit a creator profile report to CreativeSpace moderation."
      }
      maxWidth="md"
    >
      {status === "unauthenticated" ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB] p-4">
            <ShieldAlert className="h-5 w-5 shrink-0 text-[#203B35] mt-0.5" />
            <div className="text-[13.5px] leading-relaxed text-[#282B2A]">
              <p className="font-medium text-[#203B35]">Sign in required</p>
              <p className="mt-1 text-[#5D635F]">
                Please sign in to your CreativeSpace account to report a creator profile.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-[12.5px] font-medium text-[#5D635F] hover:text-[#203B35]"
            >
              Cancel
            </button>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
            >
              Sign In
            </Link>
          </div>
        </div>
      ) : submitted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-[#9DB5A5]/60 bg-[#9DB5A5]/15 p-4">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#203B35] mt-0.5" />
            <div className="text-[13.5px] leading-relaxed text-[#282B2A]">
              <p className="font-medium text-[#203B35]">Profile report submitted</p>
              <p className="mt-1 text-[#5D635F]">
                Thank you for helping keep CreativeSpace safe. Administrators can review this report for{" "}
                <span className="font-medium text-[#203B35]">{targetLabel}</span> in moderation &amp; user management.
              </p>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {isSelf && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>You cannot report your own profile.</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-2">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
              Reason Category
            </p>
            <div className="flex flex-wrap gap-2">
              {REPORT_CATEGORIES.map((item) => {
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    className={`rounded-full px-3 py-1.5 text-[12px] transition-colors ${
                      active
                        ? "bg-[#203B35] text-[#F6F3EB] font-medium"
                        : "border border-[#203B35]/15 bg-[#F6F3EB] text-[#282B2A] hover:border-[#203B35]/35"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="report-profile-details"
              className="block font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]"
            >
              Details
            </label>
            <textarea
              id="report-profile-details"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why you are reporting this creator profile..."
              maxLength={800}
              disabled={isSelf || submitting}
              className="w-full rounded-2xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2.5 text-[13px] text-[#282B2A] placeholder:text-[#92958F] focus:border-[#203B35] focus:outline-none disabled:opacity-60"
            />
            <p className="text-[11px] text-[#5D635F]">
              Include relevant context so administrators can review this report accurately.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#203B35]/10">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-[12.5px] font-medium text-[#5D635F] hover:text-[#203B35] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSelf || submitting || reason.trim().length < 5}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{submitting ? "Submitting..." : "Submit Report"}</span>
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export interface ReportCreatorButtonProps {
  creatorId?: string | null;
  creatorUsername?: string | null;
  creatorDisplayName?: string | null;
  sourceContext?: string;
  variant?: "icon" | "pill";
  className?: string;
}

export function ReportCreatorButton({
  creatorId,
  creatorUsername,
  creatorDisplayName,
  sourceContext,
  variant = "icon",
  className = "",
}: ReportCreatorButtonProps) {
  const { data: session } = useSession();
  const user = session?.user ?? null;
  const [modalOpen, setModalOpen] = useState(false);

  if (!creatorId && !creatorUsername) {
    return null;
  }

  const isSelf = Boolean(
    user &&
      ((creatorId && user.id === creatorId) ||
        (!creatorId &&
          creatorUsername &&
          user.username.toLowerCase() === creatorUsername.trim().toLowerCase()))
  );

  if (isSelf) {
    return null;
  }

  const label = creatorDisplayName
    ? `Report ${creatorDisplayName}'s profile`
    : creatorUsername
    ? `Report @${creatorUsername}'s profile`
    : "Report creator profile";

  return (
    <>
      {variant === "pill" ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(true);
          }}
          aria-label={label}
          title={label}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-2 text-[13px] font-medium text-[#5D635F] hover:border-rose-300 hover:bg-rose-50/70 hover:text-rose-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${className}`}
        >
          <Flag className="h-3.5 w-3.5" />
          <span>Report</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(true);
          }}
          aria-label={label}
          title="Report creator profile"
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#203B35]/12 bg-[#F6F3EB]/80 text-[#5D635F] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${className}`}
        >
          <Flag className="h-3 w-3" />
        </button>
      )}

      <ReportProfileModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        creatorId={creatorId}
        creatorUsername={creatorUsername}
        creatorDisplayName={creatorDisplayName}
        sourceContext={sourceContext}
      />
    </>
  );
}
