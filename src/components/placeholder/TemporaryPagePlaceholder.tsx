"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Compass } from "lucide-react";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { CelestialSpark, CreativeSpaceWordmark } from "@/components/landing/CreativeSpaceBrand";

interface TemporaryPagePlaceholderProps {
  title: string;
  routeLabel: string;
  description?: string;
  contextItems?: Array<{ label: string; value: string }>;
}

const QUICK_LINKS = [
  { href: "/", label: "Home" },
  { href: "/feed", label: "Community Feed" },
  { href: "/ideas", label: "Ideas & Collabs" },
  { href: "/dashboard", label: "Creator Dashboard" },
  { href: "/login", label: "Sign In" },
];

export function TemporaryPagePlaceholder({
  title,
  routeLabel,
  description = "Internal UI removed for upcoming redesign. Existing routes, permissions, and backend logic remain active.",
  contextItems = [],
}: TemporaryPagePlaceholderProps) {
  return (
    <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] flex flex-col justify-between overflow-x-clip">
      <AuthenticatedNavbar />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-12 sm:py-16">
        <div className="relative w-full max-w-xl rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-7 sm:p-10 shadow-[0_24px_60px_-24px_rgba(32,59,53,0.14),0_2px_8px_rgba(32,59,53,0.04)] overflow-hidden">
          {/* Subtle decorative glow */}
          <div
            className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#9DB5A5]/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#C8BDE0]/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-6">
            {/* Eyebrow Route Indicator */}
            <div className="flex items-center justify-between gap-3 border-b border-[#203B35]/08 pb-4">
              <div className="inline-flex items-center gap-2">
                <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#203B35]/75">
                  Platform Route · {routeLabel}
                </span>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#9DB5A5]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                Active
              </span>
            </div>

            {/* Title & Description */}
            <div className="space-y-2.5">
              <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-[#203B35]">
                {title}
              </h1>
              <p className="text-[14.5px] leading-relaxed text-[#282B2A]/80">
                {description}
              </p>
            </div>

            {/* Backend / Extracted Logic Context */}
            {contextItems.length > 0 && (
              <div className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/60 p-4 space-y-2">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#5D635F]">
                  Architectural Handshake
                </span>
                <dl className="space-y-1.5 text-xs font-mono">
                  {contextItems.map((item) => (
                    <div key={item.label} className="flex flex-col sm:flex-row sm:justify-between gap-1">
                      <dt className="text-[#5D635F]">{item.label}:</dt>
                      <dd className="text-[#203B35] font-medium break-all sm:text-right">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Quick Navigation Links */}
            <div className="pt-2 border-t border-[#203B35]/08">
              <span className="block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#5D635F] mb-3">
                Quick Studio Navigation
              </span>
              <nav aria-label="Temporary route navigation" className="flex flex-wrap gap-2">
                {QUICK_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-1.5 text-[12.5px] font-medium text-[#203B35] transition-all hover:bg-[#EFECE2] hover:border-[#203B35]"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-3 w-3 text-[#9DB5A5]" />
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
