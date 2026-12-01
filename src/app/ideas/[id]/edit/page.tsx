import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { IdeaForm } from "@/components/ideas/IdeaForm";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Idea Concept | CreativeSpace",
  description: "Update creative concept details, roles, and guidelines.",
};

export default async function EditIdeaPage({ params }: PageProps) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/ideas/${id}/edit`)}`);
  }

  const idea = await prisma.idea.findUnique({
    where: { id },
    include: {
      roles: true,
    },
  });

  if (!idea) {
    notFound();
  }

  if (idea.ownerId !== user.id) {
    redirect(`/ideas/${id}`);
  }

  const initialData = {
    id: idea.id,
    title: idea.title,
    description: idea.description,
    category: idea.category,
    objectives: idea.objectives,
    coverImage: idea.coverImage,
    supportingMedia: idea.supportingMedia,
    guidelines: idea.guidelines,
    status: idea.status,
    roles: idea.roles.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      responsibilities: r.responsibilities,
      skills: r.skills,
      quantityNeeded: r.quantityNeeded,
      compensationType: r.compensationType,
      compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
      compensationCurrency: r.compensationCurrency,
      compensationRateType: r.compensationRateType,
    })),
  };

  return (
    <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] flex flex-col justify-between overflow-x-clip">
      <AuthenticatedNavbar activeNav="ideas" />

      <main className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-8 lg:px-12 py-8 sm:py-12 space-y-8 flex-1">
        <div className="space-y-3 border-b border-[#203B35]/10 pb-6">
          <div className="inline-flex items-center gap-2">
            <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#203B35]/75">
              Concept Editor
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.025em] text-[#203B35]">
            Edit Idea: <span className="italic">{idea.title}</span>
          </h1>
          <p className="text-[14.5px] text-[#282B2A]/80 max-w-2xl leading-[1.68]">
            Update your concept description, required roles, or participation expectations.
          </p>
        </div>

        <IdeaForm initialData={initialData} isEdit />
      </main>

      <LandingFooter />
    </div>
  );
}
