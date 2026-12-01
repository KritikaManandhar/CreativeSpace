import React from "react";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { IdeaForm } from "@/components/ideas/IdeaForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Publish New Idea | CreativeSpace",
  description: "Create and publish a creative concept to assemble your team.",
};

export default async function NewIdeaPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=%2Fideas%2Fnew");
  }

  return (
    <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] flex flex-col justify-between overflow-x-clip">
      <AuthenticatedNavbar activeNav="ideas" />

      <main className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-8 lg:px-12 py-8 sm:py-12 space-y-8 flex-1">
        <div className="space-y-3 border-b border-[#203B35]/10 pb-6">
          <div className="inline-flex items-center gap-2">
            <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#203B35]/75">
              New Concept Opportunity
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-normal tracking-[-0.025em] text-[#203B35]">
            Create & Publish an <span className="italic">Idea</span>
          </h1>
          <p className="text-[14.5px] text-[#282B2A]/80 max-w-2xl leading-[1.68]">
            Specify the concept, roles required, responsibilities, and proposed compensation terms.
          </p>
        </div>

        <IdeaForm />
      </main>

      <LandingFooter />
    </div>
  );
}
