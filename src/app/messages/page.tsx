import React, { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { evaluateProtectedPageAccess } from "@/lib/page-auth";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { MessagesClient } from "@/components/messaging/MessagesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Messages | CreativeSpace Studio",
  description:
    "Permission-based messaging platform connecting creators through authorized Idea collaborations and selected Bookings.",
};

export default async function MessagesPage() {
  const access = await evaluateProtectedPageAccess("/messages");
  if (!access.allowed) {
    redirect(access.redirectTo);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F3EB] text-[#282B2A]">
      <AuthenticatedNavbar activeNav="messages" />
      <main className="flex-1 flex flex-col">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center p-12 text-xs text-[#203B35]/60 font-mono">
              Loading CreativeSpace Studio Messages...
            </div>
          }
        >
          <MessagesClient />
        </Suspense>
      </main>
      <LandingFooter />
    </div>
  );
}
