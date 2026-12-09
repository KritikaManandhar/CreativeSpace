"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Briefcase, FileText, FolderKanban, Lightbulb, Plus, Search, Tag } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import {
  createAdminCategory,
  fetchAdminContent,
  type AdminCategoryRecord,
} from "@/lib/features/admin";

type ContentTab = "ideas" | "projects" | "posts" | "services";

export function AdminContentClient({ initialTab = "ideas" }: { initialTab?: string }) {
  const validTab: ContentTab =
    initialTab === "projects" || initialTab === "posts" || initialTab === "services"
      ? initialTab
      : "ideas";

  const [tab, setTab] = useState<ContentTab>(validTab);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [content, setContent] = useState<Awaited<ReturnType<typeof fetchAdminContent>> | null>(
    null
  );
  const [categories, setCategories] = useState<AdminCategoryRecord[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [contentRes, catRes] = await Promise.all([
        fetchAdminContent(search.trim() || undefined),
        fetch("/api/admin/categories", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setContent(contentRes);
      setCategories(catRes?.data ?? catRes ?? []);
    } catch (err: any) {
      setError(err?.message || "Failed to load platform content");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    setSavingCat(true);
    try {
      await createAdminCategory(newCategory.trim());
      setNewCategory("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to add category");
    } finally {
      setSavingCat(false);
    }
  };

  const summary = content?.summary;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
        <div className="inline-flex items-center gap-2 mb-2">
          <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#5D635F]">
            Creative Catalog
          </span>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#203B35]">
          Ideas, Projects, Posts &amp; <span className="italic">Services</span>
        </h1>
        <p className="mt-2 text-[14px] text-[#5D635F]">
          Inspect platform content inventory across all creative modules and manage taxonomy
          categories.
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { key: "ideas" as const, label: "Total Ideas", value: summary?.totalIdeas ?? 0, icon: Lightbulb },
            { key: "projects" as const, label: "Total Projects", value: summary?.totalProjects ?? 0, icon: FolderKanban },
            { key: "posts" as const, label: "Total Posts", value: summary?.totalPosts ?? 0, icon: FileText },
            { key: "services" as const, label: "Total Services", value: summary?.totalServices ?? 0, icon: Briefcase },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  tab === item.key
                    ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                    : "border-[#203B35]/12 bg-[#F6F3EB] text-[#203B35] hover:border-[#203B35]/30"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-[10.5px] uppercase tracking-[0.12em] ${
                      tab === item.key ? "text-[#9DB5A5]" : "text-[#5D635F]"
                    }`}
                  >
                    {item.label}
                  </span>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-2 font-serif text-3xl">{item.value}</p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Content Table */}
        <section className="xl:col-span-8 rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#203B35]/10">
            <h2 className="font-serif text-2xl text-[#203B35] capitalize">{tab} Directory</h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${tab}...`}
                className="w-full rounded-full border border-[#203B35]/15 bg-[#F6F3EB] pl-9 pr-4 py-1.5 text-[13px] focus:outline-none focus:border-[#203B35]"
              />
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-900">
              {error}
            </div>
          )}

          <div className="mt-4 overflow-x-auto">
            {loading ? (
              <p className="py-10 text-center text-[13px] text-[#5D635F]">Loading {tab}...</p>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#203B35]/10 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5D635F]">
                    <th className="py-2.5 pr-3 font-medium">Title</th>
                    <th className="py-2.5 px-3 font-medium">Creator</th>
                    <th className="py-2.5 px-3 font-medium">Category / Type</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#203B35]/08">
                  {tab === "ideas" &&
                    (content?.ideas ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-[#EFECE2]/40">
                        <td className="py-3 pr-3 font-medium text-[#203B35]">{item.title}</td>
                        <td className="py-3 px-3 text-[#5D635F]">
                          @{item.owner?.username || "creator"}
                        </td>
                        <td className="py-3 px-3 text-[#282B2A]">{item.category}</td>
                        <td className="py-3 px-3">
                          <span className="rounded-full bg-[#9DB5A5]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px] text-[#5D635F]">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}

                  {tab === "projects" &&
                    (content?.projects ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-[#EFECE2]/40">
                        <td className="py-3 pr-3 font-medium text-[#203B35]">{item.title}</td>
                        <td className="py-3 px-3 text-[#5D635F]">
                          @{item.creator?.username || "creator"}
                        </td>
                        <td className="py-3 px-3 text-[#282B2A]">{item.category}</td>
                        <td className="py-3 px-3">
                          <span className="rounded-full bg-[#9DB5A5]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                            {item.status} · {item.visibility}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px] text-[#5D635F]">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}

                  {tab === "posts" &&
                    (content?.posts ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-[#EFECE2]/40">
                        <td className="py-3 pr-3 font-medium text-[#203B35]">{item.title}</td>
                        <td className="py-3 px-3 text-[#5D635F]">
                          @{item.creator?.username || "creator"}
                        </td>
                        <td className="py-3 px-3 text-[#282B2A]">{item.type}</td>
                        <td className="py-3 px-3">
                          <span className="rounded-full bg-[#C8BDE0]/30 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]">
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px] text-[#5D635F]">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}

                  {tab === "services" &&
                    (content?.services ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-[#EFECE2]/40">
                        <td className="py-3 pr-3 font-medium text-[#203B35]">{item.title}</td>
                        <td className="py-3 px-3 text-[#5D635F]">
                          @{item.creator?.username || "creator"}
                        </td>
                        <td className="py-3 px-3 text-[#282B2A]">{item.category}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              item.isActive
                                ? "bg-[#9DB5A5]/28 text-[#203B35]"
                                : "bg-[#EFECE2] text-[#5D635F]"
                            }`}
                          >
                            {item.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right text-[12px] text-[#5D635F]">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}

                  {((tab === "ideas" && (content?.ideas ?? []).length === 0) ||
                    (tab === "projects" && (content?.projects ?? []).length === 0) ||
                    (tab === "posts" && (content?.posts ?? []).length === 0) ||
                    (tab === "services" && (content?.services ?? []).length === 0)) && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#5D635F]">
                        No {tab} entries found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Categories Manager */}
        <section className="xl:col-span-4 rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_8px_rgba(32,59,53,0.04)] h-fit">
          <div className="flex items-center gap-2 pb-4 border-b border-[#203B35]/10">
            <Tag className="h-4 w-4 text-[#203B35]" />
            <h2 className="font-serif text-xl text-[#203B35]">Creative Categories</h2>
          </div>

          <form onSubmit={handleAddCategory} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="New category name..."
              className="flex-1 rounded-full border border-[#203B35]/20 bg-[#F6F3EB] px-4 py-2 text-[13px] focus:outline-none focus:border-[#203B35]"
            />
            <button
              type="submit"
              disabled={savingCat || newCategory.trim().length < 2}
              className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center rounded-full border border-[#203B35]/12 bg-[#EFECE2]/70 px-3 py-1 text-[12px] font-medium text-[#203B35]"
              >
                {cat.name}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
