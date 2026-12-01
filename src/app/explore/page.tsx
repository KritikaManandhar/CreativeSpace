import React, { Suspense } from "react";
import type { Metadata } from "next";
import { ExploreClient } from "@/components/explore/ExploreClient";
import { getExploreInitialData } from "@/lib/exploreBackend";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore — Discover Creators, Projects, Posts, Services & Ideas | CreativeSpace",
  description:
    "Explore independent creators, curated projects, studio notes, bespoke atelier services, and open collaborative ideas across creative disciplines on CreativeSpace.",
};

interface ExplorePageProps {
  searchParams?: Promise<{
    q?: string;
    category?: string;
    discipline?: string;
  }> | {
    q?: string;
    category?: string;
    discipline?: string;
  };
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const data = await getExploreInitialData();

  return (
    <Suspense fallback={null}>
      <ExploreClient
        initialProjects={data.projects}
        initialCreators={data.creators}
        initialPosts={data.posts}
        initialServices={data.services}
        initialIdeas={data.ideas}
        initialSearchQuery={resolvedSearchParams?.q}
      />
    </Suspense>
  );
}
