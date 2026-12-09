"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  CalendarCheck,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldAlert,
  Users,
} from "lucide-react";
import { signOut } from "@/components/providers/AuthProvider";
import {
  CelestialSpark,
  CreativeSpaceWordmark,
} from "@/components/landing/CreativeSpaceBrand";

export interface AdminShellUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
}

interface AdminNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/content", label: "Content", icon: Layers },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
  { href: "/admin/moderation", label: "Moderation", icon: ShieldAlert },
  { href: "/admin/promotions", label: "Promotions", icon: Megaphone },
  { href: "/admin/activity", label: "Admin Activity", icon: Activity },
];

export function AdminShell({
  adminUser,
  children,
}: {
  adminUser: AdminShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/admin";

  const isActive = (item: AdminNavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <div className="relative min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB]">
      {/* Subtle atmospheric tints matching the landing page */}
      <div
        className="pointer-events-none fixed -top-28 right-[8%] h-[420px] w-[420px] rounded-full bg-[#C8BDE0]/18 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed bottom-0 -left-24 h-[360px] w-[360px] rounded-full bg-[#9DB5A5]/16 blur-[110px]"
        aria-hidden="true"
      />

      {/* Sticky Editorial Header */}
      <header className="sticky top-0 z-40 w-full bg-[#F6F3EB]/92 backdrop-blur-md border-b border-[#203B35]/10">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-10 gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/admin"
              className="group inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 rounded-lg py-1"
            >
              <CreativeSpaceWordmark variant="dark" />
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#203B35]">
              <CelestialSpark className="h-3 w-3 text-[#9DB5A5]" />
              Admin Atelier
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3.5 py-1.5 text-[12.5px] font-medium text-[#203B35] hover:border-[#203B35]/35 hover:bg-[#EFECE2] transition-colors"
            >
              <span>Platform Home</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#5D635F]" />
            </Link>

            <div className="hidden md:flex items-center gap-2.5 rounded-full border border-[#203B35]/12 bg-[#FAF8F3] pl-2 pr-3.5 py-1">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#203B35] text-[11px] font-semibold text-[#F6F3EB]">
                {(adminUser.displayName || "A").slice(0, 1).toUpperCase()}
              </div>
              <div className="leading-tight">
                <p className="text-[12px] font-semibold text-[#203B35] truncate max-w-[140px]">
                  {adminUser.displayName}
                </p>
                <p className="font-mono text-[10px] text-[#5D635F] truncate max-w-[140px]">
                  {adminUser.email}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-[12.5px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
            >
              <LogOut className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Horizontal Navigation */}
        <div className="lg:hidden border-t border-[#203B35]/08 bg-[#FAF8F3]/75 px-4 py-2 overflow-x-auto">
          <nav className="flex items-center gap-1.5" aria-label="Admin sections mobile">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[#203B35] text-[#F6F3EB]"
                      : "text-[#282B2A]/75 hover:bg-[#EFECE2] hover:text-[#203B35]"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-[#9DB5A5]" : "text-[#5D635F]"}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Desktop Editorial Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-[96px]">
            <div className="rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-3 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
              <div className="px-3 pt-1 pb-2.5 mb-2 border-b border-[#203B35]/08">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#5D635F]">
                  Governance
                </p>
              </div>
              <nav className="space-y-1" aria-label="Admin sidebar navigation">
                {ADMIN_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-all ${
                        active
                          ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                          : "text-[#282B2A]/80 hover:bg-[#EFECE2] hover:text-[#203B35]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-[#9DB5A5]" : "text-[#5D635F] group-hover:text-[#203B35]"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-4 rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/70 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
                  Session Guard
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-[#282B2A]/80">
                  Authoritative <span className="font-semibold text-[#203B35]">ADMIN</span> access
                  verified. All governance actions are audited.
                </p>
              </div>
            </div>
          </aside>

          {/* Page Content */}
          <div className="lg:col-span-9 xl:col-span-10 min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
