"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Plus,
  Sparkles,
  Users,
  Search,
  Filter,
  Briefcase,
  MessageSquare,
  AlertCircle,
  MoreVertical,
  LogOut,
  Send,
  RefreshCw,
  Camera,
  Film,
  Music,
  BookOpen,
  Box,
  Palette,
  Layers,
  ChevronDown,
  XCircle,
  ShieldAlert,
  Pencil,
} from "lucide-react";
import type { DashboardIdeaItem } from "@/data/mockDashboard";
import { CreateIdeaModal } from "@/components/ideas/CreateIdeaModal";
import { EditIdeaModal, EditIdeaData } from "@/components/ideas/EditIdeaModal";
import { JoinedIdeaCollaboratorModal } from "@/components/ideas/JoinedIdeaCollaboratorModal";
import { ReviewApplicationModal, ApplicationDetailData } from "@/components/ideas/ReviewApplicationModal";
import { PromoteContentModal } from "@/components/promotions/PromoteContentModal";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

import {
  openIdeaMessenger,
  openApplicationMessenger,
  openCentralizedMessenger,
} from "@/lib/centralizedMessaging";

interface IdeasCollaborationsSectionProps {
  ideas?: DashboardIdeaItem[];
  onAdvanceStage?: (ideaId: string) => void;
  onSelectIdea?: (idea: any) => void;
  onOpenIdeaChat?: (ideaId: string) => void;
}

// Visual category helpers matching CreativeSpace identity
function getCategoryVisual(category: string) {
  const cat = (category || "").toLowerCase();
  if (cat.includes("photo") || cat.includes("camera") || cat.includes("portrait")) {
    return {
      icon: Camera,
      gradient: "from-[#1B332E] via-[#203B35] to-[#162A26]",
      label: category || "Photography",
    };
  }
  if (cat.includes("film") || cat.includes("video") || cat.includes("cinema") || cat.includes("direct")) {
    return {
      icon: Film,
      gradient: "from-[#233530] via-[#1B2F2A] to-[#13221E]",
      label: category || "Filmmaking",
    };
  }
  if (cat.includes("music") || cat.includes("audio") || cat.includes("sound")) {
    return {
      icon: Music,
      gradient: "from-[#243438] via-[#1E2E32] to-[#152327]",
      label: category || "Music & Sound",
    };
  }
  if (cat.includes("writ") || cat.includes("story") || cat.includes("screenplay") || cat.includes("literat")) {
    return {
      icon: BookOpen,
      gradient: "from-[#283832] via-[#20312B] to-[#172520]",
      label: category || "Writing & Story",
    };
  }
  if (cat.includes("3d") || cat.includes("animat") || cat.includes("motion") || cat.includes("game")) {
    return {
      icon: Box,
      gradient: "from-[#2A332C] via-[#212B24] to-[#18211B]",
      label: category || "3D & Animation",
    };
  }
  return {
    icon: Palette,
    gradient: "from-[#203B35] via-[#1A312C] to-[#142622]",
    label: category || "Visual Arts",
  };
}

export function IdeasCollaborationsSection({
  ideas: initialMockIdeas = [],
  onSelectIdea,
  onOpenIdeaChat,
}: IdeasCollaborationsSectionProps) {
  // Navigation: My Ideas | Joined Ideas | Requests
  const [activeSection, setActiveSection] = useState<"my-ideas" | "joined-ideas" | "requests">("my-ideas");

  // Sub-filter for Requests: Related to my Ideas | My participation requests
  const [requestsDirection, setRequestsDirection] = useState<"related" | "participation">("related");
  const [requestsFilter, setRequestsFilter] = useState<"all" | "applications" | "pending" | "accepted" | "rejected">("all");

  // Search and status filters
  const [myIdeasFilter, setMyIdeasFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<EditIdeaData | null>(null);
  const [selectedJoinedIdea, setSelectedJoinedIdea] = useState<any | null>(null);
  const [reviewingApp, setReviewingApp] = useState<ApplicationDetailData | null>(null);
  const [promotingIdea, setPromotingIdea] = useState<any | null>(null);

  // Live state
  const [ownedIdeas, setOwnedIdeas] = useState<any[]>([]);
  const [joinedIdeas, setJoinedIdeas] = useState<any[]>([]);
  const [requestsData, setRequestsData] = useState<{
    relatedToMyIdeas: { applications: any[]; invitations: any[]; pendingCount: number };
    myParticipation: { applications: any[]; invitations: any[]; pendingCount: number };
  }>({
    relatedToMyIdeas: { applications: [], invitations: [], pendingCount: 0 },
    myParticipation: { applications: [], invitations: [], pendingCount: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [failedCoverKeys, setFailedCoverKeys] = useState<Record<string, boolean>>({});

  // Fetch real data on mount
  useEffect(() => {
    fetchDashboardIdeasData();
  }, []);

  const fetchDashboardIdeasData = async () => {
    setLoading(true);
    try {
      const [resMine, resParticipating, resRequests] = await Promise.all([
        fetch("/api/ideas?mine=true", { cache: "no-store" }),
        fetch("/api/ideas?participating=true", { cache: "no-store" }),
        fetch("/api/ideas/requests", { cache: "no-store" }),
      ]);

      if (resMine.ok) {
        const jsonMine = await resMine.json();
        if (jsonMine.data?.ideas) {
          setOwnedIdeas(jsonMine.data.ideas);
        }
      }

      if (resParticipating.ok) {
        const jsonPart = await resParticipating.json();
        if (jsonPart.data?.ideas) {
          setJoinedIdeas(jsonPart.data.ideas);
        }
      }

      if (resRequests.ok) {
        const jsonReq = await resRequests.json();
        if (jsonReq.data) {
          setRequestsData(jsonReq.data);
        }
      }
    } catch (err) {
      console.error("Failed to load dashboard ideas data:", err);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Quick fallback if DB has no ideas yet: convert mock ideas
  const displayedOwnedIdeas = useMemo(() => {
    if (ownedIdeas.length > 0) return ownedIdeas;
    return initialMockIdeas
      .filter((i) => i.role === "Owner")
      .map((i) => ({
        id: i.id,
        title: i.title,
        description: i.spark,
        category: i.discipline,
        status: i.stage === "Completed" ? "Completed" : "InProgress",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        roles: (i.openRolesNeeded || ["Visual Designer"]).map((r, idx) => ({
          id: `role-${idx}`,
          title: r,
          quantityNeeded: 1,
          acceptedCount: 0,
          compensationType: "Negotiable",
          compensationAmount: null,
          compensationCurrency: "NPR",
          compensationRateType: "PerPerson",
          skills: [],
        })),
        pendingApplicationsCount: 1,
        totalRolesNeeded: 2,
        totalParticipantsCount: i.collaborators.length,
        participants: i.collaborators.map((c, idx) => ({
          id: `p-${idx}`,
          userId: `u-${idx}`,
          roleId: `role-${idx}`,
          roleTitle: c.role,
          joinedAt: new Date().toISOString(),
          user: {
            id: `u-${idx}`,
            username: c.username,
            displayName: c.name,
            avatarUrl: null,
          },
        })),
      }));
  }, [ownedIdeas, initialMockIdeas]);

  const displayedJoinedIdeas = useMemo(() => {
    if (joinedIdeas.length > 0) return joinedIdeas;
    return initialMockIdeas
      .filter((i) => i.role === "Collaborator")
      .map((i) => ({
        id: i.id,
        title: i.title,
        description: i.spark,
        category: i.discipline,
        status: "InProgress",
        createdAt: new Date().toISOString(),
        owner: {
          id: `owner-${i.leadUsername}`,
          username: i.leadUsername,
          displayName: i.leadName,
          avatarUrl: null,
        },
        myParticipation: {
          roleId: "role-assigned",
          roleTitle: "Co-Creator",
          responsibilities: "Collaborative contribution & feedback",
          compensationType: "Negotiable",
          joinedAt: new Date().toISOString(),
        },
        participants: i.collaborators.map((c, idx) => ({
          id: `p-${idx}`,
          userId: `u-${idx}`,
          roleId: `role-${idx}`,
          roleTitle: c.role,
          joinedAt: new Date().toISOString(),
          user: {
            id: `u-${idx}`,
            username: c.username,
            displayName: c.name,
            avatarUrl: null,
          },
        })),
        roles: [
          {
            id: "role-1",
            title: "Sound Designer",
            quantityNeeded: 1,
            acceptedCount: 1,
            compensationType: "Negotiable",
          },
        ],
      }));
  }, [joinedIdeas, initialMockIdeas]);

  // Filtered Owned Ideas
  const filteredOwnedIdeas = useMemo(() => {
    return displayedOwnedIdeas.filter((idea) => {
      const matchesSearch =
        idea.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        idea.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        myIdeasFilter === "All" ||
        idea.status.toLowerCase() === myIdeasFilter.toLowerCase().replace(" ", "");
      return matchesSearch && matchesStatus;
    });
  }, [displayedOwnedIdeas, searchQuery, myIdeasFilter]);

  // Filtered Joined Ideas
  const filteredJoinedIdeas = useMemo(() => {
    return displayedJoinedIdeas.filter((idea) => {
      return (
        idea.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        idea.category.toLowerCase().includes(searchQuery.toLowerCase())
      );
    });
  }, [displayedJoinedIdeas, searchQuery]);

  // Calculate pending counts for badges
  const totalPendingRequests =
    requestsData.relatedToMyIdeas.pendingCount +
    requestsData.myParticipation.pendingCount;

  // Handlers
  const handleOpenStartIdea = () => {
    setCreateModalOpen(true);
  };

  const handleIdeaCreated = (newIdea: any) => {
    setOwnedIdeas((prev) => [newIdea, ...prev]);
    showToast(`Idea '${newIdea.title}' created successfully.`);
    fetchDashboardIdeasData();
  };

  const handleLeaveSuccess = (ideaId: string) => {
    setJoinedIdeas((prev) => prev.filter((i) => i.id !== ideaId));
    showToast("You have left the collaboration.");
    fetchDashboardIdeasData();
  };

  const handleApplicationDecisionSuccess = (appId: string, action: "accept" | "reject") => {
    showToast(`Application has been ${action === "accept" ? "accepted" : "declined"}.`);
    fetchDashboardIdeasData();
  };

  const handleAcceptInvitation = async (ideaId: string, invitationId: string) => {
    try {
      const res = await fetch(`/api/ideas/${ideaId}/invitations/${invitationId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept" }),
      });
      if (res.ok) {
        showToast("Invitation accepted! You have joined the collaboration.");
        fetchDashboardIdeasData();
      }
    } catch (err) {
      console.error("Failed to accept invitation:", err);
    }
  };

  const handleDeclineInvitation = async (ideaId: string, invitationId: string) => {
    try {
      const res = await fetch(`/api/ideas/${ideaId}/invitations/${invitationId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decline" }),
      });
      if (res.ok) {
        showToast("Invitation declined.");
        fetchDashboardIdeasData();
      }
    } catch (err) {
      console.error("Failed to decline invitation:", err);
    }
  };

  const handleWithdrawInvitation = async (ideaId: string, invitationId: string) => {
    try {
      const res = await fetch(`/api/ideas/${ideaId}/invitations/${invitationId}/withdraw`, {
        method: "POST",
      });
      if (res.ok) {
        showToast("Invitation withdrawn.");
        fetchDashboardIdeasData();
      }
    } catch (err) {
      console.error("Failed to withdraw invitation:", err);
    }
  };

  const handleWithdrawApplication = async (ideaId: string, applicationId: string) => {
    try {
      const res = await fetch(`/api/ideas/${ideaId}/applications/${applicationId}/withdraw`, {
        method: "POST",
      });
      if (res.ok) {
        showToast("Application withdrawn.");
        fetchDashboardIdeasData();
      }
    } catch (err) {
      console.error("Failed to withdraw application:", err);
    }
  };

  return (
    <section id="ideas" aria-label="Ideas & Collaborations" className="space-y-6">
      {/* Toast feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[160] rounded-2xl bg-[#203B35] px-4 py-3 text-xs font-medium text-[#FAF8F3] shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <Sparkles className="h-4 w-4 text-[#E5A93C]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#203B35]/10 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-2xl font-normal tracking-tight text-[#203B35]">
              Ideas & Collaborations
            </h2>
            <span className="inline-flex items-center rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#203B35]">
              {displayedOwnedIdeas.length + displayedJoinedIdeas.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-[13px] text-[#5D635F]">
            Manage creative concepts, team participation, roles, and collaboration requests across CreativeSpace.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenStartIdea}
          className="inline-flex shrink-0 whitespace-nowrap items-center gap-2 self-start sm:self-auto rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Start an Idea</span>
        </button>
      </div>

      {/* Primary Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#203B35]/08 pb-1">
        <div className="flex items-center gap-2">
          {/* Tab 1: My Ideas */}
          <button
            type="button"
            onClick={() => setActiveSection("my-ideas")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
              activeSection === "my-ideas"
                ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2]"
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-[#E5A93C]" />
            <span>My Ideas</span>
            <span className="font-mono text-[10.5px] bg-black/10 px-1.5 py-0.2 rounded-full">
              {displayedOwnedIdeas.length}
            </span>
          </button>

          {/* Tab 2: Joined Ideas */}
          <button
            type="button"
            onClick={() => setActiveSection("joined-ideas")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
              activeSection === "joined-ideas"
                ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Joined Ideas</span>
            <span className="font-mono text-[10.5px] bg-black/10 px-1.5 py-0.2 rounded-full">
              {displayedJoinedIdeas.length}
            </span>
          </button>

          {/* Tab 3: Requests */}
          <button
            type="button"
            onClick={() => setActiveSection("requests")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all relative ${
              activeSection === "requests"
                ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2]"
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Requests</span>
            {totalPendingRequests > 0 && (
              <span className="flex h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            )}
            <span className="font-mono text-[10.5px] bg-black/10 px-1.5 py-0.2 rounded-full">
              {requestsData.relatedToMyIdeas.applications.length +
                requestsData.myParticipation.applications.length +
                requestsData.relatedToMyIdeas.invitations.length +
                requestsData.myParticipation.invitations.length}
            </span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5D635F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ideas..."
            className="w-full rounded-full border border-[#203B35]/15 bg-white py-1.5 pl-8 pr-3 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
          />
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 1: MY IDEAS (OWNER MANAGEMENT)                         */}
      {/* ============================================================== */}
      {activeSection === "my-ideas" && (
        <div className="space-y-4">
          {/* Status filter bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {["All", "Draft", "Recruiting", "In Progress", "Completed", "Archived"].map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setMyIdeasFilter(st)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    myIdeasFilter === st
                      ? "bg-[#203B35] text-[#FAF8F3]"
                      : "bg-[#EFECE2]/60 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>

          {/* Ideas Grid */}
          {filteredOwnedIdeas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#FAF8F3] p-10 text-center space-y-3">
              <Sparkles className="h-8 w-8 text-[#203B35]/30 mx-auto" />
              <h3 className="font-serif text-base font-medium text-[#203B35]">
                No ideas found
              </h3>
              <p className="text-xs text-[#5D635F] max-w-sm mx-auto">
                {searchQuery || myIdeasFilter !== "All"
                  ? "Try adjusting your search query or status filter."
                  : "Start an Idea to publish creative concepts, define roles, and recruit collaborators."}
              </p>
              <button
                type="button"
                onClick={handleOpenStartIdea}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Start Your First Idea</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredOwnedIdeas.map((idea) => {
                const visual = getCategoryVisual(idea.category);
                const VisualIcon = visual.icon;
                const totalNeeded = (idea.roles || []).reduce(
                  (a: number, b: any) => a + (b.quantityNeeded || 1),
                  0
                );
                const totalAccepted = (idea.roles || []).reduce(
                  (a: number, b: any) => a + (b.acceptedCount || 0),
                  0
                );
                const openCount = Math.max(0, totalNeeded - totalAccepted);
                const isDraft = idea.status === "Draft";
                const isInProgress = idea.status === "InProgress";
                const isRecruiting = idea.status === "Recruiting";
                const isCompleted = idea.status === "Completed";
                const hasPendingApps = (idea.pendingApplicationsCount || 0) > 0;

                return (
                  <div
                    key={idea.id}
                    className="group flex flex-col justify-between rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] overflow-hidden shadow-sm hover:border-[#203B35]/25 hover:shadow-md transition-all duration-200"
                  >
                    {/* Top Cover / Visual Placeholder */}
                    {(() => {
                      const coverSrc =
                        typeof (idea.coverImage || idea.coverUrl) === "string"
                          ? (idea.coverImage || idea.coverUrl).trim()
                          : "";
                      const coverKey = `${idea.id}:${coverSrc}`;
                      const showCover = Boolean(coverSrc) && !failedCoverKeys[coverKey];
                      return (
                    <div className="relative h-36 w-full shrink-0 overflow-hidden bg-[#1E2E2A]">
                      {showCover ? (
                        <img
                          key={coverSrc}
                          src={coverSrc}
                          alt={idea.title}
                          className="block h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          onError={() =>
                            setFailedCoverKeys((prev) => ({ ...prev, [coverKey]: true }))
                          }
                        />
                      ) : (
                        <div
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${visual.gradient} text-[#FAF8F3]/60 relative`}
                        >
                          <VisualIcon className="h-10 w-10 opacity-30" />
                          <span className="absolute bottom-2 left-3 font-mono text-[10px] uppercase tracking-wider text-[#FAF8F3]/70 bg-black/20 px-2 py-0.5 rounded-full">
                            {visual.label}
                          </span>
                        </div>
                      )}

                      {/* Status Badges Overlay */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm ${
                            isDraft
                              ? "bg-stone-800/80 text-stone-100"
                              : isRecruiting
                              ? "bg-[#4E9F76]/90 text-white"
                              : isInProgress
                              ? "bg-[#E5A93C]/90 text-[#203B35]"
                              : isCompleted
                              ? "bg-[#203B35]/90 text-white"
                              : "bg-black/60 text-white"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          <span>{idea.status}</span>
                        </span>

                        {hasPendingApps && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-sm animate-pulse">
                            <span>{idea.pendingApplicationsCount} new request{idea.pendingApplicationsCount > 1 ? "s" : ""}</span>
                          </span>
                        )}
                      </div>
                    </div>
                      );
                    })()}

                    {/* Content Section */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                            {idea.category}
                          </span>
                          <span className="font-mono text-[10px] text-[#5D635F] flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>Updated {new Date(idea.updatedAt || idea.createdAt).toLocaleDateString()}</span>
                          </span>
                        </div>

                        <h3 className="font-serif text-lg font-medium text-[#203B35] leading-snug group-hover:text-[#162A26] transition-colors line-clamp-2">
                          {idea.title}
                        </h3>

                        <p className="text-xs text-[#282B2A]/85 line-clamp-2 leading-relaxed">
                          {idea.description}
                        </p>
                      </div>

                      {/* Management Indicators Bar */}
                      <div className="rounded-xl border border-[#203B35]/08 bg-[#EFECE2]/50 p-3 space-y-1.5 text-xs">
                        {/* Status-specific editorial summary */}
                        <div className="flex items-center justify-between font-medium text-[#203B35]">
                          {isInProgress ? (
                            <span>
                              {openCount === 0
                                ? `${totalAccepted || idea.totalParticipantsCount || 0} collaborators · All roles filled`
                                : `${totalAccepted || idea.totalParticipantsCount || 0} collaborators · ${openCount} role${openCount > 1 ? "s" : ""} open`}
                            </span>
                          ) : isRecruiting ? (
                            <span>
                              {openCount} open role{openCount > 1 ? "s" : ""} · Seeking collaborators
                            </span>
                          ) : isDraft ? (
                            <span className="text-[#5D635F] italic">
                              Private draft · Not discoverable publicly
                            </span>
                          ) : isCompleted ? (
                            <span>
                              {totalAccepted || idea.totalParticipantsCount || 0} contributors · Collaboration achieved
                            </span>
                          ) : (
                            <span>Archived idea</span>
                          )}

                          <span className="font-mono text-[11px] text-[#5D635F]">
                            {idea.roles?.length || 0} roles
                          </span>
                        </div>

                        {/* Roles pills preview */}
                        {idea.roles && idea.roles.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {idea.roles.slice(0, 3).map((r: any, idx: number) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 rounded-md bg-white border border-[#203B35]/08 px-2 py-0.5 text-[10.5px] text-[#203B35]"
                              >
                                <span>{r.title}</span>
                                {r.compensationType === "Fixed" && r.compensationAmount && !isInProgress && (
                                  <span className="font-mono text-[9.5px] text-[#5D635F]">
                                    (NPR {Number(r.compensationAmount).toLocaleString()})
                                  </span>
                                )}
                              </span>
                            ))}
                            {idea.roles.length > 3 && (
                              <span className="text-[10px] text-[#5D635F] self-center">
                                +{idea.roles.length - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bottom Action Controls */}
                      <div className="pt-2 border-t border-[#203B35]/08 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIdea({
                              ...idea,
                              participants: idea.participants || [],
                              pendingApplicationsCount: idea.pendingApplicationsCount || 0,
                              roles: idea.roles || [],
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          {UUID_REGEX.test(idea.id) && (
                            <button
                              type="button"
                              onClick={() => setPromotingIdea(idea)}
                              title="Optional: Promote idea to attract collaborators via Khalti"
                              className="inline-flex items-center gap-1 rounded-full border border-[#9DB5A5]/60 bg-[#9DB5A5]/20 px-3 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#203B35] hover:text-[#FAF8F3] transition-colors"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>Promote</span>
                            </button>
                          )}
                          {(totalAccepted > 0 || isInProgress) && (
                            <button
                              type="button"
                              onClick={() => openIdeaMessenger(idea.id, idea.title)}
                              title="Open Team Space Discussion"
                              className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                            >
                              <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                              <span>Team Chat</span>
                            </button>
                          )}

                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 2: JOINED IDEAS (COLLABORATOR VIEW)                    */}
      {/* ============================================================== */}
      {activeSection === "joined-ideas" && (
        <div className="space-y-4">
          {filteredJoinedIdeas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#FAF8F3] p-10 text-center space-y-3">
              <Users className="h-8 w-8 text-[#203B35]/30 mx-auto" />
              <h3 className="font-serif text-base font-medium text-[#203B35]">
                No joined collaborations yet
              </h3>
              <p className="text-xs text-[#5D635F] max-w-sm mx-auto">
                Explore open ideas across CreativeSpace and apply to collaborator roles to join other creators' journeys.
              </p>
              <Link
                href="/discover"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
              >
                <span>Discover Open Ideas</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredJoinedIdeas.map((idea) => {
                const visual = getCategoryVisual(idea.category);
                const VisualIcon = visual.icon;

                return (
                  <div
                    key={idea.id}
                    className="group flex flex-col justify-between rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] overflow-hidden shadow-sm hover:border-[#203B35]/25 hover:shadow-md transition-all duration-200"
                  >
                    {/* Top Cover / Placeholder */}
                    {(() => {
                      const coverSrc =
                        typeof (idea.coverImage || idea.coverUrl) === "string"
                          ? (idea.coverImage || idea.coverUrl).trim()
                          : "";
                      const coverKey = `${idea.id}:${coverSrc}`;
                      const showCover = Boolean(coverSrc) && !failedCoverKeys[coverKey];
                      return (
                    <div className="relative h-36 w-full shrink-0 overflow-hidden bg-[#1E2E2A]">
                      {showCover ? (
                        <img
                          key={coverSrc}
                          src={coverSrc}
                          alt={idea.title}
                          className="block h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          onError={() =>
                            setFailedCoverKeys((prev) => ({ ...prev, [coverKey]: true }))
                          }
                        />
                      ) : (
                        <div
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${visual.gradient} text-[#FAF8F3]/60 relative`}
                        >
                          <VisualIcon className="h-10 w-10 opacity-30" />
                          <span className="absolute bottom-2 left-3 font-mono text-[10px] uppercase tracking-wider text-[#FAF8F3]/70 bg-black/20 px-2 py-0.5 rounded-full">
                            {visual.label}
                          </span>
                        </div>
                      )}

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35]/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-sm">
                          <Users className="h-3 w-3 text-[#E5A93C]" />
                          <span>Collaborator</span>
                        </span>
                        <span className="font-mono text-[10.5px] font-medium text-white bg-black/40 backdrop-blur-sm px-2 py-0.5 rounded-full">
                          {idea.status}
                        </span>
                      </div>
                    </div>
                      );
                    })()}

                    {/* Content Section */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                            {idea.category}
                          </span>
                          <span className="text-xs text-[#5D635F]">
                            Led by{" "}
                            <span className="font-semibold text-[#203B35]">
                              @{idea.owner?.username || "creator"}
                            </span>
                          </span>
                        </div>

                        <h3 className="font-serif text-lg font-medium text-[#203B35] leading-snug group-hover:text-[#162A26] transition-colors line-clamp-2">
                          {idea.title}
                        </h3>

                        <p className="text-xs text-[#282B2A]/85 line-clamp-2 leading-relaxed">
                          {idea.description}
                        </p>
                      </div>

                      {/* Assigned Role & Team Indicator */}
                      <div className="rounded-xl border border-[#203B35]/08 bg-[#EFECE2]/50 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[#5D635F]">Your Assigned Role:</span>
                          <span className="font-semibold text-[#203B35]">
                            {idea.myParticipation?.roleTitle || "Accepted Collaborator"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[#5D635F] text-[11.5px] pt-1 border-t border-[#203B35]/08">
                          <span>Creative Team:</span>
                          <span className="font-mono text-[#203B35] font-medium">
                            {(idea.participants?.length || 0) + 1} creators
                          </span>
                        </div>
                      </div>

                      {/* Bottom Actions */}
                      <div className="pt-2 border-t border-[#203B35]/08 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedJoinedIdea(idea)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
                        >
                          <span>View Collaboration</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            openIdeaMessenger(idea.id, idea.title);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                          <span>Group Chat</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 3: REQUESTS (DIRECTIONAL MANAGEMENT)                   */}
      {/* ============================================================== */}
      {activeSection === "requests" && (
        <div className="space-y-5">
          {/* Directional Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRequestsDirection("related")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  requestsDirection === "related"
                    ? "bg-[#203B35] text-[#FAF8F3]"
                    : "bg-[#EFECE2] text-[#203B35]/80 hover:bg-[#EFECE2]/90"
                }`}
              >
                <span>Requests Related to My Ideas</span>
                {requestsData.relatedToMyIdeas.pendingCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] text-white">
                    {requestsData.relatedToMyIdeas.pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRequestsDirection("participation")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  requestsDirection === "participation"
                    ? "bg-[#203B35] text-[#FAF8F3]"
                    : "bg-[#EFECE2] text-[#203B35]/80 hover:bg-[#EFECE2]/90"
                }`}
              >
                <span>My Participation Requests</span>
                {requestsData.myParticipation.pendingCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] text-white">
                    {requestsData.myParticipation.pendingCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={fetchDashboardIdeasData}
              className="inline-flex items-center gap-1 self-start sm:self-auto text-xs text-[#5D635F] hover:text-[#203B35]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Requests</span>
            </button>
          </div>

          {/* Sub-Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "applications", label: "Applications" },
                { id: "pending", label: "Pending" },
                { id: "accepted", label: "Accepted" },
                { id: "rejected", label: "Declined / Rejected" },
              ] as const
            ).map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => setRequestsFilter(fl.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  requestsFilter === fl.id
                    ? "bg-[#203B35] text-[#FAF8F3]"
                    : "bg-[#EFECE2]/60 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35]"
                }`}
              >
                {fl.label}
              </button>
            ))}
          </div>

          {/* Active Direction Content */}
          {requestsDirection === "related" ? (
            /* ================= DIRECTION 1: RELATED TO MY IDEAS ================= */
            <div className="space-y-3">
              {(() => {
                const apps = requestsData.relatedToMyIdeas.applications || [];
                const invs = requestsData.relatedToMyIdeas.invitations || [];

                let combined = [
                  ...apps.map((a) => ({ ...a, requestKind: "application" })),
                  ...invs.map((i) => ({ ...i, requestKind: "invitation" })),
                ];

                if (requestsFilter === "applications") {
                  combined = combined.filter((c) => c.requestKind === "application");
                } else if (requestsFilter === "pending") {
                  combined = combined.filter((c) => c.status === "Pending");
                } else if (requestsFilter === "accepted") {
                  combined = combined.filter((c) => c.status === "Accepted");
                } else if (requestsFilter === "rejected") {
                  combined = combined.filter(
                    (c) =>
                      c.status === "Rejected" ||
                      c.status === "Declined" ||
                      c.status === "Canceled" ||
                      c.status === "Withdrawn"
                  );
                }

                if (combined.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-10 text-center space-y-2">
                      <Briefcase className="h-7 w-7 text-[#203B35]/30 mx-auto" />
                      <p className="text-xs font-semibold text-[#203B35]">
                        No requests found for your Ideas
                      </p>
                      <p className="text-[11px] text-[#5D635F]">
                        Applications from creators who want to join your ideas and invitations you send will appear here.
                      </p>
                    </div>
                  );
                }

                return combined.map((req) => {
                  const isApp = req.requestKind === "application";
                  const isPending = req.status === "Pending";

                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-[#203B35]/12 bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm hover:border-[#203B35]/25 transition-all"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="shrink-0 mt-0.5">
                          {isApp ? (
                            req.applicant?.avatarUrl ? (
                              <img
                                src={req.applicant.avatarUrl}
                                alt={req.applicant.displayName}
                                className="h-10 w-10 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#203B35] font-bold text-xs text-[#FAF8F3]">
                                {req.applicant?.displayName?.[0] || "A"}
                              </div>
                            )
                          ) : req.invitee?.avatarUrl ? (
                            <img
                              src={req.invitee.avatarUrl}
                              alt={req.invitee.displayName}
                              className="h-10 w-10 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5A93C] font-bold text-xs text-[#203B35]">
                              {req.invitee?.displayName?.[0] || "I"}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full ${
                                isApp
                                  ? "bg-[#203B35] text-[#FAF8F3]"
                                  : "bg-[#9DB5A5]/30 text-[#203B35]"
                              }`}
                            >
                              {isApp ? "Application Received" : "Invitation Sent"}
                            </span>

                            <span className="font-semibold text-xs text-[#203B35]">
                              {isApp
                                ? req.applicant?.displayName || req.applicant?.username
                                : `Invited @${req.invitee?.username || "creator"}`}
                            </span>

                            <span className="text-[11px] text-[#5D635F]">
                              for <strong className="text-[#203B35]">{req.role?.title}</strong>
                            </span>
                          </div>

                          <p className="text-xs text-[#5D635F]">
                            Target Idea:{" "}
                            <strong className="text-[#203B35]">{req.idea?.title}</strong>
                          </p>

                          {isApp && req.message && (
                            <p className="text-xs text-[#282B2A]/80 line-clamp-1 italic bg-[#FAF8F3] px-2.5 py-1 rounded-md border border-[#203B35]/06">
                              "{req.message}"
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#5D635F]">
                            <span>
                              Compensation:{" "}
                              <strong className="text-[#203B35]">
                                {req.proposedAmount
                                  ? `NPR ${Number(req.proposedAmount).toLocaleString()}`
                                  : req.role?.compensationType === "Fixed" &&
                                    req.role?.compensationAmount
                                  ? `NPR ${Number(req.role.compensationAmount).toLocaleString()}`
                                  : req.role?.compensationType || "Negotiable"}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>Submitted {new Date(req.createdAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                        <span
                          className={`font-mono text-[10.5px] font-semibold px-2.5 py-1 rounded-full ${
                            req.status === "Pending"
                              ? "bg-amber-100 text-amber-800"
                              : req.status === "Accepted"
                              ? "bg-[#4E9F76]/20 text-[#203B35]"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {req.status}
                        </span>

                        {isApp && (
                          <button
                            type="button"
                            onClick={() =>
                              openApplicationMessenger(
                                req.ideaId || req.idea?.id || "",
                                req.id,
                                req.applicant?.displayName || req.applicant?.username,
                                req.role?.title,
                                req.message
                              )
                            }
                            title="Message Applicant"
                            className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                            <span className="hidden sm:inline">Message</span>
                          </button>
                        )}

                        {isApp && isPending && (
                          <button
                            type="button"
                            onClick={() => setReviewingApp(req)}
                            className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                          >
                            Review & Negotiate
                          </button>
                        )}

                        {!isApp && isPending && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawInvitation(req.ideaId, req.id)}
                            className="rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Withdraw Invitation
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            /* ================= DIRECTION 2: MY PARTICIPATION REQUESTS ================= */
            <div className="space-y-3">
              {(() => {
                const apps = requestsData.myParticipation.applications || [];
                const invs = requestsData.myParticipation.invitations || [];

                let combined = [
                  ...apps.map((a) => ({ ...a, requestKind: "application" })),
                  ...invs.map((i) => ({ ...i, requestKind: "invitation" })),
                ];

                if (requestsFilter === "applications") {
                  combined = combined.filter((c) => c.requestKind === "application");
                } else if (requestsFilter === "pending") {
                  combined = combined.filter((c) => c.status === "Pending");
                } else if (requestsFilter === "accepted") {
                  combined = combined.filter((c) => c.status === "Accepted");
                } else if (requestsFilter === "rejected") {
                  combined = combined.filter(
                    (c) =>
                      c.status === "Rejected" ||
                      c.status === "Declined" ||
                      c.status === "Canceled" ||
                      c.status === "Withdrawn"
                  );
                }

                if (combined.length === 0) {
                  return (
                    <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-white p-10 text-center space-y-2">
                      <Briefcase className="h-7 w-7 text-[#203B35]/30 mx-auto" />
                      <p className="text-xs font-semibold text-[#203B35]">
                        No participation requests recorded
                      </p>
                      <p className="text-[11px] text-[#5D635F]">
                        Invitations you receive from other idea owners and applications you submit will be tracked here.
                      </p>
                    </div>
                  );
                }

                return combined.map((req) => {
                  const isInv = req.requestKind === "invitation";
                  const isPending = req.status === "Pending";

                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-[#203B35]/12 bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm hover:border-[#203B35]/25 transition-all"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full ${
                              isInv
                                ? "bg-[#E5A93C]/20 text-[#203B35]"
                                : "bg-[#203B35]/10 text-[#203B35]"
                            }`}
                          >
                            {isInv ? "Invitation Received" : "Application Submitted"}
                          </span>

                          <span className="font-semibold text-xs text-[#203B35]">
                            {req.idea?.title}
                          </span>

                          <span className="text-[11px] text-[#5D635F]">
                            (Role: <strong className="text-[#203B35]">{req.role?.title}</strong>)
                          </span>
                        </div>

                        <p className="text-xs text-[#5D635F]">
                          Idea Owner:{" "}
                          <strong className="text-[#203B35]">
                            @{req.idea?.owner?.username || "owner"}
                          </strong>
                        </p>

                        {req.message && (
                          <p className="text-xs text-[#282B2A]/80 line-clamp-1 italic bg-[#FAF8F3] px-2.5 py-1 rounded-md border border-[#203B35]/06">
                            "{req.message}"
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#5D635F]">
                          <span>
                            Terms:{" "}
                            <strong className="text-[#203B35]">
                              {req.proposedAmount
                                ? `NPR ${Number(req.proposedAmount).toLocaleString()}`
                                : req.role?.compensationType === "Fixed" &&
                                  req.role?.compensationAmount
                                ? `NPR ${Number(req.role.compensationAmount).toLocaleString()}`
                                : req.role?.compensationType || "Negotiable"}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>Date: {new Date(req.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                        <span
                          className={`font-mono text-[10.5px] font-semibold px-2.5 py-1 rounded-full ${
                            req.status === "Pending"
                              ? "bg-amber-100 text-amber-800"
                              : req.status === "Accepted"
                              ? "bg-[#4E9F76]/20 text-[#203B35]"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {req.status}
                        </span>

                        {isInv && isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAcceptInvitation(req.ideaId, req.id)}
                              className="rounded-full bg-[#203B35] px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeclineInvitation(req.ideaId, req.id)}
                              className="rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Decline
                            </button>
                          </>
                        )}

                        {!isInv && (
                          <button
                            type="button"
                            onClick={() =>
                              openApplicationMessenger(
                                req.ideaId || req.idea?.id || "",
                                req.id,
                                req.idea?.owner?.displayName || req.idea?.owner?.username || "Idea Owner",
                                req.role?.title,
                                req.message
                              )
                            }
                            title="Message Idea Owner"
                            className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-[#E5A93C]" />
                            <span className="hidden sm:inline">Message Owner</span>
                          </button>
                        )}

                        {!isInv && isPending && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawApplication(req.ideaId, req.id)}
                            className="rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* PORTALED MODALS                                                */}
      {/* ============================================================== */}

      {/* Multi-step Create Idea Modal */}
      <CreateIdeaModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleIdeaCreated}
      />

      {/* Owner Edit Idea Modal */}
      <EditIdeaModal
        idea={editingIdea}
        isOpen={!!editingIdea}
        onClose={() => setEditingIdea(null)}
        onRequestsUpdated={() => {
          fetchDashboardIdeasData();
        }}
        onUpdateIdea={(updated) => {
          setEditingIdea(updated);
          setFailedCoverKeys((prev) => {
            const next = { ...prev };
            for (const key of Object.keys(next)) {
              if (key.startsWith(`${updated.id}:`)) {
                delete next[key];
              }
            }
            return next;
          });
          setOwnedIdeas((prev) =>
            prev.map((i) =>
              i.id === updated.id
                ? {
                    ...i,
                    ...updated,
                    coverImage: updated.coverImage ?? null,
                  }
                : i
            )
          );
        }}
      />

      {/* Joined Idea Collaborator Modal */}
      <JoinedIdeaCollaboratorModal
        idea={selectedJoinedIdea}
        isOpen={!!selectedJoinedIdea}
        onClose={() => setSelectedJoinedIdea(null)}
        onLeaveSuccess={handleLeaveSuccess}
        onOpenChat={(ideaId) => {
          openIdeaMessenger(ideaId, selectedJoinedIdea?.title);
        }}
      />

      {/* Structured Application Review & Negotiation Modal */}
      <ReviewApplicationModal
        application={reviewingApp}
        isOpen={!!reviewingApp}
        onClose={() => setReviewingApp(null)}
        onDecisionSuccess={handleApplicationDecisionSuccess}
        onCounterSuccess={(appId, newProposal) => {
          showToast("Counteroffer delivered to applicant.");
          fetchDashboardIdeasData();
        }}
        onOpenChat={(userId, username) => {
          if (reviewingApp) {
            openApplicationMessenger(
              reviewingApp.ideaId || "",
              reviewingApp.id,
              reviewingApp.applicant.displayName || username,
              reviewingApp.role.title,
              reviewingApp.message
            );
          } else {
            openCentralizedMessenger({ sourceType: "application", recordId: userId });
          }
        }}
      />

      {promotingIdea && (
        <PromoteContentModal
          isOpen={Boolean(promotingIdea)}
          onClose={() => setPromotingIdea(null)}
          targetType="Idea"
          targetId={promotingIdea.id}
          targetTitle={promotingIdea.title}
          isEligible={
            promotingIdea.status !== "Draft" && promotingIdea.status !== "Archived"
          }
          eligibilityWarning="Publish or set this idea to Recruiting before promoting it to collaborators."
        />
      )}
    </section>
  );
}
