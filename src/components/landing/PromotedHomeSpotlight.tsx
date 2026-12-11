"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Briefcase, Layers, Lightbulb, Sparkles } from "lucide-react";
import { CelestialSpark } from "./CreativeSpaceBrand";
import { FeedAvatar } from "@/components/ui/FeedAvatar";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";
import { deriveInitials } from "@/data/mockProfiles";

interface SpotlightItem {
  promotionId: string;
  targetType: "Project" | "Idea" | "Service";
  targetId: string;
  title: string;
  subtitle: string;
  category: string;
  coverUrl: string | null;
  href: string;
  badgeLabel: string;
  packageName: string;
  priorityScore: number;
  endsAt: string | null;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  priceLabel?: string;
  statusLabel?: string;
}

const TARGET_LABEL: Record<SpotlightItem["targetType"], string> = {
  Project: "Project",
  Idea: "Idea",
  Service: "Service",
};

function TargetIcon({ type }: { type: SpotlightItem["targetType"] }) {
  if (type === "Idea") return <Lightbulb className="h-4 w-4 text-[#9DB5A5]" />;
  if (type === "Service") return <Briefcase className="h-4 w-4 text-[#9DB5A5]" />;
  return <Layers className="h-4 w-4 text-[#9DB5A5]" />;
}

export function PromotedHomeSpotlight() {
  const [items, setItems] = useState<SpotlightItem[]>([]);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetch("/api/promotions/spotlight?limit=6", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const list = Array.isArray(json?.data?.items) ? (json.data.items as SpotlightItem[]) : [];
        setItems(list);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    for (const item of items) {
      if (trackedImpressionsRef.current.has(item.promotionId)) continue;
      trackedImpressionsRef.current.add(item.promotionId);
      fetch(`/api/promotions/${encodeURIComponent(item.promotionId)}/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metric: "impression" }),
      }).catch(() => {});
    }
  }, [items]);

  if (items.length === 0) return null;

  const trackClick = (promotionId: string) => {
    fetch(`/api/promotions/${encodeURIComponent(promotionId)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metric: "click" }),
    }).catch(() => {});
  };

  return (
    <section
      aria-labelledby="promoted-spotlight-heading"
      className="relative w-full bg-[#F6F3EB] border-t border-[#203B35]/10 py-14 sm:py-16"
    >
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 mb-2.5">
              <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#203B35]/80">
                Promoted Creator Spotlight
              </span>
            </div>
            <h2
              id="promoted-spotlight-heading"
              className="font-serif text-[2rem] sm:text-[2.6rem] font-normal leading-[1.08] tracking-[-0.02em] text-[#203B35]"
            >
              Featured <span className="italic">Projects, Ideas &amp; Services</span>
            </h2>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#203B35] border-b border-[#203B35]/30 pb-1 hover:border-[#203B35] transition-colors self-start sm:self-auto"
          >
            <span>Explore Full Directory</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => {
            const initials = deriveInitials(item.creator.displayName || item.creator.username);
            return (
              <article
                key={item.promotionId}
                className="group flex flex-col justify-between rounded-2xl border border-[#9DB5A5]/70 bg-[#FAF8F3] p-4 shadow-[0_8px_24px_-16px_rgba(32,59,53,0.22)] transition-all hover:border-[#203B35]/35"
              >
                <div>
                  <Link
                    href={item.href}
                    onClick={() => trackClick(item.promotionId)}
                    className="relative block aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#EFECE2] border border-[#203B35]/10"
                  >
                    {item.coverUrl ? (
                      <Image
                        src={item.coverUrl}
                        unoptimized={item.coverUrl.startsWith("data:") || item.coverUrl.startsWith("/api/")}
                        alt={item.title}
                        fill
                        sizes="(max-width: 768px) 94vw, 32vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FAF8F3] via-[#EFECE2] to-[#FAF8F3]">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#203B35]/15 bg-[#F6F3EB]">
                          <TargetIcon type={item.targetType} />
                        </div>
                        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#5D635F]">
                          {TARGET_LABEL[item.targetType]}
                        </p>
                      </div>
                    )}

                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#203B35] px-2.5 py-1 text-[10px] font-medium text-[#F6F3EB] shadow-sm">
                      <Sparkles className="h-2.5 w-2.5 text-[#9DB5A5]" />
                      <span>{item.badgeLabel}</span>
                    </span>

                    <span className="absolute top-2.5 right-2.5 rounded-full bg-[#F6F3EB]/95 backdrop-blur-sm border border-[#203B35]/10 px-2.5 py-1 font-mono text-[10px] text-[#203B35]">
                      {TARGET_LABEL[item.targetType]} · {item.category}
                    </span>
                  </Link>

                  <div className="mt-3.5">
                    <Link
                      href={item.href}
                      onClick={() => trackClick(item.promotionId)}
                      className="block font-serif text-xl leading-snug text-[#203B35] group-hover:text-[#162A26] line-clamp-1"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#282B2A]/80 line-clamp-2">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#203B35]/10 flex items-center justify-between gap-3">
                  <Link
                    href={`/profile/${encodeURIComponent(item.creator.username)}`}
                    className="flex items-center gap-2 min-w-0"
                  >
                    <FeedAvatar
                      avatarUrl={item.creator.avatarUrl}
                      initials={initials}
                      name={item.creator.displayName}
                      tone="#203B35"
                      accent="#9DB5A5"
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[#203B35] truncate">
                        {item.creator.displayName}
                      </p>
                      <p className="font-mono text-[10px] text-[#5D635F] truncate">
                        @{item.creator.username}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2 shrink-0">
                    {(item.priceLabel || item.statusLabel) && (
                      <span className="rounded-full bg-[#EFECE2] px-2.5 py-1 font-mono text-[10px] text-[#203B35]">
                        {item.priceLabel || item.statusLabel}
                      </span>
                    )}
                    <ReportCreatorButton
                      creatorId={item.creator.id}
                      creatorUsername={item.creator.username}
                      creatorDisplayName={item.creator.displayName}
                      sourceContext={`${item.targetType} card: ${item.title}`}
                    />
                    <Link
                      href={item.href}
                      onClick={() => trackClick(item.promotionId)}
                      aria-label={`View ${item.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35] text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#9DB5A5]" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
