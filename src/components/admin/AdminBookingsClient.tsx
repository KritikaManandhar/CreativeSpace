"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, Clock, XCircle } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { fetchAdminBookings, type AdminBookingRecord } from "@/lib/features/admin";

function formatMoney(minorUnits: number, currency: string) {
  const major = (minorUnits || 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${currency || "USD"} ${major.toFixed(0)}`;
  }
}

export function AdminBookingsClient() {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed" | "closed">(
    "all"
  );
  const [summary, setSummary] = useState({
    totalBookings: 0,
    activeBookings: 0,
    completedBookings: 0,
    closedBookings: 0,
  });
  const [bookings, setBookings] = useState<AdminBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminBookings(statusFilter);
      setSummary(res.summary);
      setBookings(res.bookings);
    } catch (err: any) {
      setError(err?.message || "Failed to load bookings");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="inline-flex items-center gap-2 mb-2">
          <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
            Commissions &amp; Sessions
          </span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
          Bookings <span className="italic">Monitor</span>
        </h1>
        <p className="mt-2 text-[14px] text-[#5D635F]">
          Track active booking negotiations, confirmed engagements, and completed creative sessions.
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#F6F3EB] p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Total</span>
              <CalendarCheck className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.totalBookings}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#EFECE2] p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Active</span>
              <Clock className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.activeBookings}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#9DB5A5]/22 p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">
                Completed
              </span>
              <CheckCircle2 className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.completedBookings}</p>
          </div>
          <div className="rounded-2xl border border-[#203B35]/10 bg-[#C8BDE0]/25 p-4">
            <div className="flex items-center justify-between text-[#5D635F]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em]">Closed</span>
              <XCircle className="h-4 w-4 text-[#203B35]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#203B35]">{summary.closedBookings}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#F6F3EB] p-1">
            {(["all", "active", "completed", "closed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                  statusFilter === tab
                    ? "bg-[#203B35] text-[#F6F3EB]"
                    : "text-[#282B2A]/75 hover:text-[#203B35]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-900">
            {error}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#203B35]/10 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                <th className="py-3 pr-3 font-medium">Service / Brief</th>
                <th className="py-3 px-3 font-medium">Client</th>
                <th className="py-3 px-3 font-medium">Creator</th>
                <th className="py-3 px-3 font-medium">Schedule</th>
                <th className="py-3 px-3 font-medium">Value</th>
                <th className="py-3 pl-3 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#203B35]/08">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5D635F]">
                    Loading bookings...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5D635F]">
                    No bookings found for this filter.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#EFECE2]/40">
                    <td className="py-3.5 pr-3">
                      <div className="font-medium text-[#203B35]">
                        {b.projectTitle || b.service?.title || "Service Booking"}
                      </div>
                      <div className="text-[11.5px] text-[#5D635F]">
                        {b.service?.category || "Creative Service"}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-[#282B2A]">
                      {b.client?.displayName || `@${b.client?.username || "client"}`}
                    </td>
                    <td className="py-3.5 px-3 text-[#282B2A]">
                      {b.creator?.displayName || `@${b.creator?.username || "creator"}`}
                    </td>
                    <td className="py-3.5 px-3 text-[12px] text-[#5D635F]">
                      {b.scheduledDateLabel ||
                        (b.requestedStartsAt
                          ? new Date(b.requestedStartsAt).toLocaleDateString()
                          : "—")}
                      {b.timeSlotLabel ? ` · ${b.timeSlotLabel}` : ""}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-[12px] text-[#203B35]">
                      {formatMoney(b.agreedPriceInMinorUnits, b.currency)}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <span className="inline-flex rounded-full bg-[#9DB5A5]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
