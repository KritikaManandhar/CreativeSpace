"use client";

import React from "react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

interface ExploreHeaderProps {
  totalResultsCount?: number;
}

export function ExploreHeader({ totalResultsCount }: ExploreHeaderProps) {
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-12 pt-3.5 pb-2.5">
      <div className="flex items-center justify-between gap-3">
        {/* Compact Editorial Title */}
        <div className="inline-flex items-center gap-2">
          <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <h1 className="font-serif text-[1.45rem] sm:text-[1.6rem] font-normal leading-none tracking-[-0.02em] text-[#203B35]">
            Explore
          </h1>
        </div>

        {typeof totalResultsCount === "number" && (
          <span className="inline-flex shrink-0 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1 font-mono text-[11px] text-[#5D635F] tabular-nums">
            {totalResultsCount} {totalResultsCount === 1 ? "result" : "results"}
          </span>
        )}
      </div>
    </div>
  );
}
