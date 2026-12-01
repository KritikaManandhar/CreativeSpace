"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  Users,
  MessageSquare,
  LogOut,
  Calendar,
  Sparkles,
  ShieldAlert,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Clock,
  Briefcase,
} from "lucide-react";

interface CollaboratorTeammate {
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
}

interface JoinedIdeaDetail {
  id: string;
  title: string;
  description: string;
  category: string;
  coverImage?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string | Date;
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  };
  myParticipation?: {
    roleId: string;
    roleTitle: string;
    responsibilities?: string | null;
    compensationType?: string;
    compensationAmount?: number | null;
    compensationCurrency?: string;
    joinedAt: string | Date;
  };
  participants: CollaboratorTeammate[];
  roles: Array<{
    id: string;
    title: string;
    quantityNeeded: number;
    acceptedCount: number;
    description?: string | null;
    compensationType: string;
  }>;
}

interface JoinedIdeaCollaboratorModalProps {
  idea: JoinedIdeaDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onLeaveSuccess: (ideaId: string) => void;
  onOpenChat?: (ideaId: string) => void;
}

export function JoinedIdeaCollaboratorModal({
  idea,
  isOpen,
  onClose,
  onLeaveSuccess,
  onOpenChat,
}: JoinedIdeaCollaboratorModalProps) {
  const [mounted, setMounted] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setConfirmLeaveOpen(false);
      setLeaveReason("");
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen || !mounted || !idea) return null;

  const handleConfirmLeave = async () => {
    setSubmittingLeave(true);
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${idea.id}/leave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: leaveReason.trim() }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Failed to leave collaboration");
      }

      onLeaveSuccess(idea.id);
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred while leaving collaboration");
      setSubmittingLeave(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="collaborator-modal-title"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto"
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl border border-[#203B35]/20 bg-[#FAF8F3] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35]/08 text-[#203B35]">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2 py-0.5 rounded-full">
                  Collaborator View
                </span>
                <span className="font-mono text-[10px] text-[#5D635F]">
                  {idea.status}
                </span>
              </div>
              <h2
                id="collaborator-modal-title"
                className="font-serif text-lg font-medium text-[#203B35] truncate max-w-md mt-0.5"
              >
                {idea.title}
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

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Top Banner & Idea Details */}
          <div className="rounded-2xl border border-[#203B35]/12 bg-white overflow-hidden shadow-sm">
            {idea.coverImage && (
              <div className="h-36 w-full overflow-hidden bg-[#EFECE2]">
                <img
                  src={idea.coverImage}
                  alt={idea.title}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#203B35] bg-[#EFECE2] px-2.5 py-0.5 rounded-full">
                    {idea.category}
                  </span>
                  <Link
                    href={`/creators/${idea.owner.username}`}
                    className="inline-flex items-center gap-1.5 text-xs text-[#5D635F] hover:text-[#203B35] transition-colors"
                  >
                    <span>Led by</span>
                    <span className="font-semibold text-[#203B35]">
                      @{idea.owner.username}
                    </span>
                  </Link>
                </div>

                <Link
                  href={`/ideas/${idea.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs text-[#203B35] font-medium hover:underline"
                >
                  <span>View Public Idea</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div>
                <h3 className="font-serif text-lg font-medium text-[#203B35]">
                  {idea.title}
                </h3>
                <p className="mt-1 text-xs text-[#282B2A]/85 whitespace-pre-wrap leading-relaxed">
                  {idea.description}
                </p>
              </div>
            </div>
          </div>

          {/* Section: Your Participation */}
          <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-4.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[#203B35]" />
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                  Your Participation
                </h4>
              </div>
              {idea.myParticipation?.joinedAt && (
                <span className="font-mono text-[10.5px] text-[#5D635F] flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span>
                    Joined {new Date(idea.myParticipation.joinedAt).toLocaleDateString()}
                  </span>
                </span>
              )}
            </div>

            <div className="rounded-xl bg-white p-3.5 border border-[#203B35]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-[#203B35]">
                  {idea.myParticipation?.roleTitle || "Accepted Collaborator"}
                </span>
                {idea.myParticipation?.responsibilities && (
                  <p className="mt-0.5 text-[11px] text-[#5D635F]">
                    {idea.myParticipation.responsibilities}
                  </p>
                )}
              </div>

              {idea.myParticipation?.compensationType && (
                <div className="shrink-0">
                  <span className="font-mono text-[11px] font-semibold text-[#203B35] bg-[#EFECE2] px-2.5 py-1 rounded-full">
                    {idea.myParticipation.compensationType === "Fixed" &&
                    idea.myParticipation.compensationAmount
                      ? `${idea.myParticipation.compensationCurrency || "NPR"} ${Number(
                          idea.myParticipation.compensationAmount
                        ).toLocaleString()}`
                      : idea.myParticipation.compensationType === "Unpaid"
                      ? "Unpaid"
                      : "Negotiable"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section: Collaboration Team */}
          <div className="rounded-2xl border border-[#203B35]/15 bg-white p-4.5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#203B35] flex items-center gap-2">
                <Users className="h-3.5 w-3.5" />
                <span>Creative Team ({idea.participants.length + 1})</span>
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Owner */}
              <div className="flex items-center gap-2.5 rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-2.5">
                {idea.owner.avatarUrl ? (
                  <img
                    src={idea.owner.avatarUrl}
                    alt={idea.owner.displayName}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35] text-[11px] font-bold text-[#FAF8F3]">
                    {idea.owner.displayName?.[0] || idea.owner.username?.[0] || "O"}
                  </div>
                )}
                <div className="truncate">
                  <p className="text-xs font-semibold text-[#203B35] truncate">
                    {idea.owner.displayName || idea.owner.username}
                  </p>
                  <p className="text-[10px] text-[#5D635F] font-mono">
                    Owner · @{idea.owner.username}
                  </p>
                </div>
              </div>

              {/* Teammates */}
              {idea.participants.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2.5 rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-2.5"
                >
                  {p.user.avatarUrl ? (
                    <img
                      src={p.user.avatarUrl}
                      alt={p.user.displayName}
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E5A93C] text-[11px] font-bold text-[#203B35]">
                      {p.user.displayName?.[0] || p.user.username?.[0] || "C"}
                    </div>
                  )}
                  <div className="truncate">
                    <p className="text-xs font-semibold text-[#203B35] truncate">
                      {p.user.displayName || p.user.username}
                    </p>
                    <p className="text-[10px] text-[#5D635F] font-mono truncate">
                      {p.roleTitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Other Roles (Read-Only) */}
          {idea.roles && idea.roles.length > 0 && (
            <div className="rounded-2xl border border-[#203B35]/15 bg-white p-4.5 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
                Roles in This Idea (Read-Only)
              </h4>
              <div className="space-y-2">
                {idea.roles.map((r) => {
                  const isFilled = r.acceptedCount >= r.quantityNeeded;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl bg-[#FAF8F3] px-3.5 py-2.5 text-xs border border-[#203B35]/08"
                    >
                      <div>
                        <span className="font-semibold text-[#203B35]">
                          {r.title}
                        </span>
                        <span className="ml-2 font-mono text-[10px] text-[#5D635F]">
                          ({r.acceptedCount}/{r.quantityNeeded} filled)
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                          isFilled
                            ? "bg-[#203B35]/10 text-[#203B35]"
                            : "bg-[#4E9F76]/20 text-[#203B35]"
                        }`}
                      >
                        {isFilled ? "Role Filled" : "Role Open"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Leave Confirmation Card */}
          {confirmLeaveOpen && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50/70 p-4.5 space-y-3 animate-in fade-in duration-150">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-rose-900">
                    Confirm Leaving Collaboration
                  </h4>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Leaving will forfeit your role assignment and remove you from the team and private conversation. The owner will be notified.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-rose-900 mb-1">
                  Optional note to owner:
                </label>
                <textarea
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="e.g. Schedule conflicts, shifted availability..."
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-[#203B35] focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmLeaveOpen(false)}
                  disabled={submittingLeave}
                  className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5D635F] hover:text-[#203B35]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLeave}
                  disabled={submittingLeave}
                  className="rounded-full bg-rose-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 transition-colors disabled:opacity-50"
                >
                  {submittingLeave ? "Leaving..." : "Yes, Leave Collaboration"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-[#203B35]/10 px-6 py-4 bg-[#FAF8F3] shrink-0">
          <div>
            {!confirmLeaveOpen && (
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Collaboration</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {onOpenChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChat(idea.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                <span>Group Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#203B35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
