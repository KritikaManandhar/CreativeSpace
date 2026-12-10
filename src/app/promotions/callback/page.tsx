"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  XCircle,
} from "lucide-react";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

interface VerifyResponseData {
  completed: boolean;
  khaltiStatus: string;
  payment: {
    purchaseOrderId: string;
    pidx?: string | null;
    transactionId?: string | null;
    amountNpr: number;
    status: string;
  };
  promotion: {
    id: string;
    title: string;
    status: string;
    targetType?: string | null;
    targetTitle?: string | null;
    placement?: string | null;
    durationDays?: number | null;
  };
}

function CallbackContent() {
  const searchParams = useSearchParams();
  const pidx = searchParams.get("pidx");
  const statusParam = searchParams.get("status");

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<VerifyResponseData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pidx) {
      setError("Missing Khalti payment identifier (pidx) in return URL.");
      setLoading(false);
      return;
    }

    let active = true;
    fetch("/api/promotions/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pidx }),
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error?.message || "Payment verification failed.");
        }
        if (active) setResult(json.data);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || "Unable to verify Khalti transaction.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pidx]);

  return (
    <main className="mx-auto max-w-2xl px-4 sm:px-6 py-16">
      <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-8 sm:p-10 shadow-[0_8px_30px_rgba(32,59,53,0.06)] space-y-6">
        <div className="inline-flex items-center gap-2">
          <CelestialSpark className="h-4 w-4 text-[#9DB5A5]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
            Khalti Promotion Payment Verification
          </span>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#203B35] mx-auto" />
            <h1 className="font-serif text-2xl text-[#203B35]">
              Verifying payment with Khalti...
            </h1>
            <p className="text-[13.5px] text-[#5D635F]">
              Confirming transaction status server-side before submitting your promotion request.
            </p>
          </div>
        ) : error ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 text-rose-700">
              <XCircle className="h-7 w-7 shrink-0 mt-0.5" />
              <div>
                <h1 className="font-serif text-3xl text-[#203B35]">Verification Error</h1>
                <p className="mt-1 text-[14px] text-rose-700">{error}</p>
              </div>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB]"
            >
              <span>Return to Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : result ? (
          <div className="space-y-6">
            <div className="flex items-start gap-3.5">
              {result.completed ? (
                <CheckCircle2 className="h-8 w-8 text-[#416E5D] shrink-0 mt-0.5" />
              ) : (
                <Clock className="h-8 w-8 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <h1 className="font-serif text-3xl text-[#203B35]">
                  {result.completed
                    ? "Payment Verified & Promotion Submitted"
                    : `Payment Status: ${result.khaltiStatus || statusParam || "Pending"}`}
                </h1>
                <p className="mt-1.5 text-[14px] text-[#5D635F]">
                  {result.completed
                    ? "Your Khalti payment is confirmed. Your promotion request is now queued for admin eligibility review before going live on Home & Explore."
                    : "Your Khalti payment did not complete yet. You can retry from your Creator Dashboard."}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#203B35]/12 bg-[#F6F3EB] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                  Order Reference
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#203B35]">
                  {result.payment.purchaseOrderId}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                  Amount Paid
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#203B35]">
                  NPR {result.payment.amountNpr.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                  Khalti PIDX / Transaction
                </p>
                <p className="mt-0.5 font-mono text-[12px] text-[#203B35] break-all">
                  {result.payment.pidx || "—"}
                  {result.payment.transactionId ? ` · ${result.payment.transactionId}` : ""}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5D635F]">
                  Promoted Content
                </p>
                <p className="mt-0.5 font-medium text-[#203B35]">
                  {result.promotion.targetTitle || result.promotion.title} (
                  {result.promotion.status})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full bg-[#203B35] px-5 py-2.5 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26]"
              >
                <CreditCard className="h-4 w-4 text-[#9DB5A5]" />
                <span>Go to Dashboard</span>
              </Link>
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-5 py-2.5 text-[13px] font-medium text-[#203B35] hover:bg-[#EFECE2]"
              >
                <span>Browse Explore</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

export default function PromotionCallbackPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3EB] text-[#282B2A]">
      <AuthenticatedNavbar />
      <div className="flex-1">
        <Suspense fallback={null}>
          <CallbackContent />
        </Suspense>
      </div>
      <LandingFooter />
    </div>
  );
}
