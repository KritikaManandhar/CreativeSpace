"use client";

import React, { useState } from "react";
import Image from "next/image";
import { GitBranch, Check, Layers, ArrowLeftRight, Clock } from "lucide-react";
import type { PostVersionItem } from "@/lib/features/posts";

interface PostVersionsViewerProps {
  versions: PostVersionItem[];
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
  postId: string;
}

export function PostVersionsViewer({
  versions,
  selectedVersionId,
  onSelectVersion,
}: PostVersionsViewerProps) {
  const [compareMode, setCompareMode] = useState(false);
  const [compareVersionId, setCompareVersionId] = useState<string | null>(
    versions.length > 1 ? versions[1].id : null
  );

  if (!versions || versions.length === 0) return null;

  const currentVersion =
    versions.find((v) => v.id === selectedVersionId) || versions[0];
  const compareVersion =
    versions.find((v) => v.id === compareVersionId) || (versions.length > 1 ? versions[1] : null);

  return (
    <div className="my-3.5 rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB]/60 p-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#203B35]/10">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#203B35]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#203B35]">
            Work Versions ({versions.length})
          </span>
        </div>

        {versions.length > 1 && (
          <button
            type="button"
            onClick={() => setCompareMode(!compareMode)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
              compareMode
                ? "bg-[#203B35] text-[#F6F3EB]"
                : "border border-[#203B35]/20 bg-white text-[#203B35] hover:bg-[#EFECE2]"
            }`}
          >
            <ArrowLeftRight className="h-3 w-3" />
            <span>{compareMode ? "Exit Comparison" : "Compare Versions"}</span>
          </button>
        )}
      </div>

      {/* Version Tabs */}
      <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {versions.map((ver) => {
          const isSelected = ver.id === currentVersion.id;
          return (
            <button
              key={ver.id}
              type="button"
              onClick={() => onSelectVersion(ver.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                isSelected
                  ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                  : "border border-[#203B35]/15 bg-white/80 text-[#203B35] hover:bg-[#EFECE2]"
              }`}
            >
              <span>{ver.label || `v${ver.versionNumber}`}</span>
              {ver.isFinal && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 text-emerald-800 text-[10px] font-semibold px-1.5 py-0.2">
                  <Check className="h-2.5 w-2.5" /> Final
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Version Details */}
      {currentVersion && (
        <div className="mt-3 rounded-xl border border-[#203B35]/10 bg-white/80 p-3 text-xs">
          <div className="flex items-center justify-between gap-2 text-[#5D635F]">
            <span className="font-semibold text-[#203B35]">
              {currentVersion.label || `Version ${currentVersion.versionNumber}`}
            </span>
            <span className="font-mono text-[11px] flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {new Date(currentVersion.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
          {currentVersion.changeNotes && (
            <p className="mt-1.5 text-[#5D635F] text-xs leading-relaxed">
              <span className="font-medium text-[#203B35]">Change notes: </span>
              {currentVersion.changeNotes}
            </p>
          )}
        </div>
      )}

      {/* Comparison View */}
      {compareMode && compareVersion && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#203B35]/10">
          <div className="rounded-xl border border-[#203B35]/15 bg-white p-2.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#203B35]">
                {currentVersion.label || `v${currentVersion.versionNumber}`}
              </span>
              {currentVersion.isFinal && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                  Final
                </span>
              )}
            </div>
            {currentVersion.media?.[0] ? (
              <div className="relative aspect-video rounded-xl overflow-hidden bg-[#EFECE2]">
                <Image
                  src={currentVersion.media[0].fileUrl}
                  alt={currentVersion.label || "Version"}
                  fill
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="aspect-video rounded-xl bg-[#EFECE2] flex items-center justify-center text-xs text-[#92958F]">
                No visual media for this version
              </div>
            )}
            <p className="mt-2 text-[11px] text-[#5D635F] line-clamp-2">
              {currentVersion.changeNotes || "No change notes provided."}
            </p>
          </div>

          <div className="rounded-xl border border-[#203B35]/12 bg-[#FAF8F3] p-3">
            <div className="flex items-center justify-between mb-2">
              <select
                value={compareVersion.id}
                onChange={(e) => setCompareVersionId(e.target.value)}
                className="text-xs font-semibold text-[#203B35] bg-[#FAF8F3] border border-[#203B35]/15 rounded-xl px-2.5 py-1 focus:outline-none focus:border-[#203B35]"
              >
                {versions
                  .filter((v) => v.id !== currentVersion.id)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label || `v${v.versionNumber}`} {v.isFinal ? "(Final)" : ""}
                    </option>
                  ))}
              </select>
              {compareVersion.isFinal && (
                <span className="text-[10px] font-bold text-[#203B35] bg-[#9DB5A5]/25 border border-[#203B35]/10 px-2 py-0.5 rounded-full">
                  Final
                </span>
              )}
            </div>
            {compareVersion.media?.[0] ? (
              <div className="relative aspect-video rounded-xl overflow-hidden bg-[#EFECE2]">
                <Image
                  src={compareVersion.media[0].fileUrl}
                  alt={compareVersion.label || "Compare version"}
                  fill
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="aspect-video rounded-xl bg-[#EFECE2] flex items-center justify-center text-xs text-[#92958F]">
                No visual media for this version
              </div>
            )}
            <p className="mt-2 text-[11px] text-[#5D635F] line-clamp-2">
              {compareVersion.changeNotes || "No change notes provided."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
