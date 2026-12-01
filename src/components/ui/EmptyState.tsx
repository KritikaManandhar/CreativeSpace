"use client";

import React from "react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

export interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  eyebrow,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-2xl border border-dashed border-[#203B35]/18 bg-[#FAF8F3]/60 p-8 sm:p-12 text-center flex flex-col items-center justify-center space-y-4 ${className}`}
    >
      {Icon ? (
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFECE2] text-[#203B35] border border-[#203B35]/10 shadow-sm">
          <Icon className="h-5 w-5" />
        </div>
      ) : (
        <CelestialSpark className="h-6 w-6 text-[#9DB5A5]" />
      )}

      {eyebrow && (
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#203B35]/70">
          {eyebrow}
        </span>
      )}

      <div className="space-y-1.5 max-w-md">
        <h3 className="font-serif text-lg sm:text-xl font-normal text-[#203B35]">
          {title}
        </h3>
        {description && (
          <p className="text-[13.5px] leading-relaxed text-[#5D635F]">
            {description}
          </p>
        )}
      </div>

      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
