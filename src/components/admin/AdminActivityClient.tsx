"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { fetchAdminActivities, type AdminActivityRecord } from "@/lib/features/admin";

export function AdminActivityClient() {
  const [activities, setActivities] = useState<AdminActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminActivities(100);
      setActivities(res.activities);
    } catch (err: any) {
      setError(err?.message || "Failed to load admin activities");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        {loading ? (
          <p className="py-10 text-center text-[13px] text-[#5D635F]">
            Loading administrative activities...
          </p>
        ) : activities.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[#5D635F]">
            No administrative activities recorded yet.
          </p>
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
