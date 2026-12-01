"use client";

import React, { useState, useEffect } from "react";
import { X, Search, UserPlus, Check, AlertCircle, Users } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

interface RoleOption {
  id: string;
  title: string;
  compensationType: string;
}

interface CreatorResult {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  disciplines?: any;
}

interface InviteCreatorModalProps {
  ideaId: string;
  roles: RoleOption[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function InviteCreatorModal({
  ideaId,
  roles,
  isOpen,
  onClose,
  onSuccess,
}: InviteCreatorModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [creators, setCreators] = useState<CreatorResult[]>([]);
  const [selectedCreator, setSelectedCreator] = useState<CreatorResult | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || "");
  const [message, setMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const fetchCreators = async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/ideas/creators?q=${encodeURIComponent(searchQuery)}`);
        const data = await res.json();
        if (res.ok && data.data) {
          setCreators(data.data);
        }
      } catch (err) {
        console.error("Failed to search creators:", err);
      } finally {
        setSearching(false);
      }
    };

    const timer = setTimeout(fetchCreators, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCreator) {
      setError("Please select a creator to invite");
      return;
    }
    if (!selectedRoleId) {
      setError("Please select a role for the invitation");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/ideas/${ideaId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleId: selectedRoleId,
          inviteeId: selectedCreator.id,
          message: message.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send invitation");
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#203B35]/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-2xl sm:rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] shadow-2xl p-6 sm:p-7 overflow-hidden max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-[#203B35]/10">
          <div>
            <div className="inline-flex items-center gap-2 mb-1">
              <CelestialSpark className="h-3 w-3 text-[#9DB5A5]" />
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#203B35]/75">
                Owner Direct Invitation
              </span>
            </div>
            <h3 className="font-serif text-xl font-normal text-[#203B35]">
              Invite Creator to Collaborate
            </h3>
            <p className="text-xs text-[#5D635F] mt-0.5">
              Send an invitation for a specific open role on this concept.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Search creator */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#203B35]">
              Search Creators by Name or Handle
            </label>
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#5D635F]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search creative community..."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] pl-9 pr-3 py-2 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
              />
            </div>
          </div>

          {/* Creator results */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#5D635F]">
              Select a Creator ({creators.length} found)
            </span>
            <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-2">
              {searching ? (
                <div className="py-4 text-center text-xs text-[#5D635F]">
                  Searching creators...
                </div>
              ) : creators.length === 0 ? (
                <div className="py-4 text-center text-xs text-[#5D635F]">
                  No creators found. Try another query.
                </div>
              ) : (
                creators.map((c) => {
                  const isSelected = selectedCreator?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCreator(c)}
                      className={`flex items-center justify-between p-2 rounded-xl cursor-pointer transition-all ${
                        isSelected
                          ? "bg-[#203B35] text-[#F6F3EB]"
                          : "hover:bg-[#EFECE2] text-[#282B2A]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        {c.avatarUrl ? (
                          <img
                            src={c.avatarUrl}
                            alt={c.displayName}
                            className="h-7 w-7 rounded-full object-cover border border-[#203B35]/15"
                          />
                        ) : (
                          <div className="h-7 w-7 rounded-full bg-[#EFECE2] flex items-center justify-center text-xs font-semibold text-[#203B35]">
                            {c.displayName.charAt(0)}
                          </div>
                        )}
                        <div className="truncate">
                          <p className="text-xs font-medium truncate">
                            {c.displayName}
                          </p>
                          <p
                            className={`text-[10px] truncate ${
                              isSelected ? "text-[#9DB5A5]" : "text-[#5D635F]"
                            }`}
                          >
                            @{c.username}
                          </p>
                        </div>
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-[#9DB5A5] shrink-0" />}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Target Role selection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#203B35]">
              Assign to Role <span className="text-rose-600">*</span>
            </label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs text-[#282B2A] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.compensationType})
                </option>
              ))}
            </select>
          </div>

          {/* Invitation Personal Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#203B35]">
              Personal Invitation Note (Optional)
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Why you'd love them on this project, timeline highlights, or specific synergy..."
              className="w-full rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3 text-xs text-[#282B2A] placeholder:text-[#92958F] transition-all focus:outline-none focus:border-[#203B35] focus:ring-2 focus:ring-[#203B35]/15"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#203B35]/10">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-5 py-2 text-xs font-medium text-[#282B2A]/80 hover:text-[#203B35] hover:bg-[#203B35]/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedCreator}
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-6 py-2 text-xs font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-all shadow-sm disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span>{submitting ? "Sending..." : "Send Invitation"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
