"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Sparkles,
  AlertCircle,
  Send,
  Check,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";

export interface RoleDetails {
  id: string;
  title: string;
  description?: string | null;
  responsibilities?: string | null;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | null;
  compensationCurrency: string;
  compensationRateType: "PerPerson" | "Total";
}

export interface ApplyIdeaModalProps {
  ideaId: string;
  ideaTitle: string;
  role?: RoleDetails | null;
  roles?: RoleDetails[];
  initialRoleId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

function getCompensationConfig(role?: RoleDetails | null) {
  if (!role) {
    return {
      agreeLabel: "I agree to proceed under open negotiation terms",
      altLabel: "I would like to propose a specific compensation amount",
      termsSummary: "Open to negotiation",
    };
  }

  if (role.compensationType === "Fixed" && role.compensationAmount != null) {
    const currency = role.compensationCurrency || "NPR";
    const amountStr = `${currency} ${role.compensationAmount.toLocaleString()}`;
    return {
      agreeLabel: `I agree with the proposed terms (${amountStr})`,
      altLabel: "I would like to propose different compensation",
      termsSummary: amountStr,
    };
  }

  if (role.compensationType === "Unpaid") {
    return {
      agreeLabel: "I agree to unpaid collaboration",
      altLabel: "I would like to propose paid compensation",
      termsSummary: "Unpaid collaboration",
    };
  }

  return {
    agreeLabel: "I agree to proceed under open negotiation terms",
    altLabel: "I would like to propose a specific compensation amount",
    termsSummary: "Open to negotiation",
  };
}

export function ApplyIdeaModal({
  ideaId,
  ideaTitle,
  role,
  roles = [],
  initialRoleId,
  isOpen,
  onClose,
  onSuccess,
}: ApplyIdeaModalProps) {
  const availableRoles = roles.length > 0 ? roles : role ? [role] : [];
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    initialRoleId || (role?.id ? role.id : availableRoles[0]?.id || "")
  );
  const [message, setMessage] = useState("");
  const [skillsAndExperience, setSkillsAndExperience] = useState("");
  const [contribution, setContribution] = useState("");
  const [compensationChoice, setCompensationChoice] = useState<"agree" | "alternative">("agree");
  const [proposedAmount, setProposedAmount] = useState<string>("");
  const [proposedExplanation, setProposedExplanation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initialRoleId) {
      setSelectedRoleId(initialRoleId);
    } else if (role?.id) {
      setSelectedRoleId(role.id);
    } else if (availableRoles.length > 0 && !selectedRoleId) {
      setSelectedRoleId(availableRoles[0].id);
    }
  }, [initialRoleId, role, availableRoles, selectedRoleId]);

  if (!isOpen || !mounted) return null;

  const currentRole =
    availableRoles.find((r) => r.id === selectedRoleId) || availableRoles[0] || role;

  const compConfig = getCompensationConfig(currentRole);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRole) {
      setError("Please select a role to apply for.");
      return;
    }
    if (!message.trim() || message.trim().length < 10) {
      setError("Please introduce yourself with a pitch of at least 10 characters.");
      return;
    }
    if (compensationChoice === "alternative" && (!proposedAmount || Number(proposedAmount) <= 0)) {
      setError("Please enter a valid proposed compensation amount.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: any = {
        roleId: currentRole.id,
        message: message.trim(),
        skillsAndExperience: skillsAndExperience.trim() || null,
        contribution: contribution.trim() || null,
        agreedToRoleTerms: compensationChoice === "agree",
      };

      if (compensationChoice === "alternative" && proposedAmount) {
        payload.proposedAmount = parseFloat(proposedAmount);
        payload.proposedExplanation = proposedExplanation.trim() || null;
      }

      const res = await fetch(`/api/ideas/${ideaId}/applications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to submit application");
      }

      setIsSubmitted(true);
      await onSuccess();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-[22px] border border-[#203B35]/20 bg-[#FAF8F3] shadow-2xl p-6 sm:p-7 overflow-hidden max-h-[92vh] overflow-y-auto text-[#282B2A]">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-[#203B35]/12">
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2 py-0.5 text-[10px] font-medium text-[#F6F3EB]">
                <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
                <span>Idea Collaboration</span>
              </span>
            </div>
            <h3
              id="apply-modal-title"
              className="font-serif text-[1.4rem] font-semibold text-[#203B35] leading-snug"
            >
              Apply to Collaborate
            </h3>
            <p className="text-xs text-[#5D635F] line-clamp-1 mt-0.5">
              Concept: <span className="font-medium text-[#203B35]">{ideaTitle}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#203B35]/10 hover:text-[#203B35] transition-colors focus:outline-none"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Confirmation Screen */}
        {isSubmitted ? (
          <div className="text-center py-8 px-2 space-y-4 animate-in fade-in">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#203B35]/10 text-[#203B35]">
              <CheckCircle2 className="h-8 w-8 text-[#203B35]" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-serif text-xl font-semibold text-[#203B35]">
                Application Submitted
              </h4>
              <p className="text-xs text-[#282B2A]/85 max-w-sm mx-auto leading-relaxed">
                Your application for the role of <strong>{currentRole?.title}</strong> on{" "}
                <em>{ideaTitle}</em> has been sent to the owner.
              </p>
              <p className="text-[11.5px] text-[#5D635F] max-w-sm mx-auto pt-1 leading-relaxed">
                A private 1-on-1 conversation has been initiated with the Idea owner to discuss
                details and coordinate collaboration.
              </p>
            </div>
            <div className="pt-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl bg-[#203B35] px-6 py-2.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Application Form */
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs text-red-700 border border-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Application Intro: Selected Role & Proposed Compensation */}
            <div className="rounded-xl border border-[#203B35]/12 bg-[#F6F3EB] p-3.5 space-y-2.5 text-xs">
              {availableRoles.length > 1 ? (
                <div className="space-y-1.5">
                  <label className="block text-[11.5px] font-medium text-[#203B35]">
                    Select Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    className="w-full rounded-lg border border-[#203B35]/15 bg-[#FAF8F3] p-2 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                  >
                    {availableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({getCompensationConfig(r).termsSummary})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center justify-between font-medium text-[#203B35]">
                  <span>
                    Role: <strong>{currentRole?.title}</strong>
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-[#203B35]/10 text-[11.5px]">
                <span className="text-[#5D635F]">Owner&apos;s proposed compensation:</span>
                <span className="font-mono font-medium text-[#203B35]">
                  {compConfig.termsSummary}
                </span>
              </div>

              {currentRole?.responsibilities && (
                <p className="text-[11.5px] text-[#282B2A]/80 pt-0.5 line-clamp-2">
                  <span className="font-medium text-[#203B35]">Responsibilities: </span>
                  {currentRole.responsibilities}
                </p>
              )}
            </div>

            {/* Pitch & Introduction (Required) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#203B35]">
                Your Pitch & Introduction <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Introduce yourself and explain why this Idea interests you."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3 text-xs text-[#282B2A] placeholder:text-[#5D635F]/60 focus:outline-none focus:border-[#203B35]"
                required
              />
            </div>

            {/* Relevant Skills & Experience (Optional) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#203B35]">
                Relevant Skills & Experience <span className="text-[#5D635F] text-[11px] font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={skillsAndExperience}
                onChange={(e) => setSkillsAndExperience(e.target.value)}
                placeholder="Mention relevant skills, tools, or previous experience."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-2.5 text-xs text-[#282B2A] placeholder:text-[#5D635F]/60 focus:outline-none focus:border-[#203B35]"
              />
            </div>

            {/* Intended Creative Contribution (Optional) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#203B35]">
                Your Intended Creative Contribution <span className="text-[#5D635F] text-[11px] font-normal">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={contribution}
                onChange={(e) => setContribution(e.target.value)}
                placeholder="Describe how you would contribute to the selected role."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-2.5 text-xs text-[#282B2A] placeholder:text-[#5D635F]/60 focus:outline-none focus:border-[#203B35]"
              />
            </div>

            {/* Dynamic Compensation Response */}
            <div className="rounded-xl border border-[#203B35]/12 bg-[#F6F3EB] p-3.5 space-y-3">
              <span className="block font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                Compensation Response
              </span>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#203B35]">
                  <input
                    type="radio"
                    name="compensationChoice"
                    value="agree"
                    checked={compensationChoice === "agree"}
                    onChange={() => setCompensationChoice("agree")}
                    className="mt-0.5 text-[#203B35] focus:ring-0"
                  />
                  <span className="leading-snug">{compConfig.agreeLabel}</span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#203B35]">
                  <input
                    type="radio"
                    name="compensationChoice"
                    value="alternative"
                    checked={compensationChoice === "alternative"}
                    onChange={() => setCompensationChoice("alternative")}
                    className="mt-0.5 text-[#203B35] focus:ring-0"
                  />
                  <span className="leading-snug">{compConfig.altLabel}</span>
                </label>
              </div>

              {compensationChoice === "alternative" && (
                <div className="space-y-2.5 pt-2.5 border-t border-[#203B35]/10 animate-in fade-in">
                  <div>
                    <label className="block text-[11px] font-medium text-[#5D635F] mb-1">
                      Proposed Amount ({currentRole?.compensationCurrency || "NPR"}) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={proposedAmount}
                      onChange={(e) => setProposedAmount(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full rounded-lg border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                      required={compensationChoice === "alternative"}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#5D635F] mb-1">
                      Reason / Scope Justification
                    </label>
                    <input
                      type="text"
                      value={proposedExplanation}
                      onChange={(e) => setProposedExplanation(e.target.value)}
                      placeholder="Briefly explain the scope or deliverables for this proposal..."
                      className="w-full rounded-lg border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#203B35] focus:outline-none focus:border-[#203B35]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Concise Disclaimer Notice (FIN-004 + Messaging) */}
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-[11px] text-amber-900 leading-relaxed space-y-1">
              <div className="flex items-center gap-1 font-semibold text-amber-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Arrangement Disclaimer</span>
              </div>
              <p>
                All compensation is agreed upon and settled directly between collaborators
                externally. CreativeSpace does not process payments or escrow funds. Submitting an
                application opens a private 1-on-1 discussion with the Idea owner to coordinate details.
              </p>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="rounded-xl px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#203B35]/10 hover:text-[#203B35] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] shadow-sm hover:bg-[#162A26] disabled:opacity-50 transition-colors"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{loading ? "Submitting..." : "Submit Application"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
