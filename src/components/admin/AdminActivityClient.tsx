"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw, Search, X } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { fetchAdminActivities, type AdminActivityRecord } from "@/lib/features/admin";

function formatFilterLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function AdminActivityClient() {
  const [activities, setActivities] = useState<AdminActivityRecord[]>([]);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableTargetTypes, setAvailableTargetTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [targetTypeFilter, setTargetTypeFilter] = useState("ALL");
  const [dateRangeFilter, setDateRangeFilter] = useState("ALL");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminActivities({
        limit: 100,
        q: debouncedSearch || undefined,
        action: actionFilter,
        targetType: targetTypeFilter,
        dateRange: dateRangeFilter,
      });
      setActivities(res.activities);
      if (res.filters) {
        setAvailableActions(res.filters.actions || []);
        setAvailableTargetTypes(res.filters.targetTypes || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load admin activities");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, actionFilter, targetTypeFilter, dateRangeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    actionFilter !== "ALL" ||
    targetTypeFilter !== "ALL" ||
    dateRangeFilter !== "ALL";

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setActionFilter("ALL");
    setTargetTypeFilter("ALL");
    setDateRangeFilter("ALL");
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-2">
            <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
              Governance Audit Log
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
            Administrative <span className="italic">Activities</span>
          </h1>
          <p className="mt-2 text-[14px] text-[#5D635F]">
            Chronological log of user governance, report resolutions, promotions, and taxonomy
            changes.
          </p>
        </div>

        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-2 text-[12.5px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Log
        </button>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)] space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by summary, action, target, or admin..."
              aria-label="Search administrative activities"
              className="w-full rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-10 pr-4 py-2 text-[13px] text-[#203B35] placeholder:text-[#5D635F] focus:outline-none focus:border-[#203B35]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              aria-label="Filter by action"
              className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
            >
              <option value="ALL">All Actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {formatFilterLabel(act)}
                </option>
              ))}
            </select>

            <select
              value={targetTypeFilter}
              onChange={(e) => setTargetTypeFilter(e.target.value)}
              aria-label="Filter by target type"
              className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
            >
              <option value="ALL">All Targets</option>
              {availableTargetTypes.map((target) => (
                <option key={target} value={target}>
                  {formatFilterLabel(target)}
                </option>
              ))}
            </select>

            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              aria-label="Filter by time period"
              className="rounded-full border border-[#203B35]/15 bg-[#F6F3EB] px-3.5 py-2 text-[12.5px] text-[#203B35] focus:outline-none focus:border-[#203B35]"
            >
              <option value="ALL">All Time</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-[#EFECE2] px-3 py-2 text-[12px] font-medium text-[#203B35] hover:bg-[#E5E0D2]"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-[13px] text-[#5D635F]">
            Loading administrative activities...
          </p>
        ) : activities.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-[13px] text-[#5D635F]">
              {hasActiveFilters
                ? "No administrative activities match your current search or filters."
                : "No administrative activities recorded yet."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-3.5 py-1.5 text-[12px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {activities.map((item) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB]/75 px-4 py-3.5"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9DB5A5]/25 text-[#203B35]">
                    <Activity className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-medium text-[#203B35]">{item.summary}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[#5D635F]">
                      <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 text-[#203B35]">
                        {item.action}
                      </span>
                      <span>Target: {item.targetType}</span>
                      <span>·</span>
                      <span>
                        By {item.admin?.displayName || "Admin"} ({item.admin?.email || "system"})
                      </span>
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#5D635F] shrink-0">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
