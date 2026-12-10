"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export type PromotableTargetType = "Project" | "Idea" | "Service";
export type PromotionPlacementChoice = "Home" | "Explore" | "HomeAndExplore";

export interface PublicPromotionPackage {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  priceNpr: number;
  currency: string;
  durationDays: number;
  priorityWeight: number;
  defaultPlacement: PromotionPlacementChoice;
  supportedContentTypes: PromotableTargetType[];
  badgeLabel: string;
  features: string[];
}

export interface CreatorPromotionStatusItem {
  id: string;
  status: string;
  targetType?: PromotableTargetType | null;
  targetId?: string | null;
  startsAt: string;
  endsAt?: string | null;
  package?: { name: string; badgeLabel: string } | null;
}

interface PromoteContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: PromotableTargetType;
  targetId: string;
  targetTitle: string;
  isEligible?: boolean;
  eligibilityWarning?: string;
}

function formatPlacement(scope: PromotionPlacementChoice): string {
  if (scope === "Home") return "Home Page Only";
  if (scope === "Explore") return "Explore Page Only";
  return "Home Page & Explore Page";
}

export function PromoteContentModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetTitle,
  isEligible = true,
  eligibilityWarning,
}: PromoteContentModalProps) {
  const [packages, setPackages] = useState<PublicPromotionPackage[]>([]);
  const [existingPromo, setExistingPromo] = useState<CreatorPromotionStatusItem | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<string>("");
  const placementScope: PromotionPlacementChoice = "HomeAndExplore";
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetch("/api/promotions?includeContent=false", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const pkgs: PublicPromotionPackage[] = Array.isArray(json?.data?.packages)
          ? json.data.packages.filter(
              (p: PublicPromotionPackage) =>
                !p.supportedContentTypes?.length ||
                p.supportedContentTypes.includes(targetType)
            )
          : [];
        setPackages(pkgs);

        if (pkgs.length > 0) {
          const defaultPkg = pkgs[1] || pkgs[0];
          setSelectedPkgId(defaultPkg.id);
        }

        const myPromos: CreatorPromotionStatusItem[] = Array.isArray(json?.data?.myPromotions)
          ? json.data.myPromotions
          : [];
        const match = myPromos.find(
          (p) =>
            p.targetType === targetType &&
            p.targetId === targetId &&
            (p.status === "Active" || p.status === "Pending")
        );
        setExistingPromo(match || null);
      })
      .catch(() => {
        if (active) setError("Could not load promotion packages.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, targetType, targetId]);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === selectedPkgId) || null,
    [packages, selectedPkgId]
  );

  const handleSelectPackage = (pkg: PublicPromotionPackage) => {
    setSelectedPkgId(pkg.id);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage || !isEligible) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/promotions/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: selectedPackage.id,
          targetType,
          targetId,
          placementScope,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to initiate Khalti checkout.");
      }

      const paymentUrl = json?.data?.paymentUrl;
      if (typeof paymentUrl !== "string" || !paymentUrl) {
        throw new Error("Khalti did not return a valid payment URL.");
      }

      window.location.href = paymentUrl;
    } catch (err: any) {
      setError(err?.message || "Checkout failed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Promote ${targetType}`}>
      <form onSubmit={handleCheckout} className="space-y-4">
        {/* Content preview & optional promotion note */}
        <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
            Selected {targetType}
          </p>
          <p className="mt-1 font-serif text-xl text-[#203B35] line-clamp-1">{targetTitle}</p>
        </div>

        {!isEligible && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-[12.5px] text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Not eligible for promotion yet</p>
              <p className="mt-0.5">
                {eligibilityWarning ||
                  `Publish this ${targetType.toLowerCase()} publicly first so audiences on Home & Explore can view it.`}
              </p>
            </div>
          </div>
        )}

        {existingPromo && (
          <div className="rounded-2xl border border-[#9DB5A5] bg-[#9DB5A5]/20 p-3.5 flex items-start gap-2.5 text-[12.5px] text-[#203B35]">
            <CheckCircle2 className="h-4 w-4 text-[#416E5D] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Current promotion is {existingPromo.status}
              </p>
              <p className="mt-0.5 text-[#5D635F]">
                {existingPromo.package?.name || "Boost"} ·{" "}
                {existingPromo.endsAt
                  ? `Expires ${new Date(existingPromo.endsAt).toLocaleDateString()}`
                  : existingPromo.status === "Pending"
                  ? "Pending payment verification"
                  : "Active"}
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-[12.5px] text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-8 text-center text-[13px] text-[#5D635F] inline-flex items-center justify-center gap-2 w-full">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading promotion packages...</span>
          </div>
        ) : (
          <>
            {/* 3 Package Cards */}
            <div className="space-y-2.5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
                Choose a Promotion Package
              </p>
              <div className="space-y-2.5">
                {packages.map((pkg) => {
                  const selected = pkg.id === selectedPkgId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => handleSelectPackage(pkg)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all ${
                        selected
                          ? "border-[#203B35] bg-[#FAF8F3] ring-1 ring-[#203B35]"
                          : "border-[#203B35]/15 bg-[#F6F3EB]/70 hover:border-[#203B35]/35"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-serif text-lg text-[#203B35]">{pkg.name}</span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2 py-0.5 font-mono text-[9.5px] text-[#F6F3EB]">
                              <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
                              {pkg.badgeLabel}
                            </span>
                          </div>
                          {pkg.tagline && (
                            <p className="mt-0.5 text-[12px] text-[#5D635F]">{pkg.tagline}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-serif text-xl text-[#203B35]">
                            NPR {pkg.priceNpr.toLocaleString()}
                          </p>
                          <p className="font-mono text-[10.5px] text-[#5D635F]">
                            {pkg.durationDays} days · Priority +{pkg.priorityWeight}
                          </p>
                        </div>
                      </div>

                      {pkg.features?.length > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-[#203B35]/10 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#282B2A]/85">
                          {pkg.features.slice(0, 3).map((feat, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3 text-[#416E5D]" />
                              {feat}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration & Expiry */}
            <div className="rounded-xl border border-[#203B35]/12 bg-[#F6F3EB] px-3 py-2 flex flex-col justify-center">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                Duration &amp; Expiry
              </p>
              <p className="mt-0.5 text-[12.5px] font-medium text-[#203B35] inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#9DB5A5]" />
                <span>
                  {selectedPackage
                    ? `${selectedPackage.durationDays} days active immediately after payment`
                    : "Select a package"}
                </span>
              </p>
            </div>

            <div>
              <label className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F] mb-1">
                Campaign Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note for your promotion campaign..."
                className="w-full rounded-xl border border-[#203B35]/15 bg-[#F6F3EB] px-3 py-2 text-[13px] text-[#203B35]"
              />
            </div>

            {selectedPackage && (
              <div className="rounded-2xl bg-[#203B35] text-[#F6F3EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[12.5px]">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9DB5A5]">
                    Khalti Secure Checkout
                  </p>
                  <p className="mt-0.5 font-medium">
                    {selectedPackage.name} · {formatPlacement(placementScope)}
                  </p>
                </div>
                <p className="font-serif text-2xl">
                  NPR {selectedPackage.priceNpr.toLocaleString()}
                </p>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] text-[#203B35]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              loading || submitting || !selectedPackage || !isEligible || Boolean(existingPromo)
            }
            className="inline-flex items-center gap-2 rounded-full bg-[#5C2D91] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#4B2378] disabled:opacity-45 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Connecting Khalti...</span>
              </>
            ) : (
              <>
                <CreditCard className="h-3.5 w-3.5" />
                <span>Pay with Khalti</span>
                <ExternalLink className="h-3 w-3 opacity-80" />
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
