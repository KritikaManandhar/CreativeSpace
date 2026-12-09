"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone, PauseCircle, PlayCircle, Plus, Trash2 } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { Modal } from "@/components/ui/Modal";
import {
  createAdminPromotion,
  deleteAdminPromotion,
  fetchAdminPromotions,
  updateAdminPromotion,
  type AdminPromotionRecord,
  type PromotionStatusValue,
  type PromotionTypeValue,
} from "@/lib/features/admin";

export function AdminPromotionsClient() {
  const [promotions, setPromotions] = useState<AdminPromotionRecord[]>([]);
  const [summary, setSummary] = useState({
    totalPromotions: 0,
    activePromotions: 0,
    totalImpressions: 0,
    totalClicks: 0,
    totalRedemptions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState<PromotionTypeValue>("PlatformBanner");
  const [status, setStatus] = useState<PromotionStatusValue>("Active");
  const [targetScope, setTargetScope] = useState("All Creators");
  const [placement, setPlacement] = useState("Explore & Feed");
  const [discountPct, setDiscountPct] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminPromotions();
      setSummary(res.summary);
      setPromotions(res.promotions);
    } catch (err: any) {
      setError(err?.message || "Failed to load promotions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await createAdminPromotion({
        title: title.trim(),
        description: description.trim() || undefined,
        code: code.trim() || null,
        type,
        status,
        targetScope: targetScope.trim(),
        placement: placement.trim(),
        discountPct: discountPct ? Number(discountPct) : null,
      });
      setModalOpen(false);
      setTitle("");
      setDescription("");
      setCode("");
      setDiscountPct("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to create promotion");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (promo: AdminPromotionRecord) => {
    setBusyId(promo.id);
    try {
      await updateAdminPromotion(promo.id, {
        status: promo.status === "Active" ? "Paused" : "Active",
      });
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update promotion");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (promoId: string) => {
    setBusyId(promoId);
    try {
      await deleteAdminPromotion(promoId);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to delete promotion");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
                Growth &amp; Campaigns
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
              Platform <span className="italic">Promotions</span>
            </h1>
            <p className="mt-2 text-[14px] text-[#5D635F]">
              Launch spotlights, creator boosts, and booking campaigns across CreativeSpace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
          >
            <Plus className="h-4 w-4 text-[#9DB5A5]" />
            New Promotion
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#9DB5A5]/22 p-4">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
              Active Promotions
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.activePromotions}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
              Impressions
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.totalImpressions.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#EFECE2] p-4">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
              Clicks
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">
              {summary.totalClicks.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#C8BDE0]/28 p-4">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
              Redemptions
            </p>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.totalRedemptions}</p>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-full py-10 text-center text-[13px] text-[#5D635F]">
            Loading promotions...
          </div>
        ) : promotions.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-10 text-center text-[#5D635F]">
            No promotions configured yet. Click &ldquo;New Promotion&rdquo; to launch one.
          </div>
        ) : (
          promotions.map((promo) => {
            const isBusy = busyId === promo.id;
            return (
              <div
                key={promo.id}
                className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 shadow-[0_2px_8px_rgba(32,59,53,0.04)] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#9DB5A5]/25 text-[#203B35]">
                        <Megaphone className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="font-serif text-xl text-[#203B35]">{promo.title}</h3>
                        <p className="font-mono text-[10.5px] text-[#5D635F]">
                          {promo.type} · {promo.placement}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        promo.status === "Active"
                          ? "bg-[#9DB5A5]/30 text-[#203B35]"
                          : promo.status === "Paused"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-[#EFECE2] text-[#5D635F]"
                      }`}
                    >
                      {promo.status}
                    </span>
                  </div>

                  {promo.description && (
                    <p className="mt-3 text-[13px] leading-relaxed text-[#282B2A]/80">
                      {promo.description}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px] text-[#5D635F]">
                    <span className="rounded-full bg-[#EFECE2] px-2.5 py-0.5 text-[#203B35]">
                      Target: {promo.targetScope}
                    </span>
                    {promo.code && (
                      <span className="rounded-full bg-[#203B35] px-2.5 py-0.5 font-mono text-[#F6F3EB]">
                        Code: {promo.code}
                      </span>
                    )}
                    {promo.discountPct !== null && promo.discountPct !== undefined && (
                      <span className="rounded-full bg-[#C8BDE0]/35 px-2.5 py-0.5 text-[#203B35]">
                        {promo.discountPct}% benefit
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#203B35]/08 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#5D635F]">
                    {promo.impressions.toLocaleString()} views · {promo.clicks} clicks ·{" "}
                    {promo.redemptions} uses
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleStatus(promo)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 px-3 py-1 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
                    >
                      {promo.status === "Active" ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" />
                          Activate
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(promo.id)}
                      aria-label={`Delete ${promo.title}`}
                      className="rounded-full border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="Campaign Studio"
        title="Create Platform Promotion"
        subtitle="Configure visibility, audience scope, and campaign metadata."
        maxWidth="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">Title</label>
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Spring Illustration Spotlight"
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none focus:border-[#203B35]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PromotionTypeValue)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              >
                <option value="PlatformBanner">Platform Banner</option>
                <option value="FeaturedCreator">Featured Creator</option>
                <option value="CampaignBoost">Campaign Boost</option>
                <option value="BookingDiscount">Booking Discount</option>
                <option value="SpotlightChallenge">Spotlight Challenge</option>
              </select>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PromotionStatusValue)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Draft">Draft</option>
                <option value="Paused">Paused</option>
              </select>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">
                Promo Code (optional)
              </label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SPRING25"
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] uppercase focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">
                Discount % (optional)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={discountPct}
                onChange={(e) => setDiscountPct(e.target.value)}
                placeholder="15"
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">
                Placement
              </label>
              <input
                value={placement}
                onChange={(e) => setPlacement(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">
                Target Scope
              </label>
              <input
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#203B35] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe campaign goals and display copy..."
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-2 text-[13.5px] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-[#203B35]/20 px-4 py-2 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Promotion"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
