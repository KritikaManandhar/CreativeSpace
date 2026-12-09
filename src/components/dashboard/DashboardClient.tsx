"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MotionConfig, motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Feather,
  Layers,
  Lightbulb,
  X,
} from "lucide-react";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { WelcomeOverviewSection } from "./WelcomeOverviewSection";
import { MyProjectsSection } from "./MyProjectsSection";
import { MyServicesSection } from "./MyServicesSection";
import { BookingsSection } from "./BookingsSection";
import { MyPostsSection } from "./MyPostsSection";
import { AddPostVersionModal } from "./AddPostVersionModal";
import { IdeasCollaborationsSection } from "./IdeasCollaborationsSection";
import { RecentActivitySection } from "./RecentActivitySection";
import {
  CreateProjectModal,
  PublishPostModal,
  CreateServiceModal,
  BookingDetailModal,
  type PendingProjectUploads,
} from "./DashboardModals";
import { uploadPublicFileToUploadcare, type UploadcareUploadResult } from "@/lib/uploadcare-client";
import { AlternativeTimeModal } from "./AlternativeTimeModal";
import { BookingMessagingModal } from "./BookingMessagingModal";
import { openIdeaMessenger, openBookingMessenger } from "@/lib/centralizedMessaging";
import {
  getStoredBookings,
  saveStoredBookings,
  confirmBookingAndCloseCompeting,
  type BookingMessage,
  type UnifiedBookingItem,
} from "@/lib/bookingStore";
import {
  getStoredProjects,
  saveStoredProjects,
  createStoredProject,
  updateStoredProject,
  deleteStoredProject,
  subscribeToProjects,
} from "@/lib/projectStore";
import {
  isUuid,
  mapApiServiceToProfileService,
  mapDbProjectToProfileProject,
  mapPostKindToPostType,
  mapProfileProjectToApiPayload,
} from "@/lib/dashboard-mappers";
import {
  INITIAL_DASHBOARD_IDEAS,
  INITIAL_DASHBOARD_ACTIVITY,
  INITIAL_DASHBOARD_SERVICES,
  INITIAL_DASHBOARD_POSTS,
  type DashboardIdeaItem,
  type DashboardActivityItem,
} from "@/data/mockDashboard";
import type { ProfileProjectItem, ProfileServiceItem, ProfilePostItem } from "@/data/mockProfiles";

export type DashboardSectionTab =
  | "projects"
  | "services"
  | "bookings"
  | "posts"
  | "ideas"
  | "activity";

interface DashboardClientProps {
  currentUser?: {
    id?: string;
    name?: string | null;
    displayName?: string | null;
    username?: string | null;
    email?: string | null;
    avatarUrl?: string | null;
  } | null;
}

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "success" | "error";
}

export function DashboardClient({ currentUser }: DashboardClientProps) {
  const isAuthenticated = Boolean(currentUser?.id);

  // Use session user or clean creator fallback, enriched from /api/dashboard
  const [user, setUser] = useState({
    displayName: currentUser?.displayName || currentUser?.name || "Creator",
    username: currentUser?.username || "creator",
    avatarUrl: currentUser?.avatarUrl || null,
    headline: "",
    location: "",
  });

  // State collections
  const [projects, setProjects] = useState<ProfileProjectItem[]>(() =>
    isAuthenticated ? [] : getStoredProjects()
  );
  const [editingProject, setEditingProject] = useState<ProfileProjectItem | null>(null);
  const [services, setServices] = useState<ProfileServiceItem[]>(INITIAL_DASHBOARD_SERVICES);
  const [editingService, setEditingService] = useState<ProfileServiceItem | null>(null);
  const [bookings, setBookings] = useState<UnifiedBookingItem[]>(() =>
    isAuthenticated ? [] : getStoredBookings()
  );
  const [ideas, setIdeas] = useState<DashboardIdeaItem[]>(INITIAL_DASHBOARD_IDEAS);
  const [ideasCount, setIdeasCount] = useState<number>(0);
  const [posts, setPosts] = useState<ProfilePostItem[]>(INITIAL_DASHBOARD_POSTS);
  const [editingPost, setEditingPost] = useState<any | null>(null);
  const [activity, setActivity] = useState<DashboardActivityItem[]>(INITIAL_DASHBOARD_ACTIVITY);

  // Active view tab
  const [activeTab, setActiveTab] = useState<DashboardSectionTab>("projects");

  // Modals state
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [publishPostOpen, setPublishPostOpen] = useState(false);
  const [createServiceOpen, setCreateServiceOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<UnifiedBookingItem | null>(null);
  const [alternativeModalData, setAlternativeModalData] = useState<{
    booking: UnifiedBookingItem;
    actorRole: "creator" | "client";
  } | null>(null);
  const [messagingBooking, setMessagingBooking] = useState<UnifiedBookingItem | null>(null);
  const [addVersionPostId, setAddVersionPostId] = useState<string | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((title: string, description?: string, variant: "success" | "error" = "success") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, description, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Authoritative dashboard sync from backend API
  const refreshDashboard = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const payload = json?.data;
      if (!payload) return;

      if (payload.user) {
        setUser((prev) => ({
          ...prev,
          displayName: payload.user.displayName || prev.displayName,
          username: payload.user.username || prev.username,
          avatarUrl: payload.user.avatarUrl ?? prev.avatarUrl,
          headline: payload.user.headline || "",
          location: payload.user.location || "",
        }));
      }
      if (Array.isArray(payload.projects)) {
        setProjects(payload.projects);
        saveStoredProjects(payload.projects);
      }
      if (Array.isArray(payload.services)) {
        setServices(payload.services.map(mapApiServiceToProfileService));
      }
      if (Array.isArray(payload.bookings)) {
        setBookings(payload.bookings);
        saveStoredBookings(payload.bookings);
      }
      if (Array.isArray(payload.posts)) {
        setPosts(payload.posts);
      }
      if (Array.isArray(payload.activity)) {
        setActivity(payload.activity);
      }
      if (typeof payload.stats?.ideasCount === "number") {
        setIdeasCount(payload.stats.ideasCount);
      }
    } catch {
      // Safe fallback to current state
    }
  }, [currentUser?.id]);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  // Subscribe to cross-component project updates when offline/unauthenticated
  useEffect(() => {
    if (isAuthenticated) return;
    const unsubscribe = subscribeToProjects((updatedProjects) => {
      setProjects(updatedProjects);
    });
    return unsubscribe;
  }, [isAuthenticated]);

  const refreshBookingsFromApi = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const list: UnifiedBookingItem[] = json?.data?.bookings || [];
      setBookings(list);
      saveStoredBookings(list);
      setSelectedBooking((prev) =>
        prev ? list.find((b) => b.id === prev.id) || null : null
      );
      setMessagingBooking((prev) =>
        prev ? list.find((b) => b.id === prev.id) || null : null
      );
    } catch {
      // ignore network error
    }
  }, [isAuthenticated]);

  const refreshPostsFromApi = useCallback(async () => {
    const uid = currentUser?.id;
    if (!uid) return;
    try {
      const [pubRes, draftRes] = await Promise.all([
        fetch(`/api/posts?creatorId=${uid}&status=Published`, { cache: "no-store" }),
        fetch(`/api/posts?creatorId=${uid}&status=Draft`, { cache: "no-store" }),
      ]);
      const pubJson = await pubRes.json();
      const draftJson = await draftRes.json();
      const combined = [
        ...(draftJson.data?.posts || []),
        ...(pubJson.data?.posts || []),
      ];
      setPosts(combined);
    } catch {
      // Fallback
    }
  }, [currentUser?.id]);

  // =========================================================================
  // Handlers for Projects
  // =========================================================================
  const handleCreateOrUpdateProject = async (
    proj: ProfileProjectItem,
    pendingUploads?: PendingProjectUploads
  ) => {
    if (isAuthenticated) {
      const isExisting =
        isUuid(proj.id) && projects.some((p) => p.id === proj.id);
      const pendingGallery = pendingUploads?.galleryFiles || {};
      const hasPendingFiles =
        Boolean(pendingUploads?.coverFile) ||
        Object.keys(pendingGallery).length > 0;

      const basePayload = mapProfileProjectToApiPayload(proj);

      let targetProjectId = proj.id;
      let createdTempProjectId: string | null = null;
      let latestServerProject: any = null;

      try {
        // Step 1: Ensure project record exists in Postgres before uploading any pending files
        if (!isExisting) {
          const initialPayload = hasPendingFiles
            ? {
                ...basePayload,
                visibility: "Private" as const,
                isPublished: false,
                publicationStatus: "Draft" as const,
              }
            : basePayload;

          const createRes = await fetch("/api/projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(initialPayload),
          });
          const createJson = await createRes.json();
          if (!createRes.ok) {
            const msg =
              createJson?.error?.message || "Unable to save project.";

            throw new Error(msg);
          }
          latestServerProject = createJson.data;
          targetProjectId = createJson.data.id;
          if (hasPendingFiles) createdTempProjectId = targetProjectId;
        } else if (!hasPendingFiles) {
          const patchRes = await fetch(`/api/projects/${proj.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(basePayload),
          });
          const patchJson = await patchRes.json();
          if (!patchRes.ok) {
            const msg =
              patchJson?.error?.message || "Unable to update project.";

            throw new Error(msg);
          }
          latestServerProject = patchJson.data;
        }

        // Step 2: Upload pending public project media directly to Uploadcare
        if (hasPendingFiles) {
          const uploadedByTempId = new Map<
            string,
            UploadcareUploadResult
          >();

          for (const [tempId, file] of Object.entries(pendingGallery)) {
            const uploaded = await uploadPublicFileToUploadcare(file, {
              kind: file.type.startsWith("image/") ? "image" : "media",
            });
            uploadedByTempId.set(tempId, uploaded);
          }

          let nextCoverAssetId: string | null | undefined =
            typeof basePayload.coverAssetId === "string"
              ? basePayload.coverAssetId
              : undefined;
          let nextCoverUrl: string | null | undefined = basePayload.coverUrl;

          if (pendingUploads?.coverFile) {
            const matchedTempUpload = pendingUploads.coverPendingTempId
              ? uploadedByTempId.get(pendingUploads.coverPendingTempId)
              : undefined;
            const uploadedCover =
              matchedTempUpload ||
              (await uploadPublicFileToUploadcare(pendingUploads.coverFile, {
                kind: "image",
              }));
            nextCoverAssetId = null;
            nextCoverUrl = uploadedCover.url || null;
          }

          const finalGallery = (proj.galleryAssets || [])
            .map((item, idx) => {
              const uploaded = uploadedByTempId.get(item.id);
              if (uploaded) {
                return {
                  id: `uc-${uploaded.uuid}`,
                  mediaType: item.mediaType,
                  fileName: uploaded.fileName,
                  fileSize: uploaded.fileSize,
                  mimeType: uploaded.mimeType,
                  mediaUrl: uploaded.url,
                  downloadUrl: uploaded.url,
                  posterUrl: item.mediaType === "image" ? uploaded.url : item.posterUrl,
                  caption: item.caption,
                  isCover: item.isCover || (pendingUploads?.coverPendingTempId ? item.id === pendingUploads.coverPendingTempId : false),
                  order: idx,
                };
              }
              if (
                item.mediaUrl?.startsWith("blob:") ||
                item.mediaUrl?.startsWith("data:")
              ) {
                return null;
              }
              return { ...item, order: idx };
            })
            .filter((item): item is NonNullable<typeof item> => Boolean(item));

          const finalizePayload = {
            ...basePayload,
            coverAssetId: nextCoverAssetId,
            previewAssetId: nextCoverAssetId,
            coverUrl: nextCoverUrl,
            galleryAssets: finalGallery,
            metadata: {
              ...basePayload.metadata,
              coverAssetId: nextCoverAssetId,
              previewAssetId: nextCoverAssetId,
              coverUrl: nextCoverUrl,
              galleryAssets: finalGallery,
            },
          };

          const finalPatchRes = await fetch(`/api/projects/${targetProjectId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(finalizePayload),
          });
          const finalPatchJson = await finalPatchRes.json();
          if (!finalPatchRes.ok) {
            const msg =
              finalPatchJson?.error?.message ||
              "Unable to finalize uploaded media.";

            throw new Error(msg);
          }
          latestServerProject = finalPatchJson.data;
        }

        const saved = mapDbProjectToProfileProject(latestServerProject);
        setProjects((prev) => {
          const next = isExisting
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...prev.filter((p) => p.id !== saved.id)];
          saveStoredProjects(next);
          return next;
        });
        showToast(
          isExisting
            ? saved.isPublished
              ? "Project Updated & Published"
              : "Draft Updated"
            : saved.isPublished
            ? "Project Published"
            : "Draft Saved",
          `'${saved.title}' has been saved to your atelier.`
        );
        refreshDashboard();
        return;
      } catch (err) {
        if (createdTempProjectId) {
          try {
            await fetch(`/api/projects/${createdTempProjectId}`, { method: "DELETE" });
          } catch {
            // Best-effort rollback of temporary project if media upload or finalize failed
          }
        }
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Failed to sync project with server.";
        showToast("Project Save Failed", msg);
        throw err instanceof Error ? err : new Error(msg);
      }
    }

    const exists = projects.some((p) => p.id === proj.id);
    if (exists) {
      const saved = updateStoredProject(proj.id, proj) || proj;
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? saved : p)));
      showToast(
        saved.isPublished ? "Project Updated & Published" : "Draft Updated",
        `'${saved.title}' has been updated.`
      );
    } else {
      const saved = createStoredProject(proj);
      setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      showToast(
        saved.isPublished ? "Project Published" : "Draft Saved",
        `'${saved.title}' has been saved.`
      );
    }
  };

  const handleUpdateProjectStatus = async (
    projectId: string,
    newStatus: ProfileProjectItem["status"]
  ) => {
    if (isAuthenticated && isUuid(projectId)) {
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Failed to update status.");
          return;
        }
        const saved = mapDbProjectToProfileProject(json.data);
        setProjects((prev) => {
          const next = prev.map((p) => (p.id === projectId ? saved : p));
          saveStoredProjects(next);
          return next;
        });
        showToast("Status Updated", `Project status shifted to ${newStatus}.`);
        return;
      } catch {
        showToast("Error", "Network error updating project status.");
        return;
      }
    }

    const updated = updateStoredProject(projectId, { status: newStatus });
    if (updated) {
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      showToast("Status Updated", `Project status shifted to ${newStatus}.`);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (isAuthenticated && isUuid(projectId)) {
      try {
        const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          showToast("Error", json?.error?.message || "Failed to delete project.");
          return;
        }
        setProjects((prev) => {
          const next = prev.filter((p) => p.id !== projectId);
          saveStoredProjects(next);
          return next;
        });
        showToast("Project Removed", "The project has been deleted from your workspace.");
        refreshDashboard();
        return;
      } catch {
        showToast("Error", "Network error deleting project.");
        return;
      }
    }

    deleteStoredProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    showToast("Project Removed", "The project has been deleted from your workspace.");
  };

  // =========================================================================
  // Handlers for Services
  // =========================================================================
  const handleCreateOrUpdateService = async (srv: Partial<ProfileServiceItem>) => {
    if (isAuthenticated) {
      try {
        const isExisting = Boolean(srv.id && isUuid(srv.id) && services.some((s) => s.id === srv.id));
        const rawDesc = (srv.fullDescription || srv.shortDescription || "").trim();
        const resolvedDescription =
          rawDesc.length >= 10
            ? rawDesc
            : rawDesc
            ? `${rawDesc} — creative studio service package.`
            : "Comprehensive creative service package tailored to client briefs.";
        const res = await fetch(
          isExisting ? `/api/services/${srv.id}` : "/api/services",
          {
            method: isExisting ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: srv.title,
              category: srv.category || "General",
              shortDescription: srv.shortDescription,
              description: resolvedDescription,
              ...(srv.fullDescription && srv.fullDescription.trim().length >= 10
                ? { fullDescription: srv.fullDescription.trim() }
                : {}),
              coverUrl: srv.coverUrl || undefined,
              coverAlt: srv.coverAlt,
              pricingModel: srv.pricingModel || "Fixed price",
              priceAmount: srv.priceAmount ?? 0,
              currency: srv.currency || "USD",
              durationMinutes: srv.durationMinutes,
              estimatedDuration: srv.estimatedDuration || "60 mins",
              bufferMinutes: srv.bufferMinutes,
              minNoticeHours: srv.minNoticeHours,
              maxAdvanceDays: srv.maxAdvanceDays,
              availabilityStatus: srv.availabilityStatus || "Available",
              availabilityDetail: srv.availabilityDetail,
              sessionFormat: srv.sessionFormat,
              revisionsIncluded: srv.revisionsIncluded,
              deliverables: srv.deliverables || [],
              availabilitySlots: srv.availabilitySlots || [],
              isPublished: srv.isPublished ?? true,
            }),
          }
        );
        const json = await res.json();
        if (!res.ok) {
          showToast(
            "Service Error",
            json?.error?.message || "Unable to save service."
          );
          return;
        }
        const saved = mapApiServiceToProfileService(json.data.service);
        setServices((prev) =>
          isExisting
            ? prev.map((s) => (s.id === saved.id ? saved : s))
            : [saved, ...prev]
        );
        showToast(
          isExisting ? "Service Updated" : "Service Created",
          `'${saved.title}' is now ${saved.isPublished ? "live on your profile" : "in draft mode"}.`
        );
        refreshDashboard();
        return;
      } catch {
        showToast("Error", "Network error saving service.");
        return;
      }
    }

    const existsLocally = Boolean(srv.id && services.some((s) => s.id === srv.id));
    const created = srv as ProfileServiceItem;
    setServices((prev) =>
      existsLocally
        ? prev.map((s) => (s.id === created.id ? { ...s, ...created } : s))
        : [created, ...prev]
    );
    showToast(
      existsLocally ? "Service Updated" : "Service Created",
      `'${created.title}' is now ${created.isPublished ? "live on your profile" : "in draft mode"}.`
    );
  };

  const handleToggleServicePublication = async (serviceId: string) => {
    const target = services.find((s) => s.id === serviceId);
    if (!target) return;
    const nextPublished = !target.isPublished;

    if (isAuthenticated && isUuid(serviceId)) {
      try {
        const res = await fetch(`/api/services/${serviceId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublished: nextPublished }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Unable to update service.");
          return;
        }
        const saved = mapApiServiceToProfileService(json.data.service);
        setServices((prev) => prev.map((s) => (s.id === serviceId ? saved : s)));
        showToast(
          saved.isPublished ? "Service Published" : "Service Set to Draft",
          `'${saved.title}' is ${saved.isPublished ? "now visible to prospective clients" : "hidden from public view"}.`
        );
        return;
      } catch {
        showToast("Error", "Network error updating service.");
        return;
      }
    }

    setServices((prev) =>
      prev.map((s) =>
        s.id === serviceId ? { ...s, isPublished: nextPublished } : s
      )
    );
    showToast(
      nextPublished ? "Service Published" : "Service Set to Draft",
      `'${target.title}' is ${nextPublished ? "now visible" : "hidden"}.`
    );
  };

  const handleDeleteService = async (serviceId: string) => {
    if (isAuthenticated && isUuid(serviceId)) {
      try {
        const res = await fetch(`/api/services/${serviceId}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Failed to delete service.");
          return;
        }
        if (json.data?.archived && json.data?.service) {
          const archived = mapApiServiceToProfileService(json.data.service);
          setServices((prev) => prev.map((s) => (s.id === serviceId ? archived : s)));
          showToast(
            "Service Archived",
            "Service set to draft because historical bookings reference it."
          );
        } else {
          setServices((prev) => prev.filter((s) => s.id !== serviceId));
          showToast("Service Deleted", "The service has been removed.");
        }
        refreshDashboard();
        return;
      } catch {
        showToast("Error", "Network error deleting service.");
        return;
      }
    }

    setServices((prev) => prev.filter((s) => s.id !== serviceId));
    showToast("Service Deleted", "The service has been removed.");
  };

  // =========================================================================
  // Handlers for Unified Bookings Architecture
  // =========================================================================
  const updateBookingsAndPersist = (
    updater: (prev: UnifiedBookingItem[]) => UnifiedBookingItem[]
  ) => {
    setBookings((prev) => {
      const next = updater(prev);
      saveStoredBookings(next);
      return next;
    });
  };

  const applyServerBooking = (updatedBooking: UnifiedBookingItem) => {
    updateBookingsAndPersist((prev) =>
      prev.some((b) => b.id === updatedBooking.id)
        ? prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b))
        : [updatedBooking, ...prev]
    );
    setSelectedBooking((prev) =>
      prev?.id === updatedBooking.id ? updatedBooking : prev
    );
    setMessagingBooking((prev) =>
      prev?.id === updatedBooking.id ? updatedBooking : prev
    );
  };

  const handleSelectBookingToProceed = async (bookingId: string) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/select`, {
          method: "POST",
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Unable to select booking.");
          return;
        }
        if (json.data?.booking) {
          applyServerBooking({ ...json.data.booking, direction: "incoming" });
        }
        showToast(
          "Client Selected to Proceed",
          "Private messaging unlocked. Competing requests remain pending until confirmed."
        );
        refreshDashboard();
        return;
      } catch {
        showToast("Error", "Network error selecting booking.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: "Selected",
              selectedAt: new Date().toISOString(),
              has48HourReminder: false,
            }
          : b
      )
    );
    showToast(
      "Client Selected to Proceed",
      "Request marked as selected. Competing requests remain pending until confirmed."
    );
  };

  const handleReleaseSelection = async (bookingId: string) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/release`, {
          method: "POST",
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Unable to release selection.");
          return;
        }
        if (json.data?.booking) {
          applyServerBooking({ ...json.data.booking, direction: "incoming" });
        }
        showToast(
          "Selection Released",
          "Request returned to pending queue. Competing requests remain active."
        );
        return;
      } catch {
        showToast("Error", "Network error releasing selection.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? { ...b, status: "Pending", selectedAt: undefined, has48HourReminder: false }
          : b
      )
    );
    showToast(
      "Selection Released",
      "Request returned to pending queue. Competing requests remain active."
    );
  };

  const handleDeclineBooking = async (bookingId: string) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/decline`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Unable to decline booking.");
          return;
        }
        await refreshBookingsFromApi();
        showToast("Booking Declined", "Request has been closed.");
        return;
      } catch {
        showToast("Error", "Network error declining booking.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status: "Declined" } : b))
    );
    showToast("Booking Declined", "Request has been archived.");
  };

  const handleSubmitAlternativeProposal = async (
    bookingId: string,
    proposedDate: string,
    proposedSlot: string,
    note?: string,
    explicitActorRole?: "creator" | "client"
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/negotiation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "propose",
            proposedDate,
            proposedSlot,
            note,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          const errorMsg =
            json?.error?.message || "Could not propose alternative time.";
          showToast("Proposal Failed", errorMsg, "error");
          return { ok: false, error: errorMsg };
        }
        if (json?.data?.booking) {
          applyServerBooking(json.data.booking);
        }
        await refreshBookingsFromApi();
        refreshDashboard();
        showToast(
          "Alternative Proposal Sent",
          "Dual slot holds (S1 & S2) active. 24-hour response timer reset for recipient."
        );
        return { ok: true };
      } catch {
        const errorMsg = "Network error submitting alternative time.";
        showToast("Error", errorMsg, "error");
        return { ok: false, error: errorMsg };
      }
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const actorRole = explicitActorRole || alternativeModalData?.actorRole || "creator";

    updateBookingsAndPersist((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;

        const newEntry = {
          id: `neg-${Date.now()}`,
          actor: actorRole,
          actorName: user.displayName,
          actorHandle: user.username,
          action:
            b.proposalStatus === "ProposedByCreator" ||
            b.proposalStatus === "ProposedByClient"
              ? ("counter_proposed" as const)
              : ("proposed" as const),
          proposedDate,
          proposedSlot,
          note,
          timestamp: "Just now",
          expiresAt,
        };

        return {
          ...b,
          proposalStatus:
            actorRole === "creator"
              ? ("ProposedByCreator" as const)
              : ("ProposedByClient" as const),
          proposedAlternativeDate: proposedDate,
          proposedAlternativeSlot: proposedSlot,
          proposalExpiresAt: expiresAt,
          negotiationHistory: [newEntry, ...b.negotiationHistory],
        };
      })
    );

    showToast(
      "Alternative Proposal Sent",
      "Dual slot holds (S1 & S2) active. 24-hour response timer reset for recipient."
    );
    return { ok: true };
  };

  const handleAcceptAlternative = async (
    bookingId: string,
    actor: "creator" | "client"
  ) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/negotiation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "accept" }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast(
            "Accept Failed",
            json?.error?.message || "Could not accept proposed time."
          );
          return;
        }
        await refreshBookingsFromApi();
        showToast(
          "Alternative Time Accepted",
          "Booking time updated to agreed slot. Original slot released."
        );
        return;
      } catch {
        showToast("Error", "Network error accepting alternative time.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;

        const newEntry = {
          id: `neg-${Date.now()}`,
          actor,
          actorName: user.displayName,
          actorHandle: user.username,
          action: "accepted" as const,
          proposedDate: b.proposedAlternativeDate || b.scheduledDate,
          proposedSlot: b.proposedAlternativeSlot || b.timeSlot,
          timestamp: "Just now",
          expiresAt: "",
        };

        return {
          ...b,
          scheduledDate: b.proposedAlternativeDate || b.scheduledDate,
          timeSlot: b.proposedAlternativeSlot || b.timeSlot,
          proposalStatus: "Accepted" as const,
          negotiationHistory: [newEntry, ...b.negotiationHistory],
        };
      })
    );

    showToast(
      "Alternative Time Accepted",
      "Booking time updated to agreed slot. Original slot released."
    );
  };

  const handleDeclineAlternative = async (
    bookingId: string,
    actor: "creator" | "client"
  ) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/negotiation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "decline" }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast(
            "Decline Failed",
            json?.error?.message || "Could not decline alternative proposal."
          );
          return;
        }
        await refreshBookingsFromApi();
        showToast(
          "Alternative Declined",
          "Alternative slot released. Original booking slot and selection state restored."
        );
        return;
      } catch {
        showToast("Error", "Network error declining alternative time.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;

        const newEntry = {
          id: `neg-${Date.now()}`,
          actor,
          actorName: user.displayName,
          actorHandle: user.username,
          action: "declined" as const,
          proposedDate: b.proposedAlternativeDate || "",
          proposedSlot: b.proposedAlternativeSlot || "",
          timestamp: "Just now",
          expiresAt: "",
        };

        return {
          ...b,
          proposalStatus: "Declined" as const,
          proposedAlternativeDate: undefined,
          proposedAlternativeSlot: undefined,
          negotiationHistory: [newEntry, ...b.negotiationHistory],
        };
      })
    );

    showToast(
      "Alternative Declined",
      "Alternative slot released. Original booking slot and selection state restored."
    );
  };

  const handleConfirmBooking = async (bookingId: string) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/confirm`, {
          method: "POST",
        });
        const json = await res.json();
        if (!res.ok) {
          showToast(
            "Confirmation Failed",
            json?.error?.message || "Could not confirm booking."
          );
          return;
        }
        const closedCount = Number(json.data?.closedCompetingCount ?? 0);
        await refreshBookingsFromApi();
        refreshDashboard();
        showToast(
          "Booking Confirmed",
          closedCount > 0
            ? `Agreed slot reserved. ${closedCount} competing pending request(s) closed.`
            : "Agreed slot reserved. Competing pending requests closed."
        );
        return;
      } catch {
        showToast("Error", "Network error confirming booking.");
        return;
      }
    }

    let closedCount = 0;
    updateBookingsAndPersist((prev) => {
      const res = confirmBookingAndCloseCompeting(prev, bookingId);
      closedCount = res.closedCount;
      return res.updatedBookings;
    });

    showToast(
      "Booking Confirmed",
      closedCount > 0
        ? `Agreed slot reserved. ${closedCount} competing pending request(s) closed.`
        : "Agreed slot reserved. Competing pending requests closed."
    );
  };

  const handleCompleteBooking = async (bookingId: string) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/complete`, {
          method: "POST",
        });
        const json = await res.json();
        if (!res.ok) {
          showToast("Error", json?.error?.message || "Could not complete booking.");
          return;
        }
        await refreshBookingsFromApi();
        showToast(
          "Booking Completed",
          "Session marked completed. Chat history is preserved in read-only mode."
        );
        return;
      } catch {
        showToast("Error", "Network error completing booking.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status: "Completed" } : b))
    );
    showToast("Booking Completed", "Session archived cleanly.");
  };

  const handleSendMessage = async (
    bookingId: string,
    content: string,
    attachment?: {
      url: string;
      type: "image" | "qr_code" | "file";
      caption?: string;
    }
  ) => {
    if (isAuthenticated && isUuid(bookingId)) {
      try {
        const res = await fetch(`/api/bookings/${bookingId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            ...(attachment
              ? {
                  attachmentUrl: attachment.url,
                  attachmentType: attachment.type,
                  attachmentCaption: attachment.caption,
                }
              : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          showToast(
            "Message Blocked",
            json?.error?.message || "Unable to send message."
          );
          return;
        }
        const serverMsg: BookingMessage | undefined = json.data?.message;
        if (serverMsg) {
          updateBookingsAndPersist((prev) =>
            prev.map((b) => {
              if (b.id !== bookingId) return b;
              const updated = { ...b, messages: [...b.messages, serverMsg] };
              if (messagingBooking && messagingBooking.id === bookingId) {
                setMessagingBooking(updated);
              }
              return updated;
            })
          );
        }
        return;
      } catch {
        showToast("Error", "Network error sending message.");
        return;
      }
    }

    updateBookingsAndPersist((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;
        const newMsg: BookingMessage = {
          id: `msg-${Date.now()}`,
          senderId: user.username,
          senderName: user.displayName,
          senderHandle: user.username,
          senderRole: (b.direction === "incoming" ? "creator" : "client") as
            | "creator"
            | "client",
          content,
          timestamp: "Just now",
          attachmentUrl: attachment?.url,
          attachmentType: attachment?.type,
          attachmentCaption: attachment?.caption,
        };
        const updated = {
          ...b,
          messages: [...b.messages, newMsg],
        };
        if (messagingBooking && messagingBooking.id === bookingId) {
          setMessagingBooking(updated);
        }
        return updated;
      })
    );
  };

  const handleOpenMessaging = (booking: UnifiedBookingItem) => {
    if (booking.status === "Pending") {
      showToast(
        "Messaging Inactive",
        "Private messaging is enabled after a booking is selected to proceed or confirmed."
      );
      return;
    }
    openBookingMessenger(booking.id);
  };

  // =========================================================================
  // Handlers for Posts
  // =========================================================================
  const handlePublishOrUpdatePost = async (newPost: Partial<ProfilePostItem>) => {
    if (isAuthenticated) {
      try {
        const isExisting = Boolean(newPost.id && isUuid(newPost.id));
        const bodyPayload = {
          title:
            newPost.title?.trim() ||
            newPost.content?.trim().slice(0, 80) ||
            "Studio Note",
          description: newPost.content?.trim() || "",
          type: mapPostKindToPostType(newPost.kind),
          status: newPost.status === "Draft" ? "Draft" : "Published",
          visibility: "Public",
          feedbackRequested: newPost.kind === "Critique Request",
          projectId: isUuid(newPost.projectRef?.id)
            ? newPost.projectRef!.id
            : null,
          tags: Array.isArray(newPost.tags) ? newPost.tags : [],
        };

        const res = await fetch(
          isExisting ? `/api/posts/${newPost.id}` : "/api/posts",
          {
            method: isExisting ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(bodyPayload),
          }
        );
        const json = await res.json();
        if (!res.ok) {
          showToast("Post Error", json?.error?.message || "Failed to save post.");
          return;
        }

        const saved = json.data;
        setPosts((prev) =>
          isExisting
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...prev]
        );
        showToast(
          bodyPayload.status === "Draft"
            ? "Draft Saved"
            : isExisting
            ? "Post Updated"
            : "Post Published",
          bodyPayload.status === "Draft"
            ? "Your draft has been saved to your dashboard."
            : "Your studio update is now live on the Community Feed."
        );
        refreshDashboard();
        return;
      } catch {
        showToast("Error", "Network error saving post.");
        return;
      }
    }

    const created = newPost as ProfilePostItem;
    setPosts((prev) => [created, ...prev]);
    showToast("Post Published", "Your studio update has been added.");
  };

  const handlePublishDraft = async (postId: string) => {
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Published" }),
      });
      if (res.ok) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, status: "Published" } : p))
        );
        showToast("Draft Published", "Your post is now published to the Community Feed.");
        refreshDashboard();
      } else {
        showToast("Error", "Failed to publish draft.");
      }
    } catch {
      showToast("Error", "Failed to publish draft.");
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
      if (res.ok || !isUuid(postId)) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        showToast("Post Removed", "The post has been deleted from your studio.");
        refreshDashboard();
      } else {
        showToast("Error", "Failed to delete post.");
      }
    } catch {
      showToast("Error", "Failed to delete post.");
    }
  };

  // =========================================================================
  // Handlers for Ideas & Collaborations
  // =========================================================================
  const handleAdvanceIdeaStage = (ideaId: string) => {
    const STAGES: DashboardIdeaItem["stage"][] = [
      "Spark",
      "Concept & Moodboard",
      "Active Production",
      "Review & Polish",
      "Completed",
    ];

    let nextStageName = "";
    setIdeas((prev) =>
      prev.map((item) => {
        if (item.id === ideaId) {
          const curIdx = STAGES.indexOf(item.stage);
          const nextIdx = (curIdx + 1) % STAGES.length;
          const nextStage = STAGES[nextIdx];
          nextStageName = nextStage;
          const progressMap: Record<string, number> = {
            Spark: 20,
            "Concept & Moodboard": 45,
            "Active Production": 70,
            "Review & Polish": 90,
            Completed: 100,
          };
          return {
            ...item,
            stage: nextStage,
            stageProgress: progressMap[nextStage] || 50,
            lastUpdate: `Stage advanced to ${nextStage} just now`,
          };
        }
        return item;
      })
    );

    showToast("Stage Advanced", `Journey updated to '${nextStageName}'.`);
  };

  // Handle tab switching & section navigation
  const handleSelectTab = (tab: DashboardSectionTab) => {
    setActiveTab(tab);
    if (tab === "activity" && isAuthenticated) {
      fetch("/api/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_activity_read" }),
      }).catch(() => {});
      setActivity((prev) => prev.map((a) => ({ ...a, unread: false })));
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    if (
      sectionId === "projects" ||
      sectionId === "services" ||
      sectionId === "bookings" ||
      sectionId === "posts" ||
      sectionId === "ideas" ||
      sectionId === "activity"
    ) {
      handleSelectTab(sectionId as DashboardSectionTab);
    }
    setTimeout(() => {
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 40);
  };

  const dashboardTabs: {
    id: DashboardSectionTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count: number;
  }[] = [
    {
      id: "projects",
      label: "My Projects",
      icon: Layers,
      count: projects.length,
    },
    {
      id: "services",
      label: "My Services",
      icon: Briefcase,
      count: services.length,
    },
    {
      id: "bookings",
      label: "Bookings",
      icon: Calendar,
      count: bookings.length,
    },
    {
      id: "posts",
      label: "My Posts",
      icon: Feather,
      count: posts.length,
    },
    {
      id: "ideas",
      label: "Ideas & Collabs",
      icon: Lightbulb,
      count: isAuthenticated ? Math.max(ideasCount, ideas.length) : ideas.length,
    },
    {
      id: "activity",
      label: "Recent Activity",
      icon: Clock,
      count: activity.length,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full bg-[#F6F3EB] text-[#282B2A] selection:bg-[#203B35] selection:text-[#F6F3EB] overflow-x-clip flex flex-col justify-between">
        {/* Platform Navigation Bar */}
        <AuthenticatedNavbar
          activeNav="dashboard"
          onCreatePost={() => {
            setEditingPost(null);
            setPublishPostOpen(true);
          }}
        />

        {/* Main Dashboard Workspace */}
        <main className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-8 lg:px-12 py-7 sm:py-10 space-y-10 sm:space-y-12">
          {/* Section 1: Welcome Overview */}
          <WelcomeOverviewSection
            user={user}
            projects={projects}
            services={services}
            bookings={bookings}
            ideas={ideas}
            posts={posts}
            onNavigateSection={handleNavigateSection}
          />

          {/* Workspace Sections Filter Bar */}
          <div className="sticky top-20 z-20 -mx-4 sm:-mx-8 lg:-mx-12 px-4 sm:px-8 lg:px-12 py-2.5 bg-[#F6F3EB]/95 backdrop-blur-md border-y border-[#203B35]/08">
            <div className="mx-auto max-w-[1320px] flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
              <div
                role="tablist"
                aria-label="Dashboard sections filter"
                className="flex items-center overflow-x-auto rounded-full border border-[#203B35]/15 bg-[#FAF8F3] p-1 gap-1 scrollbar-none"
              >
                {dashboardTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={`tab-${tab.id}`}
                      aria-selected={isActive}
                      aria-controls={`panel-${tab.id}`}
                      onClick={() => handleSelectTab(tab.id)}
                      className={`inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3.5 sm:px-4 py-2 text-[12px] sm:text-[13px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                        isActive
                          ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                          : "text-[#5D635F] hover:text-[#203B35] hover:bg-[#EFECE2]/70"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[10.5px] tabular-nums ${
                          isActive
                            ? "bg-[#F6F3EB]/20 text-[#F6F3EB]"
                            : "bg-[#EFECE2] text-[#203B35]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 2: My Projects */}
          {activeTab === "projects" && (
            <MyProjectsSection
              projects={projects}
              onCreateProject={() => {
                setEditingProject(null);
                setCreateProjectOpen(true);
              }}
              onUpdateProjectStatus={handleUpdateProjectStatus}
              onDeleteProject={handleDeleteProject}
              onSelectProject={(p) => {
                setEditingProject(p);
                setCreateProjectOpen(true);
              }}
            />
          )}

          {/* Section 3: My Services */}
          {activeTab === "services" && (
            <MyServicesSection
              services={services}
              username={user.username}
              onCreateService={() => {
                setEditingService(null);
                setCreateServiceOpen(true);
              }}
              onTogglePublication={handleToggleServicePublication}
              onDeleteService={handleDeleteService}
              onEditService={(s) => {
                setEditingService(s);
                setCreateServiceOpen(true);
              }}
            />
          )}

          {/* Section 4: Bookings */}
          {activeTab === "bookings" && (
            <BookingsSection
              bookings={bookings}
              currentUserHandle={user.username}
              onSelectBookingToProceed={handleSelectBookingToProceed}
              onReleaseSelection={handleReleaseSelection}
              onDeclineBooking={handleDeclineBooking}
              onConfirmBooking={handleConfirmBooking}
              onCompleteBooking={handleCompleteBooking}
              onOpenBookingDetail={(b) => setSelectedBooking(b)}
              onOpenAlternativeModal={(booking, actorRole) =>
                setAlternativeModalData({ booking, actorRole })
              }
              onAcceptAlternative={handleAcceptAlternative}
              onDeclineAlternative={handleDeclineAlternative}
              onOpenMessaging={handleOpenMessaging}
            />
          )}

          {/* Section 5: My Posts */}
          {activeTab === "posts" && (
            <MyPostsSection
              posts={posts}
              onPublishPost={() => {
                setEditingPost(null);
                setPublishPostOpen(true);
              }}
              onDeletePost={handleDeletePost}
              onPublishDraft={handlePublishDraft}
              onAddVersion={(postId) => setAddVersionPostId(postId)}
              onEditPost={(p) => {
                setEditingPost(p);
                setPublishPostOpen(true);
              }}
            />
          )}

          {/* Section 6: Ideas & Collaborations */}
          {activeTab === "ideas" && (
            <IdeasCollaborationsSection
              ideas={ideas}
              onAdvanceStage={handleAdvanceIdeaStage}
              onSelectIdea={(i) => openIdeaMessenger(i.id, i.title)}
              onOpenIdeaChat={(ideaId) => openIdeaMessenger(ideaId)}
            />
          )}

          {/* Section 7: Recent Activity */}
          {activeTab === "activity" && (
            <RecentActivitySection
              activity={activity}
              onNavigateSection={handleNavigateSection}
            />
          )}
        </main>

        {/* Modals */}
        <CreateProjectModal
          isOpen={createProjectOpen}
          onClose={() => {
            setCreateProjectOpen(false);
            setEditingProject(null);
          }}
          onSubmit={handleCreateOrUpdateProject}
          onDelete={handleDeleteProject}
          initialProject={editingProject}
        />

        <PublishPostModal
          isOpen={publishPostOpen}
          onClose={() => {
            setPublishPostOpen(false);
            setEditingPost(null);
          }}
          onSubmit={handlePublishOrUpdatePost}
          availableProjects={projects}
          initialPost={editingPost}
        />

        <CreateServiceModal
          isOpen={createServiceOpen}
          onClose={() => {
            setCreateServiceOpen(false);
            setEditingService(null);
          }}
          onSubmit={handleCreateOrUpdateService}
          onDelete={handleDeleteService}
          initialService={editingService}
        />

        <BookingDetailModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onSelectToProceed={handleSelectBookingToProceed}
          onReleaseSelection={handleReleaseSelection}
          onConfirmBooking={handleConfirmBooking}
          onCompleteBooking={handleCompleteBooking}
          onDecline={handleDeclineBooking}
          onOpenAlternative={(booking, actorRole) =>
            setAlternativeModalData({ booking, actorRole })
          }
          onAcceptAlternative={handleAcceptAlternative}
          onDeclineAlternative={handleDeclineAlternative}
          onOpenMessaging={handleOpenMessaging}
        />

        <AlternativeTimeModal
          booking={alternativeModalData?.booking || null}
          actorRole={alternativeModalData?.actorRole || "creator"}
          isOpen={Boolean(alternativeModalData)}
          onClose={() => setAlternativeModalData(null)}
          onSubmitProposal={handleSubmitAlternativeProposal}
        />

        <BookingMessagingModal
          booking={messagingBooking}
          currentUserId={user.username}
          currentUserName={user.displayName}
          currentUserHandle={user.username}
          isOpen={Boolean(messagingBooking)}
          onClose={() => setMessagingBooking(null)}
          onSendMessage={handleSendMessage}
        />

        {addVersionPostId && (
          <AddPostVersionModal
            isOpen={Boolean(addVersionPostId)}
            postId={addVersionPostId}
            postTitle={posts.find((p) => p.id === addVersionPostId)?.title}
            onClose={() => setAddVersionPostId(null)}
            onVersionAdded={() => {
              showToast("Version Added", "New version has been saved to your post.");
              refreshPostsFromApi();
              refreshDashboard();
            }}
          />
        )}

        {/* Floating Toast Notification Container */}
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none">
          <AnimatePresence>
            {toasts.map((toast) => (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-[#203B35]/20 bg-[#203B35] text-[#FAF8F3] px-4 py-3 shadow-2xl max-w-sm"
              >
                {toast.variant === "error" ? (
                  <AlertCircle className="h-4 w-4 text-[#E5A93C] shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-[#4E9F76] shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 flex-1">
                  <p className="text-xs font-semibold">{toast.title}</p>
                  {toast.description && (
                    <p className="text-[11.5px] text-[#FAF8F3]/80 leading-relaxed">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className="p-0.5 text-[#FAF8F3]/60 hover:text-[#FAF8F3]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Platform Footer */}
        <LandingFooter />
      </div>
    </MotionConfig>
  );
}
