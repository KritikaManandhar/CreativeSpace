"use client";

import React, { useEffect, useState } from "react";
import { useSession } from "@/components/providers/AuthProvider";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { IdeaCard, IdeaCardData } from "@/components/ideas/IdeaCard";
import { IdeaFilterBar, IdeaFilterState } from "@/components/ideas/IdeaFilterBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Sparkles, Compass, Plus } from "lucide-react";
import Link from "next/link";

export default function IdeasPage() {
  const { data: session, status } = useSession();
  const isAuthenticated = status === "authenticated";

  const [filters, setFilters] = useState<IdeaFilterState>({
    query: "",
    category: "All",
    role: "",
    skill: "",
    status: "Recruiting",
    tab: "all",
  });

  const [ideas, setIdeas] = useState<IdeaCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const fetchIdeas = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.query) params.set("q", filters.query);
      if (filters.category && filters.category !== "All") params.set("category", filters.category);
      if (filters.skill) params.set("skill", filters.skill);
      if (filters.role) params.set("role", filters.role);

      if (filters.tab === "mine") {
        params.set("mine", "true");
        if (filters.status) params.set("status", filters.status);
      } else if (filters.tab === "collaborating") {
        params.set("participating", "true");
        if (filters.status) params.set("status", filters.status);
      } else {
        if (filters.status) params.set("status", filters.status);
      }

      params.set("page", pagination.page.toString());

      const res = await fetch(`/api/ideas?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setIdeas(data.data.ideas || []);
        if (data.data.pagination) {
          setPagination(data.data.pagination);
        }
      }
    } catch (err) {
      console.error("Failed to fetch ideas:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIdeas();
  }, [filters, pagination.page]);

  const handleFilterChange = (updates: Partial<IdeaFilterState>) => {
    setFilters((prev) => ({ ...prev, ...updates }));
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  return (
    <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] flex flex-col justify-between overflow-x-clip">
      <AuthenticatedNavbar activeNav="ideas" />

      <main className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-8 lg:px-12 py-8 sm:py-12 space-y-8 flex-1">
        {/* Header / Intro Section */}
        <div className="space-y-3 border-b border-[#203B35]/10 pb-7">
          <div className="inline-flex items-center gap-2">
            <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#203B35]/75">
              Creative Opportunities & Connections
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.85rem] font-normal tracking-[-0.025em] text-[#203B35]">
            Ideas & Creative <span className="italic">Collaborations</span>
          </h1>
          <p className="text-[14.5px] sm:text-[15.5px] text-[#282B2A]/80 max-w-2xl leading-[1.68]">
            Discover creative opportunities, form teams, or publish concepts to find creators with complementary skills. Agree on collaboration terms and bring original concepts to life.
          </p>
        </div>

        {/* Filter & Action Controls */}
        <IdeaFilterBar
          filters={filters}
          onChange={handleFilterChange}
          isAuthenticated={isAuthenticated}
        />

        {/* Grid of Ideas */}
        {loading ? (
          <div className="py-24 text-center text-xs text-[#5D635F]">
            <Sparkles className="h-6 w-6 animate-spin mx-auto mb-3 text-[#203B35]/50" />
            <span>Loading creative concepts...</span>
          </div>
        ) : ideas.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            eyebrow="No Concepts Located"
            title={
              filters.tab === "mine"
                ? "You haven't initiated any Ideas yet"
                : filters.tab === "collaborating"
                ? "No active collaborations found"
                : "No matching concepts found"
            }
            description={
              filters.tab === "mine"
                ? "Click 'Publish New Idea' to share a concept and assemble your creative team."
                : filters.tab === "collaborating"
                ? "Explore open recruiting concepts above and submit an application to join."
                : "No ideas match your current search or category filters. Try widening your filters or initiate a new idea."
            }
            action={
              <Link href="/ideas/new">
                <Button variant="primary" size="md">
                  <Plus className="h-4 w-4 text-[#9DB5A5]" />
                  <span>Publish New Idea</span>
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ideas.map((idea) => (
              <IdeaCard key={idea.id} idea={idea} />
            ))}
          </div>
        )}

        {/* Pagination if multiple pages */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-6">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
            >
              Previous
            </Button>
            <span className="text-xs font-mono text-[#5D635F]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
            >
              Next
            </Button>
          </div>
        )}
      </main>

      <LandingFooter />
    </div>
  );
}
