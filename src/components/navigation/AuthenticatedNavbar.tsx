"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "@/components/providers/AuthProvider";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Briefcase,
  Calendar,
  CheckCheck,
  ChevronDown,
  GitBranch,
  LogOut,
  Menu,
  MessageCircle,
  PencilLine,
  Plus,
  Search,
  Settings,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  CelestialSpark,
  CreativeSpaceWordmark,
} from "@/components/landing/CreativeSpaceBrand";
import { deriveInitials } from "@/data/mockProfiles";
import type { ActivityCategory, DashboardActivityItem } from "@/data/mockDashboard";
import { FeedAvatar } from "@/components/ui/FeedAvatar";

export interface AuthenticatedNavbarProps {
  /** Optional override for pages wanting explicit active nav feedback */
  activeNav?: "home" | "explore" | "ideas" | "dashboard" | "messages";
  /** Optional handler to open the post creation modal directly from the navbar */
  onCreatePost?: () => void;
  /** Optional search query value (kept for caller compatibility) */
  searchQuery?: string;
  /** Optional callback when search input changes */
  onSearchChange?: (query: string) => void;
  /** Optional callback when search is submitted */
  onSearchSubmit?: (query: string) => void;
}

interface NavDestination {
  key: "explore" | "ideas" | "dashboard" | "messages";
  label: string;
  href: string;
}

const FOCUS_RING =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40";

function getActivityIconMeta(category: ActivityCategory) {
  switch (category) {
    case "booking":
      return {
        icon: Calendar,
        bgClass: "bg-[#E5A93C]/20 text-[#8E5A1C] border-[#E5A93C]/40",
      };
    case "project":
      return {
        icon: GitBranch,
        bgClass: "bg-[#203B35] text-[#FAF8F3] border-[#203B35]",
      };
    case "idea":
    case "collaboration":
      return {
        icon: Sparkles,
        bgClass: "bg-[#C8BDE0]/40 text-[#203B35] border-[#C8BDE0]/60",
      };
    case "comment":
      return {
        icon: MessageCircle,
        bgClass: "bg-[#EFECE2] text-[#203B35] border-[#203B35]/20",
      };
    case "service":
    default:
      return {
        icon: Briefcase,
        bgClass: "bg-[#9DB5A5]/25 text-[#203B35] border-[#9DB5A5]/60",
      };
  }
}

function resolveActiveKey(
  pathname: string,
  override?: AuthenticatedNavbarProps["activeNav"]
): NavDestination["key"] | null {
  if (override && override !== "home") return override;
  if (pathname.startsWith("/explore") || pathname.startsWith("/discover")) {
    return "explore";
  }
  if (pathname.startsWith("/ideas")) return "ideas";
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/messages")) return "messages";
  return null;
}

/**
 * Shared authenticated navigation bar styled in CreativeSpace's cream-and-forest editorial palette.
 * Used consistently across Explore, Dashboard, Messages, Ideas, and Profile pages.
 */
export function AuthenticatedNavbar({
  activeNav,
  onCreatePost,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
}: AuthenticatedNavbarProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { data: session, status } = useSession();

  const [localSearchQuery, setLocalSearchQuery] = useState(searchQuery ?? "");

  useEffect(() => {
    if (searchQuery !== undefined) {
      setLocalSearchQuery(searchQuery);
    }
  }, [searchQuery]);

  const currentSearchQuery =
    searchQuery !== undefined ? searchQuery : localSearchQuery;

  const handleSearchInput = (value: string) => {
    if (searchQuery === undefined) {
      setLocalSearchQuery(value);
    }
    onSearchChange?.(value);
  };

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = currentSearchQuery.trim();
    if (onSearchSubmit) {
      onSearchSubmit(currentSearchQuery);
      return;
    }
    router.push(
      trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : "/explore"
    );
  };

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activityItems, setActivityItems] = useState<DashboardActivityItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activityLoading, setActivityLoading] = useState(false);

  const avatarMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const isAuthenticated = status === "authenticated" && Boolean(session?.user?.id);
  const defaultPreviewUser = {
    username: "creator",
    displayName: "Creator",
    avatarUrl: null,
  };

  const activeUsername =
    (isAuthenticated && session?.user?.username) || defaultPreviewUser.username;
  const activeDisplayName =
    (isAuthenticated && (session?.user?.displayName || session?.user?.name)) ||
    defaultPreviewUser.displayName;
  const activeAvatarUrl = isAuthenticated
    ? session?.user?.avatarUrl ?? null
    : defaultPreviewUser.avatarUrl;
  const activeInitials = deriveInitials(activeDisplayName || activeUsername);

  const brandHref = "/explore";
  const currentActiveKey = resolveActiveKey(pathname, activeNav);

  const navLinks: NavDestination[] = [
    { key: "explore", label: "Explore", href: "/explore" },
    { key: "dashboard", label: "Dashboard", href: "/dashboard" },
    { key: "messages", label: "Messages", href: "/messages" },
  ];

  const fetchRecentActivity = useCallback(async () => {
    if (!isAuthenticated) {
      setActivityItems([]);
      setUnreadCount(0);
      return;
    }

    setActivityLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const payload = json?.data;
      if (!payload) return;

      const items: DashboardActivityItem[] = Array.isArray(payload.activity)
        ? payload.activity.filter(
            (item: DashboardActivityItem) =>
              item.category !== "post" && item.targetSection !== "posts"
          )
        : [];
      setActivityItems(items);
      const count =
        typeof payload.unreadNotificationsCount === "number"
          ? payload.unreadNotificationsCount
          : items.filter((item) => item.unread).length;
      setUnreadCount(count);
    } catch {
      // Ignore transient network errors in header polling
    } finally {
      setActivityLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchRecentActivity();
  }, [fetchRecentActivity]);

  useEffect(() => {
    if (notificationsOpen && isAuthenticated) {
      fetchRecentActivity();
    }
  }, [notificationsOpen, isAuthenticated, fetchRecentActivity]);

  useEffect(() => {
    const handleActivityRead = () => {
      setUnreadCount(0);
      setActivityItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    };
    window.addEventListener("creativespace:activity-read", handleActivityRead);
    return () => {
      window.removeEventListener("creativespace:activity-read", handleActivityRead);
    };
  }, []);

  const handleMarkAllRead = async () => {
    if (!isAuthenticated || unreadCount === 0) return;
    setUnreadCount(0);
    setActivityItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    window.dispatchEvent(new Event("creativespace:activity-read"));
    try {
      await fetch("/api/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_activity_read" }),
      });
    } catch {
      // Ignore error and keep optimistic UI clean
    }
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(target)) {
        setAvatarMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAvatarMenuOpen(false);
        setNotificationsOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Close menus whenever route path transitions
  useEffect(() => {
    setAvatarMenuOpen(false);
    setNotificationsOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    setAvatarMenuOpen(false);
    setMobileOpen(false);
    await signOut({ callbackUrl: "/" });
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-300 ${
        scrolled
          ? "bg-[#F6F3EB]/95 backdrop-blur-md border-b border-[#203B35]/15"
          : "bg-[#F6F3EB]/88 backdrop-blur-sm border-b border-[#203B35]/10"
      }`}
    >
      <div className="mx-auto flex h-[74px] max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-8 lg:px-12">
        {/* Left: Brand Wordmark → Explore */}
        <Link
          href={brandHref}
          className={`group inline-flex shrink-0 items-center rounded-lg py-1 ${FOCUS_RING}`}
          aria-label="CreativeSpace Explore"
        >
          <span className="transition-transform duration-300 group-hover:scale-[1.015]">
            <CreativeSpaceWordmark variant="dark" />
          </span>
        </Link>

        {/* Center: Primary Authenticated Links + Search (md+) */}
        <div className="hidden md:flex items-center gap-5 lg:gap-7 flex-1 justify-center px-4 min-w-0">
          <nav
            className="flex items-center gap-5 lg:gap-7 shrink-0"
            aria-label="Authenticated workspace navigation"
          >
            {navLinks.map((item) => {
              const isActive = currentActiveKey === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative py-1.5 text-[14px] font-medium transition-colors rounded-sm ${FOCUS_RING} ${
                    isActive
                      ? "text-[#203B35]"
                      : "text-[#282B2A]/75 hover:text-[#203B35]"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#203B35]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Search bar placed after Messages */}
          <form
            onSubmit={handleSearchFormSubmit}
            className="relative w-full max-w-[260px] lg:max-w-[340px]"
            role="search"
            aria-label="Search CreativeSpace"
          >
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#5D635F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={currentSearchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search projects, ideas, services..."
              aria-label="Search projects, ideas, services, tags, or creators"
              className={`w-full rounded-full border border-[#203B35]/18 bg-[#FAF8F3] pl-9 pr-8 py-1.5 text-[13px] text-[#203B35] placeholder:text-[#5D635F]/75 transition-all focus:border-[#203B35] focus:bg-white ${FOCUS_RING} [&::-webkit-search-cancel-button]:hidden`}
            />
            {currentSearchQuery && (
              <button
                type="button"
                onClick={() => handleSearchInput("")}
                aria-label="Clear search query"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-[#5D635F] hover:bg-[#203B35]/10 hover:text-[#203B35] transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </form>
        </div>

        {/* Right: Create Action, Notifications & User Dropdown */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {onCreatePost && (
            <button
              type="button"
              onClick={onCreatePost}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors shadow-sm ${FOCUS_RING}`}
            >
              <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span>New Post</span>
            </button>
          )}
          {/* Notifications Button + Recent Activity Popover */}
          <div ref={notificationsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((prev) => !prev);
                setAvatarMenuOpen(false);
              }}
              aria-label={
                unreadCount > 0
                  ? `Notifications (${unreadCount} unread)`
                  : "Notifications"
              }
              aria-expanded={notificationsOpen}
              aria-haspopup="dialog"
              className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:border-[#203B35]/35 hover:bg-[#EFECE2] transition-colors ${FOCUS_RING}`}
            >
              <Bell className="h-4 w-4 text-[#203B35]" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#E5A93C] px-1 font-mono text-[10px] font-bold text-[#162A26] ring-2 ring-[#FAF8F3]"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notificationsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16 }}
                  role="dialog"
                  aria-label="Recent activity notifications"
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] shadow-[0_20px_48px_-18px_rgba(32,59,53,0.22)] z-50 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#203B35]/10 bg-[#F6F3EB]/70">
                    <div className="flex items-center gap-2">
                      <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#203B35]">
                        Recent Activity
                      </span>
                      <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[10px] text-[#203B35]">
                        {activityItems.length}
                      </span>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                      >
                        <CheckCheck className="h-3 w-3" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-[360px] overflow-y-auto divide-y divide-[#203B35]/8">
                    {activityLoading && activityItems.length === 0 ? (
                      <div className="p-6 text-center text-[13px] text-[#5D635F]">
                        Loading recent activity...
                      </div>
                    ) : activityItems.length === 0 ? (
                      <div className="p-6 text-center">
                        <p className="text-[13px] font-medium text-[#203B35]">
                          No recent activity yet
                        </p>
                        <p className="mt-1 text-[12px] text-[#5D635F] leading-relaxed">
                          Booking requests, collaborations, and project updates will show up here.
                        </p>
                      </div>
                    ) : (
                      activityItems.slice(0, 12).map((item) => {
                        const { icon: Icon, bgClass } = getActivityIconMeta(item.category);
                        const targetTab =
                          item.targetSection === "posts"
                            ? "activity"
                            : item.targetSection;

                        return (
                          <Link
                            key={item.id}
                            href={`/dashboard?tab=${encodeURIComponent(targetTab)}`}
                            onClick={() => setNotificationsOpen(false)}
                            className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[#EFECE2]/65 ${
                              item.unread ? "bg-[#E5A93C]/[0.06]" : ""
                            }`}
                          >
                            <div
                              className={`relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${bgClass}`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {item.unread && (
                                <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[#E5A93C] ring-2 ring-[#FAF8F3]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="truncate font-serif text-[13.5px] text-[#203B35]">
                                  {item.title}
                                </p>
                                <span className="shrink-0 font-mono text-[10px] text-[#5D635F]">
                                  {item.timestamp}
                                </span>
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[#282B2A]/80">
                                {item.description}
                              </p>
                              <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#5D635F]">
                                <span className="font-medium text-[#203B35]">
                                  {item.actorName}
                                </span>
                                <span>·</span>
                                <span className="truncate">@{item.actorHandle}</span>
                              </div>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>

                  <div className="border-t border-[#203B35]/10 bg-[#F6F3EB]/70 px-4 py-2.5">
                    <Link
                      href="/dashboard?tab=activity"
                      onClick={() => setNotificationsOpen(false)}
                      className="flex items-center justify-between text-[12px] font-medium text-[#203B35] hover:underline underline-offset-2"
                    >
                      <span>View all recent activity</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Avatar Dropdown (md+) */}
          <div ref={avatarMenuRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => {
                setAvatarMenuOpen((prev) => !prev);
                setNotificationsOpen(false);
              }}
              aria-expanded={avatarMenuOpen}
              aria-haspopup="menu"
              aria-label={`Account menu for ${activeDisplayName}`}
              className={`inline-flex items-center gap-2 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] pl-1.5 pr-3 py-1 hover:border-[#203B35]/35 hover:bg-[#EFECE2]/60 transition-colors ${FOCUS_RING}`}
            >
              <FeedAvatar
                avatarUrl={activeAvatarUrl}
                initials={activeInitials}
                tone="#203B35"
                accent="#C8BDE0"
                name={activeDisplayName}
                size="sm"
              />
              <span className="hidden lg:inline max-w-[110px] truncate text-[13px] font-medium text-[#203B35]">
                @{activeUsername}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#5D635F] transition-transform duration-200 ${
                  avatarMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <AnimatePresence>
              {avatarMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16 }}
                  role="menu"
                  aria-label="User account options"
                  className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-2 shadow-[0_22px_50px_-18px_rgba(32,59,53,0.24)] z-50"
                >
                  <div className="px-3 py-2 border-b border-[#203B35]/10 mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13.5px] font-medium text-[#203B35] truncate">
                        {activeDisplayName}
                      </p>
                      {!isAuthenticated && (
                        <span className="shrink-0 rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#5D635F]">
                          Preview
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#5D635F] truncate">
                      @{activeUsername}
                    </p>
                  </div>

                  <Link
                    href={`/profile/${encodeURIComponent(activeUsername)}`}
                    role="menuitem"
                    onClick={() => setAvatarMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/85 hover:text-[#203B35] transition-colors ${FOCUS_RING}`}
                  >
                    <User className="h-4 w-4 text-[#5D635F]" />
                    <span>View My Profile</span>
                  </Link>

                  <Link
                    href={`/profile/${encodeURIComponent(activeUsername)}`}
                    role="menuitem"
                    onClick={() => setAvatarMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/85 hover:text-[#203B35] transition-colors ${FOCUS_RING}`}
                  >
                    <PencilLine className="h-4 w-4 text-[#5D635F]" />
                    <span>Edit Profile</span>
                  </Link>

                  <Link
                    href="/settings/profile"
                    role="menuitem"
                    onClick={() => setAvatarMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/85 hover:text-[#203B35] transition-colors ${FOCUS_RING}`}
                  >
                    <Settings className="h-4 w-4 text-[#5D635F]" />
                    <span>Account Settings</span>
                  </Link>

                  <div className="my-1.5 border-t border-[#203B35]/10" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#9F311D] hover:bg-[#9F311D]/8 transition-colors ${FOCUS_RING}`}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Drawer Trigger (< md) */}
          <button
            type="button"
            onClick={() => {
              setMobileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="authenticated-mobile-drawer"
            className={`md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2] transition-colors ${FOCUS_RING}`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer (< md) */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="authenticated-mobile-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden overflow-hidden border-t border-[#203B35]/10 bg-[#F6F3EB]"
          >
            <div className="px-4 sm:px-8 py-5 space-y-4">
              {/* Mobile Identity Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <FeedAvatar
                    avatarUrl={activeAvatarUrl}
                    initials={activeInitials}
                    tone="#203B35"
                    accent="#C8BDE0"
                    name={activeDisplayName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#203B35] truncate">
                      {activeDisplayName}
                    </p>
                    <p className="font-mono text-[11px] text-[#5D635F] truncate">
                      @{activeUsername}
                    </p>
                  </div>
                </div>
                {onCreatePost && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onCreatePost();
                    }}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-3.5 py-2 text-[12.5px] font-medium text-[#F6F3EB] ${FOCUS_RING}`}
                  >
                    <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
                    <span>New Post</span>
                  </button>
                )}
              </div>

              {/* Mobile Search */}
              <form
                onSubmit={(e) => {
                  handleSearchFormSubmit(e);
                  setMobileOpen(false);
                }}
                className="relative"
                role="search"
                aria-label="Mobile search CreativeSpace"
              >
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5D635F]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={currentSearchQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  placeholder="Search projects, ideas, services..."
                  aria-label="Search CreativeSpace"
                  className={`w-full rounded-full border border-[#203B35]/18 bg-[#FAF8F3] pl-10 pr-9 py-2 text-[13.5px] text-[#203B35] placeholder:text-[#5D635F]/75 focus:border-[#203B35] focus:bg-white ${FOCUS_RING} [&::-webkit-search-cancel-button]:hidden`}
                />
                {currentSearchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchInput("")}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[#5D635F] hover:bg-[#203B35]/10 hover:text-[#203B35]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {/* Primary Routes */}
              <nav aria-label="Mobile workspace links" className="grid grid-cols-3 gap-2">
                {navLinks.map((item) => {
                  const isActive = currentActiveKey === item.key;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={`rounded-xl border px-3.5 py-2.5 text-[13.5px] font-medium transition-colors ${FOCUS_RING} ${
                        isActive
                          ? "border-[#203B35] bg-[#203B35] text-[#F6F3EB]"
                          : "border-[#203B35]/12 bg-[#FAF8F3] text-[#282B2A] hover:border-[#203B35]/30"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              {/* Profile & Account Actions */}
              <div className="space-y-1 border-t border-[#203B35]/10 pt-3">
                <Link
                  href={`/profile/${encodeURIComponent(activeUsername)}`}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/75"
                >
                  <User className="h-4 w-4 text-[#5D635F]" />
                  <span>View My Profile</span>
                </Link>
                <Link
                  href={`/profile/${encodeURIComponent(activeUsername)}`}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/75"
                >
                  <PencilLine className="h-4 w-4 text-[#5D635F]" />
                  <span>Edit Profile</span>
                </Link>
                <Link
                  href="/settings/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#282B2A] hover:bg-[#EFECE2]/75"
                >
                  <Settings className="h-4 w-4 text-[#5D635F]" />
                  <span>Account Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium text-[#9F311D] hover:bg-[#9F311D]/8"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </header>
  );
}
