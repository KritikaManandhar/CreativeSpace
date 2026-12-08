"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Eye,
  FileArchive,
  FileCode,
  FileText,
  Film,
  FolderPlus,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Music,
  Palette,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import {
  PRESET_BOOKING_TIME_SLOTS,
  buildTimeRangeLabel,
  parseServiceTimeSlots,
  serializeServiceTimeSlots,
  type CreatorTimeSlotConfig,
} from "@/lib/service-slots";
import {
  extractYouTubeId,
  getYouTubeThumbnail,
  getYouTubeEmbedUrl,
  isSoundCloudUrl,
  getSoundCloudEmbedUrl,
  isDefaultPlaceholderCover,
} from "@/lib/media-embeds";
import type {
  DashboardBookingItem,
  DashboardIdeaItem,
} from "@/data/mockDashboard";
import type {
  UnifiedBookingItem,
} from "@/lib/bookingStore";
import type {
  ProfileProjectItem,
  ProfileServiceItem,
  ProfilePostItem,
  ProjectGalleryAsset,
  ProjectContributorItem,
} from "@/data/mockProfiles";

/* ========================================================================= */
/* 1. STRUCTURED PROJECT CREATOR & MANAGEMENT MODAL                          */
/* ========================================================================= */

export interface PendingProjectUploads {
  coverFile?: File | null;
  galleryFiles?: Record<string, File>;
  coverPendingTempId?: string | null;
}

export interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    project: ProfileProjectItem,
    pendingUploads?: PendingProjectUploads
  ) => Promise<void> | void;
  onDelete?: (projectId: string) => void;
  initialProject?: ProfileProjectItem | null;
}

const DISCIPLINE_OPTIONS = [
  "Illustration",
  "Photography",
  "Graphic Design",
  "Animation",
  "Ceramics & Print",
  "Writing",
  "UI/UX",
  "Digital Art",
  "Architecture",
  "Music & Audio",
  "Mixed Media",
];

export function CreateProjectModal({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  initialProject,
}: CreateProjectModalProps) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<
    "basic" | "overview" | "media" | "skills" | "details" | "links"
  >("basic");

  // Basic Information
  const [title, setTitle] = useState("");
  const [discipline, setDiscipline] = useState("Illustration");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverAlt, setCoverAlt] = useState("");
  const [versionTag, setVersionTag] = useState("v1.0 · Initial Release");

  // Project Overview
  const [fullDescription, setFullDescription] = useState("");
  const [background, setBackground] = useState("");
  const [objectives, setObjectives] = useState("");
  const [creativeApproach, setCreativeApproach] = useState("");

  // Media / Gallery
  const [galleryAssets, setGalleryAssets] = useState<ProjectGalleryAsset[]>([]);
  const [mediaSubTab, setMediaSubTab] = useState<"image" | "youtube" | "soundcloud" | "document">("image");
  const [newAssetType, setNewAssetType] = useState<ProjectGalleryAsset["mediaType"]>("image");
  const [newAssetFileName, setNewAssetFileName] = useState("");
  const [newAssetUrl, setNewAssetUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [tempYouTubeInput, setTempYouTubeInput] = useState("");
  const [soundCloudUrl, setSoundCloudUrl] = useState("");
  const [tempSoundCloudInput, setTempSoundCloudInput] = useState("");
  const [previewingAsset, setPreviewingAsset] = useState<ProjectGalleryAsset | null>(null);

  // Skills & Tools
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [toolInput, setToolInput] = useState("");

  // Optional Project Details
  const [projectType, setProjectType] = useState<"Personal" | "Client" | "Academic">("Personal");
  const [status, setStatus] = useState<ProfileProjectItem["status"]>("InProgress");
  const [style, setStyle] = useState("");
  const [duration, setDuration] = useState("");
  const [completionDate, setCompletionDate] = useState("");
  const [canvasDimensions, setCanvasDimensions] = useState("");
  const [colorProfile, setColorProfile] = useState("Display P3");

  // External Project Link
  const [externalUrl, setExternalUrl] = useState("");
  const [externalUrlLabel, setExternalUrlLabel] = useState("");

  // Credits & Contributors
  const [contributors, setContributors] = useState<ProjectContributorItem[]>([]);
  const [contribName, setContribName] = useState("");
  const [contribRole, setContribRole] = useState("");
  const [contribUrl, setContribUrl] = useState("");
  const [contribUrlLabel, setContribUrlLabel] = useState("");

  // Form error message
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [coverAssetId, setCoverAssetId] = useState<string | undefined>(undefined);
  const [coverPendingTempId, setCoverPendingTempId] = useState<string | null>(null);
  const [pendingGalleryFiles, setPendingGalleryFiles] = useState<Record<string, File>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<
    "draft" | "publish" | "save" | null
  >(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Sync state whenever initialProject changes or modal re-opens
  React.useEffect(() => {
    if (!isOpen) return;

    if (initialProject) {
      const meta = (initialProject.metadata || {}) as Record<string, unknown>;
      setTitle(initialProject.title || "");
      setDiscipline(initialProject.discipline || "Illustration");
      setDescription(initialProject.description || "");
      setCoverUrl(
        initialProject.coverUrl && !isDefaultPlaceholderCover(initialProject.coverUrl)
          ? initialProject.coverUrl
          : ""
      );
      setCoverAlt(initialProject.coverAlt || initialProject.title || "");
      setVersionTag(initialProject.versionTag || "v1.0 · Initial Release");
      setCoverAssetId(
        typeof meta.coverAssetId === "string"
          ? meta.coverAssetId
          : typeof meta.previewAssetId === "string"
          ? meta.previewAssetId
          : undefined
      );

      setFullDescription(
        initialProject.fullDescription || (meta.fullDescription as string) || ""
      );
      setBackground(
        initialProject.background || (meta.background as string) || ""
      );
      setObjectives(
        initialProject.objectives || (meta.objectives as string) || ""
      );
      setCreativeApproach(
        initialProject.creativeApproach || (meta.creativeApproach as string) || ""
      );

      const assets =
        initialProject.galleryAssets ||
        (meta.galleryAssets as ProjectGalleryAsset[]) ||
        [];
      setGalleryAssets(assets);

      setSkills(initialProject.skills || (meta.skills as string[]) || initialProject.tags || []);
      setTools(initialProject.tools || (meta.tools as string[]) || []);

      setProjectType(
        (initialProject.projectType ||
          (meta.projectType as "Personal" | "Client" | "Academic")) ||
          "Personal"
      );
      setStatus(initialProject.status || "InProgress");
      setStyle(initialProject.style || (meta.style as string) || "");
      setDuration(initialProject.duration || (meta.duration as string) || "");
      setCompletionDate(
        initialProject.completionDate || (meta.completionDate as string) || ""
      );
      setCanvasDimensions(
        initialProject.canvasDimensions || (meta.canvasDimensions as string) || ""
      );
      setColorProfile(
        initialProject.colorProfile || (meta.colorProfile as string) || "Display P3"
      );

      setExternalUrl(
        initialProject.externalUrl ||
          (meta.externalUrl as string) ||
          (meta.projectUrl as string) ||
          ""
      );
      setExternalUrlLabel(
        initialProject.externalUrlLabel ||
          (meta.externalUrlLabel as string) ||
          (meta.projectUrlLabel as string) ||
          ""
      );

      const initialYt =
        initialProject.youtubeUrl ||
        (meta.youtubeUrl as string) ||
        (meta.youtubeVideoId ? `https://www.youtube.com/watch?v=${meta.youtubeVideoId}` : "");
      setYoutubeUrl(initialYt);
      setTempYouTubeInput(initialYt);

      const initialSc =
        initialProject.soundCloudUrl ||
        (meta.soundCloudUrl as string) ||
        "";
      setSoundCloudUrl(initialSc);
      setTempSoundCloudInput(initialSc);

      const contribs =
        initialProject.contributors ||
        (meta.credits as ProjectContributorItem[]) ||
        (meta.contributors as ProjectContributorItem[]) ||
        (initialProject.collaborators || []).map((c) => ({
          name: c.name,
          role: c.role,
          username: c.username,
          url: c.url,
          urlLabel: c.urlLabel,
        }));
      setContributors(contribs);
    } else {
      // Clean slate for new project
      setTitle("");
      setDiscipline("Illustration");
      setDescription("");
      setCoverUrl("");
      setCoverAlt("");
      setVersionTag("v1.0 · Initial Spark");
      setFullDescription("");
      setBackground("");
      setObjectives("");
      setCreativeApproach("");
      setGalleryAssets([]);
      setSkills([]);
      setTools([]);
      setProjectType("Personal");
      setStatus("InProgress");
      setStyle("");
      setDuration("");
      setCompletionDate("");
      setCanvasDimensions("");
      setColorProfile("");
      setCoverAssetId(undefined);
      setExternalUrl("");
      setExternalUrlLabel("");
      setYoutubeUrl("");
      setTempYouTubeInput("");
      setSoundCloudUrl("");
      setTempSoundCloudInput("");
      setContributors([]);
    }
    setPendingCoverFile(null);
    setCoverPendingTempId(null);
    setPendingGalleryFiles({});
    setIsSubmitting(false);
    setSubmittingAction(null);
    setErrorNotice(null);
    setActiveTab("basic");
  }, [isOpen, initialProject]);

  if (!isOpen) return null;

  // Upload handler for custom cover image (queued for Supabase Storage upload)
  const handleCoverFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorNotice("Cover image must be a valid image file (PNG, JPEG, WebP, GIF, or SVG).");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setCoverUrl(objectUrl);
    setPendingCoverFile(file);
    setCoverAssetId(undefined);
    setCoverPendingTempId(null);
    if (!coverAlt) setCoverAlt(file.name.replace(/\.[^/.]+$/, ""));
    setErrorNotice(null);
  };

  // Set an asset or YouTube thumbnail as project cover
  const handleSetAsCover = (asset: ProjectGalleryAsset) => {
    if (asset.mediaType === "image" && asset.mediaUrl) {
      setCoverUrl(asset.mediaUrl);
      if (asset.assetId) {
        setCoverAssetId(asset.assetId);
        setPendingCoverFile(null);
        setCoverPendingTempId(null);
      } else if (pendingGalleryFiles[asset.id]) {
        setPendingCoverFile(pendingGalleryFiles[asset.id]);
        setCoverPendingTempId(asset.id);
        setCoverAssetId(undefined);
      } else {
        setCoverAssetId(undefined);
        setPendingCoverFile(null);
        setCoverPendingTempId(null);
      }
      if (!coverAlt) setCoverAlt(asset.fileName);
    } else if (asset.mediaType === "video") {
      const yId = asset.youtubeId || extractYouTubeId(asset.mediaUrl);
      const thumb = yId
        ? getYouTubeThumbnail(yId, "maxres") || getYouTubeThumbnail(yId, "hq")
        : asset.posterUrl;
      if (thumb) {
        setCoverUrl(thumb);
        setCoverAssetId(undefined);
        setPendingCoverFile(null);
        setCoverPendingTempId(null);
        if (!coverAlt) setCoverAlt(`${title.trim() || "Video"} YouTube cover`);
      }
    }
  };

  const handleAddYouTubeVideo = (customUrl?: string) => {
    const raw = (customUrl || tempYouTubeInput).trim();
    const yId = extractYouTubeId(raw);
    if (!yId) {
      setErrorNotice("Please enter a valid YouTube video URL (e.g. https://www.youtube.com/watch?v=...)");
      return;
    }
    const thumb = getYouTubeThumbnail(yId, "hq") || "";
    const newAsset: ProjectGalleryAsset = {
      id: `yt-${Date.now()}`,
      mediaType: "video",
      fileName: `${title.trim() || "Creative Video"} (YouTube)`,
      mediaUrl: raw,
      posterUrl: thumb,
      youtubeId: yId,
      fileSize: 0,
      mimeType: "video/mp4",
    };
    setGalleryAssets((prev) => [...prev, newAsset]);
    setYoutubeUrl(raw);
    setTempYouTubeInput("");

    if (!coverUrl || isDefaultPlaceholderCover(coverUrl)) {
      setCoverUrl(thumb);
      setCoverAssetId(undefined);
      setPendingCoverFile(null);
      setCoverPendingTempId(null);
      if (!coverAlt) setCoverAlt(`${title.trim() || "Video"} YouTube cover`);
    }
    setErrorNotice(null);
  };

  const handleAddSoundCloudAudio = (customUrl?: string) => {
    const raw = (customUrl || tempSoundCloudInput).trim();
    if (!isSoundCloudUrl(raw)) {
      setErrorNotice("Please enter a valid SoundCloud track URL (e.g. https://soundcloud.com/artist/track)");
      return;
    }
    const newAsset: ProjectGalleryAsset = {
      id: `sc-${Date.now()}`,
      mediaType: "audio",
      fileName: `${title.trim() || "Creative Audio"} (SoundCloud Track)`,
      mediaUrl: raw,
      soundCloudUrl: raw,
      fileSize: 0,
      mimeType: "audio/mp3",
    };
    setGalleryAssets((prev) => [...prev, newAsset]);
    setSoundCloudUrl(raw);
    setTempSoundCloudInput("");
    setErrorNotice(null);
  };

  // Gallery Asset Handlers
  const handleAddGalleryAsset = () => {
    if (!newAssetUrl.trim() && !newAssetFileName.trim()) return;

    const id = `asset-${Date.now()}`;
    const fileName =
      newAssetFileName.trim() ||
      `${title.toLowerCase().replace(/[^a-z0-9]/g, "-") || "asset"}-${galleryAssets.length + 1}`;
    const url = newAssetUrl.trim() || coverUrl;

    const newAsset: ProjectGalleryAsset = {
      id,
      mediaType: newAssetType,
      fileName,
      mediaUrl: url,
      fileSize: 1500000,
      mimeType:
        newAssetType === "video"
          ? "video/mp4"
          : newAssetType === "audio"
          ? "audio/mp3"
          : newAssetType === "document"
          ? "application/pdf"
          : "image/jpeg",
    };

    setGalleryAssets((prev) => [...prev, newAsset]);
    setNewAssetFileName("");
    setNewAssetUrl("");
  };

  const handleAssetFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let inferredType: ProjectGalleryAsset["mediaType"] = "image";
    const lowerName = file.name.toLowerCase();
    if (file.type.startsWith("video/")) inferredType = "video";
    else if (file.type.startsWith("audio/")) inferredType = "audio";
    else if (
      file.type === "application/pdf" ||
      file.type === "application/msword" ||
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".doc") ||
      lowerName.endsWith(".docx") ||
      lowerName.endsWith(".zip") ||
      lowerName.endsWith(".json") ||
      lowerName.endsWith(".md") ||
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".csv")
    ) {
      inferredType = "document";
    } else if (!file.type.startsWith("image/")) {
      setErrorNotice("Unsupported file type. Upload images, PDFs, Word documents, ZIP archives, JSON, or Markdown files.");
      return;
    }

    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const objectUrl = URL.createObjectURL(file);
    setPendingGalleryFiles((prev) => ({ ...prev, [tempId]: file }));
    const newAsset: ProjectGalleryAsset = {
      id: tempId,
      mediaType: inferredType,
      fileName: file.name,
      mediaUrl: objectUrl,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
    };
    setGalleryAssets((prev) => [...prev, newAsset]);
    setErrorNotice(null);
  };

  const handleMoveAsset = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= galleryAssets.length) return;
    const copy = [...galleryAssets];
    const item = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = item;
    setGalleryAssets(copy);
  };

  const handleRemoveAsset = (id: string) => {
    const removed = galleryAssets.find((a) => a.id === id);
    if (removed?.assetId && removed.assetId === coverAssetId) {
      setCoverAssetId(undefined);
    }
    if (coverPendingTempId === id) {
      setCoverPendingTempId(null);
      setPendingCoverFile(null);
    }
    setPendingGalleryFiles((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setGalleryAssets((prev) => prev.filter((a) => a.id !== id));
  };
  // Skills & Tools tag handlers
  const handleAddSkill = () => {
    const val = skillInput.trim();
    if (!val || skills.includes(val)) return;
    setSkills((prev) => [...prev, val]);
    setSkillInput("");
  };

  const handleRemoveSkill = (skill: string) => {
    setSkills((prev) => prev.filter((s) => s !== skill));
  };

  const handleAddTool = () => {
    const val = toolInput.trim();
    if (!val || tools.includes(val)) return;
    setTools((prev) => [...prev, val]);
    setToolInput("");
  };

  const handleRemoveTool = (tool: string) => {
    setTools((prev) => prev.filter((t) => t !== tool));
  };

  // Contributors handler
  const handleAddContributor = () => {
    if (!contribName.trim()) return;
    const newContrib: ProjectContributorItem = {
      id: `contrib-${Date.now()}`,
      name: contribName.trim(),
      role: contribRole.trim() || "Collaborator",
      url: contribUrl.trim() || undefined,
      urlLabel: contribUrlLabel.trim() || undefined,
    };
    setContributors((prev) => [...prev, newContrib]);
    setContribName("");
    setContribRole("");
    setContribUrl("");
    setContribUrlLabel("");
  };

  const handleRemoveContributor = (idx: number) => {
    setContributors((prev) => prev.filter((_, i) => i !== idx));
  };

  // Save / Publish submit handler
  const handleSaveProject = async (
    isPublished: boolean,
    action?: "draft" | "publish" | "save"
  ) => {
    if (isSubmitting) return;
    if (!title.trim()) {
      setErrorNotice("Please provide a project title before saving.");
      setActiveTab("basic");
      return;
    }

    const projectId = initialProject?.id || `proj-${Date.now()}`;
    const now = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const existingMeta = (initialProject?.metadata || {}) as Record<string, unknown>;
    const {
      software: existingSoftware,
      coverUrl: _existingCoverUrl,
      coverAssetId: _existingCoverAssetId,
      previewAssetId: _existingPreviewAssetId,
      ...restExistingMeta
    } = existingMeta;
    const resolvedTools = tools.length > 0 ? tools : [];
    const softwareString =
      resolvedTools.length > 0
        ? resolvedTools.join(", ")
        : typeof existingSoftware === "string" && existingSoftware.trim()
        ? existingSoftware.trim()
        : undefined;

    const assembledProject: ProfileProjectItem = {
      id: projectId,
      title: title.trim(),
      discipline,
      description: description.trim() || "New project created in workspace.",
      versionTag: versionTag.trim() || "v1.0",
      status,
      featured: initialProject?.featured || false,
      coverUrl: coverUrl.trim(),
      coverAlt: coverAlt.trim() || title.trim(),
      tags:
        skills.length > 0
          ? skills.map((s) => s.toLowerCase().replace(/\s+/g, "-"))
          : [discipline.toLowerCase()],
      tools: resolvedTools,
      updatedAt: "Just now",
      likeCount: initialProject?.likeCount || 0,
      commentCount: initialProject?.commentCount || 0,
      collaborators: contributors.map((c) => ({
        name: c.name,
        username:
          c.username ||
          c.name.toLowerCase().replace(/[^a-z0-9]/g, "_"),
        initials:
          c.name
            .split(" ")
            .map((w) => w[0])
            .join("")
            .toUpperCase()
            .slice(0, 2) || "CO",
        tone: "#203B35",
        accent: "#C8BDE0",
        role: c.role,
        url: c.url,
        urlLabel: c.urlLabel,
      })),
      versions: initialProject?.versions || [
        {
          version: versionTag.split(" ")[0] || "v1.0",
          label: "Initial Spark",
          date: "Today",
          status: isPublished ? "Approved" : "Draft",
          note: "Project archived in atelier.",
        },
      ],
      isPublished,
      fullDescription: fullDescription.trim() || undefined,
      background: background.trim() || undefined,
      objectives: objectives.trim() || undefined,
      creativeApproach: creativeApproach.trim() || undefined,
      galleryAssets,
      skills,
      projectType,
      style: style.trim() || undefined,
      duration: duration.trim() || undefined,
      completionDate: completionDate.trim() || undefined,
      canvasDimensions: canvasDimensions.trim() || undefined,
      colorProfile: colorProfile.trim() || undefined,
      externalUrl: externalUrl.trim() || undefined,
      externalUrlLabel: externalUrlLabel.trim() || undefined,
      youtubeUrl: youtubeUrl.trim() || undefined,
      soundCloudUrl: soundCloudUrl.trim() || undefined,
      deployedUrl: externalUrl.trim() || undefined,
      contributors,
      metadata: {
        ...restExistingMeta,
        coverAssetId,
        previewAssetId: coverAssetId,
        fullDescription: fullDescription.trim() || undefined,
        background: background.trim() || undefined,
        objectives: objectives.trim() || undefined,
        creativeApproach: creativeApproach.trim() || undefined,
        projectType,
        style: style.trim() || undefined,
        duration: duration.trim() || undefined,
        completionDate: completionDate.trim() || undefined,
        canvasDimensions: canvasDimensions.trim() || undefined,
        colorProfile: colorProfile.trim() || undefined,
        projectUrl: externalUrl.trim() || undefined,
        externalUrl: externalUrl.trim() || undefined,
        externalUrlLabel: externalUrlLabel.trim() || undefined,
        youtubeUrl: youtubeUrl.trim() || undefined,
        soundCloudUrl: soundCloudUrl.trim() || undefined,
        deployedUrl: externalUrl.trim() || undefined,
        skills,
        tools: resolvedTools,
        software: softwareString,
        galleryAssets,
        credits: contributors,
        contributors,
        isPublished,
        publicationStatus: isPublished ? "Published" : "Draft",
        publishedAt: isPublished ? now : undefined,
      },
    };

    const hasPendingUploads =
      Boolean(pendingCoverFile) || Object.keys(pendingGalleryFiles).length > 0;
    const pendingUploads: PendingProjectUploads | undefined = hasPendingUploads
      ? {
          coverFile: pendingCoverFile,
          galleryFiles: pendingGalleryFiles,
          coverPendingTempId,
        }
      : undefined;

    setIsSubmitting(true);
    setSubmittingAction(action ?? (isPublished ? "publish" : "draft"));
    setErrorNotice(null);
    try {
      await onSubmit(assembledProject, pendingUploads);
      onClose();
    } catch (err) {
      setErrorNotice(
        err instanceof Error && err.message
          ? err.message
          : "Unable to save project. Please try again."
      );
    } finally {
      setIsSubmitting(false);
      setSubmittingAction(null);
    }
  };

  interface NavTabItem {
    key: "basic" | "overview" | "media" | "skills" | "details" | "links";
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }

  const navTabs: NavTabItem[] = [
    { key: "basic", label: "Basic Info", icon: FolderPlus },
    { key: "overview", label: "Overview", icon: FileText },
    { key: "media", label: "Gallery", icon: ImageIcon, badge: galleryAssets.length },
    { key: "skills", label: "Skills & Tools", icon: Wrench },
    { key: "details", label: "Details", icon: Sliders },
    { key: "links", label: "Links & Credits", icon: Users, badge: contributors.length },
  ];

  const isEditing = Boolean(initialProject);
  const initialMeta = (initialProject?.metadata || {}) as Record<string, unknown>;
  const isCurrentlyPublished =
    isEditing &&
    initialProject?.isPublished !== false &&
    initialMeta.publicationStatus !== "Draft" &&
    initialMeta.isPublished !== false;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-3xl rounded-3xl border border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#203B35]/12 bg-[#FAF8F3] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#203B35] text-[#FAF8F3] shadow-sm">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#203B35]">
                {initialProject ? "Manage Creative Project" : "Create New Project"}
              </h2>
              <p className="text-xs text-[#5D635F]">
                Structure project details, media gallery, credits, and public profile visibility.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="flex shrink-0 items-center gap-1 border-b border-[#203B35]/10 bg-[#EFECE2]/50 px-6 py-2 overflow-x-auto scrollbar-none">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  isActive
                    ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                    : "text-[#5D635F] hover:bg-[#FAF8F3] hover:text-[#203B35]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                      isActive ? "bg-white/20 text-white" : "bg-[#203B35]/10 text-[#203B35]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Error Notice */}
        {errorNotice && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{errorNotice}</span>
          </div>
        )}

        {/* Scrollable Tab Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* TAB 1: BASIC INFORMATION */}
          {activeTab === "basic" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Nocturne Flora & Orbit"
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Category / Discipline *
                  </label>
                  <select
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value)}
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  >
                    {DISCIPLINE_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Version Tag
                  </label>
                  <input
                    type="text"
                    value={versionTag}
                    onChange={(e) => setVersionTag(e.target.value)}
                    placeholder="e.g. v2.1 · Exhibition Final"
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs font-mono text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Short Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="A concise summary of the artwork or project displayed on cards..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>

              {/* Cover Image Selector */}
              <div className="space-y-3 pt-2 border-t border-[#203B35]/10">
                <label className="block text-xs font-semibold text-[#203B35]">
                  Cover Image
                </label>

                {/* Preview Thumbnail */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="relative aspect-[16/10] w-36 overflow-hidden rounded-xl border border-[#203B35]/20 bg-[#EFECE2] shrink-0 flex items-center justify-center">
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={coverAlt || title || "Cover preview"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-[#5D635F]/70 gap-1">
                        <ImageIcon className="h-5 w-5" />
                        <span className="text-[10px] font-mono">No Cover</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#203B35]/20 bg-[#EFECE2] px-3.5 py-2 text-xs font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{coverUrl ? "Replace Cover Image" : "Upload Cover Image"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleCoverFileUpload}
                        />
                      </label>
                      {coverUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverUrl("");
                            setCoverAssetId(undefined);
                            setPendingCoverFile(null);
                            setCoverPendingTempId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-2 text-xs font-medium text-[#5D635F] hover:text-rose-700 hover:border-rose-200 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {youtubeUrl && extractYouTubeId(youtubeUrl) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const ytThumb = getYouTubeThumbnail(youtubeUrl);
                            if (ytThumb) { setCoverUrl(ytThumb); setCoverAssetId(undefined); setPendingCoverFile(null); setCoverPendingTempId(null); }
                          }}
                          className="rounded-full px-2.5 py-0.5 text-[10.5px] border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors inline-flex items-center gap-1"
                        >
                          <Film className="h-2.5 w-2.5" />
                          <span>Use YouTube Thumbnail</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PROJECT OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Full Project Description
                </label>
                <textarea
                  rows={4}
                  value={fullDescription}
                  onChange={(e) => setFullDescription(e.target.value)}
                  placeholder="In-depth narrative describing the project theme, concepts, and exploration..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Background &amp; Context
                </label>
                <textarea
                  rows={3}
                  value={background}
                  onChange={(e) => setBackground(e.target.value)}
                  placeholder="Inspirations, historical roots, residency context, or creative problem..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Objectives &amp; Goals
                </label>
                <textarea
                  rows={3}
                  value={objectives}
                  onChange={(e) => setObjectives(e.target.value)}
                  placeholder="Core aims, aesthetic milestones, or experimental hypotheses to test..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Creative Approach &amp; Process
                </label>
                <textarea
                  rows={3}
                  value={creativeApproach}
                  onChange={(e) => setCreativeApproach(e.target.value)}
                  placeholder="Step-by-step techniques, tactile materials, drafting workflow, or software pipelines..."
                  className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* TAB 3: MEDIA & GALLERY */}
          {activeTab === "media" && (
            <div className="space-y-5">
              {/* Adaptive Discipline Guidance Banner */}
              <div className="rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/50 p-4 flex items-start gap-3">
                <div className="h-8 w-8 rounded-xl bg-[#203B35] text-[#FAF8F3] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="h-4 w-4 text-[#9DB5A5]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold text-[#203B35]">
                      {discipline} Media Collection
                    </h4>
                    <span className="font-mono text-[10px] text-[#5D635F] uppercase bg-white/70 px-2 py-0.5 rounded-full border border-[#203B35]/10">
                      Adaptive
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5D635F] leading-relaxed">
                    {discipline === "Video" || discipline === "Animation"
                      ? "CreativeSpace uses YouTube for video hosting. Provide your YouTube URL below to extract the video ID and thumbnail, generating an embedded player that plays directly inside CreativeSpace without redirecting."
                      : discipline === "Music & Audio"
                      ? "CreativeSpace uses SoundCloud for audio hosting. Provide your SoundCloud track URL below to generate an approved embedded player that visitors can play directly within CreativeSpace (with no autoplay)."
                      : discipline === "UI/UX"
                      ? "For web and interface designs, upload UI screenshots to this gallery and enter your deployed live website URL (e.g. Vercel) in the Links & Credits tab."
                      : "Upload high-resolution images or plates to be stored in Supabase Storage. You can also attach YouTube videos, SoundCloud audio, or PDF documents."}
                  </p>
                </div>
              </div>

              {/* Add Media Subtabs */}
              <div className="rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/40 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-sm font-normal text-[#203B35]">
                    Add Asset to Gallery
                  </h3>
                  <div className="flex items-center gap-1 bg-[#FAF8F3] p-1 rounded-full border border-[#203B35]/10 text-xs">
                    {(
                      [
                        { id: "image", label: "Image", icon: ImageIcon },
                        { id: "youtube", label: "YouTube Video", icon: Film },
                        { id: "soundcloud", label: "SoundCloud Audio", icon: Music },
                        { id: "document", label: "Document", icon: FileText },
                      ] as const
                    ).map((sub) => {
                      const Icon = sub.icon;
                      const isActive = mediaSubTab === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setMediaSubTab(sub.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                            isActive
                              ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                              : "text-[#5D635F] hover:text-[#203B35]"
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Subtab 1: Image Asset */}
                {mediaSubTab === "image" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newAssetFileName}
                        onChange={(e) => setNewAssetFileName(e.target.value)}
                        placeholder="Image title or plate label..."
                        className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newAssetUrl}
                        onChange={(e) => setNewAssetUrl(e.target.value)}
                        placeholder="Image URL (or upload local file below)..."
                        className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] font-mono focus:border-[#203B35] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Image File (Supabase Storage)</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleAssetFileUpload}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setNewAssetType("image");
                          handleAddGalleryAsset();
                        }}
                        disabled={!newAssetUrl.trim() && !newAssetFileName.trim()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-40 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Image</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Subtab 2: YouTube Video */}
                {mediaSubTab === "youtube" && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-[#203B35]">
                        YouTube Video URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={tempYouTubeInput}
                          onChange={(e) => setTempYouTubeInput(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                          className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs font-mono text-[#203B35] focus:border-[#203B35] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddYouTubeVideo()}
                          disabled={!extractYouTubeId(tempYouTubeInput)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-40 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Video</span>
                        </button>
                      </div>
                    </div>

                    {/* Live YouTube Extraction & Thumbnail Preview */}
                    {extractYouTubeId(tempYouTubeInput) && (
                      <div className="rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative aspect-video w-24 rounded-lg overflow-hidden bg-black/10 shrink-0 border border-black/10">
                            <img
                              src={getYouTubeThumbnail(tempYouTubeInput, "hq")!}
                              alt="YouTube Thumbnail Preview"
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                              <Play className="h-4 w-4 fill-white text-white" />
                            </div>
                          </div>
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[#203B35] font-semibold truncate">
                              ID: {extractYouTubeId(tempYouTubeInput)}
                            </p>
                            <p className="text-[11px] text-[#5D635F]">
                              Embedded player plays directly inside CreativeSpace.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const yId = extractYouTubeId(tempYouTubeInput);
                            if (yId) {
                              const thumb = getYouTubeThumbnail(yId, "maxres") || getYouTubeThumbnail(yId, "hq") || "";
                              setCoverUrl(thumb);
                              setCoverAlt(`${title.trim() || "Video"} YouTube cover`);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#203B35]/20 bg-[#EFECE2] px-3 py-1.5 text-[11px] font-medium text-[#203B35] hover:bg-[#FAF8F3] transition-colors shrink-0"
                        >
                          <Sparkles className="h-3 w-3 text-[#4E9F76]" />
                          <span>Use as Project Cover</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Subtab 3: SoundCloud Audio */}
                {mediaSubTab === "soundcloud" && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-[#203B35]">
                        SoundCloud Track URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={tempSoundCloudInput}
                          onChange={(e) => setTempSoundCloudInput(e.target.value)}
                          placeholder="https://soundcloud.com/artist/track-name"
                          className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs font-mono text-[#203B35] focus:border-[#203B35] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSoundCloudAudio()}
                          disabled={!isSoundCloudUrl(tempSoundCloudInput)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-40 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Audio</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#5D635F]">
                      SoundCloud audio embeds load with no autoplay. Visitors listen directly inside CreativeSpace.
                    </p>
                  </div>
                )}

                {/* Subtab 4: Documents & Attachments */}
                {mediaSubTab === "document" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newAssetFileName}
                        onChange={(e) => setNewAssetFileName(e.target.value)}
                        placeholder="Document title (e.g. Exhibition Spec Sheet.pdf)..."
                        className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newAssetUrl}
                        onChange={(e) => setNewAssetUrl(e.target.value)}
                        placeholder="Document URL or upload file..."
                        className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] font-mono focus:border-[#203B35] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Local Document (PDF/Zip)</span>
                        <input
                          type="file"
                          accept=".pdf,.zip,.json,.md,.txt"
                          className="hidden"
                          onChange={handleAssetFileUpload}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setNewAssetType("document");
                          handleAddGalleryAsset();
                        }}
                        disabled={!newAssetUrl.trim() && !newAssetFileName.trim()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-40 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Document</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Gallery Assets List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[#203B35]">
                    Exhibition Assets ({galleryAssets.length})
                  </h4>
                  <span className="text-[11px] text-[#5D635F]">
                    Preview, select cover media, and reorder assets
                  </span>
                </div>

                {galleryAssets.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#FAF8F3] p-8 text-center">
                    <ImageIcon className="mx-auto h-6 w-6 text-[#5D635F]/60 mb-2" />
                    <p className="text-xs text-[#5D635F]">
                      No gallery assets added yet. Add images, YouTube video links, SoundCloud audio, or PDF attachments above.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {galleryAssets.map((asset, idx) => {
                      const ytId = asset.youtubeId || (asset.mediaType === "video" ? extractYouTubeId(asset.mediaUrl) : null);
                      const isCover =
                        coverUrl === asset.mediaUrl ||
                        (ytId && coverUrl?.includes(ytId)) ||
                        coverUrl === asset.posterUrl;

                      return (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-3 shadow-sm hover:border-[#203B35]/30 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs text-[#5D635F] w-4 text-center">
                              {idx + 1}
                            </span>

                            <div className="relative h-11 w-11 rounded-xl overflow-hidden bg-[#EFECE2] shrink-0 border border-[#203B35]/10 flex items-center justify-center">
                              {asset.mediaType === "image" ? (
                                <img
                                  src={asset.mediaUrl}
                                  alt={asset.fileName}
                                  className="h-full w-full object-cover"
                                />
                              ) : ytId ? (
                                <div className="relative h-full w-full bg-black">
                                  <img
                                    src={asset.posterUrl || getYouTubeThumbnail(ytId, "hq") || ""}
                                    alt={asset.fileName}
                                    className="h-full w-full object-cover opacity-80"
                                  />
                                  <Play className="absolute inset-0 m-auto h-4 w-4 fill-white text-white" />
                                </div>
                              ) : asset.mediaType === "video" ? (
                                <Film className="h-5 w-5 text-[#203B35]" />
                              ) : asset.mediaType === "audio" ? (
                                <div className="h-full w-full bg-[#E5A93C]/20 flex items-center justify-center">
                                  <Music className="h-5 w-5 text-[#8E5A1C]" />
                                </div>
                              ) : (
                                <FileText className="h-5 w-5 text-[#203B35]" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[#203B35]">
                                {asset.fileName}
                              </p>
                              <div className="flex items-center gap-2 font-mono text-[10px] text-[#5D635F]">
                                {ytId ? (
                                  <span className="text-red-600 font-bold">YOUTUBE</span>
                                ) : isSoundCloudUrl(asset.mediaUrl) ? (
                                  <span className="text-[#8E5A1C] font-bold">SOUNDCLOUD</span>
                                ) : (
                                  <span className="uppercase">{asset.mediaType}</span>
                                )}
                                <span>·</span>
                                <span className="truncate max-w-[180px] sm:max-w-[260px]">
                                  {asset.mediaUrl}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Controls: Select as Cover, Reorder, Preview, Remove */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Cover Media Selector */}
                            {(asset.mediaType === "image" || ytId) && (
                              isCover ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#4E9F76]/15 text-[#203B35] px-2.5 py-1 text-[10.5px] font-semibold border border-[#4E9F76]/30">
                                  <Check className="h-3 w-3 text-[#4E9F76]" />
                                  <span>Cover Media</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetAsCover(asset)}
                                  className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-2.5 py-1 text-[10.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                                >
                                  Set as Cover
                                </button>
                              )
                            )}

                            <button
                              type="button"
                              onClick={() => handleMoveAsset(idx, "up")}
                              disabled={idx === 0}
                              aria-label="Move asset up"
                              className="p-1.5 rounded-lg text-[#5D635F] hover:bg-[#EFECE2] disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveAsset(idx, "down")}
                              disabled={idx === galleryAssets.length - 1}
                              aria-label="Move asset down"
                              className="p-1.5 rounded-lg text-[#5D635F] hover:bg-[#EFECE2] disabled:opacity-30 disabled:hover:bg-transparent"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewingAsset(asset)}
                              aria-label="Preview asset"
                              className="p-1.5 rounded-lg text-[#203B35] hover:bg-[#EFECE2]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAsset(asset.id)}
                              aria-label="Remove asset"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SKILLS & TOOLS/SOFTWARE */}
          {activeTab === "skills" && (
            <div className="space-y-6">
              {/* Skills Demonstrated */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Skills Demonstrated
                  </label>
                  <p className="text-[11px] text-[#5D635F]">
                    Discipline skills displayed in this project (e.g. Botanical Illustration, Visual Hierarchy, Shading).
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSkill();
                      }
                    }}
                    placeholder="Type skill & press Enter or Add..."
                    className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSkill}
                    className="rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                  >
                    Add Skill
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#EFECE2]/70 px-3 py-1 text-xs text-[#203B35]"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        className="text-[#5D635F] hover:text-[#203B35]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {skills.length === 0 && (
                    <span className="text-xs text-[#5D635F]/70 italic">
                      No skills added yet.
                    </span>
                  )}
                </div>
              </div>

              {/* Tools & Software Used */}
              <div className="space-y-3 pt-4 border-t border-[#203B35]/10">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Tools &amp; Software Used
                  </label>
                  <p className="text-[11px] text-[#5D635F]">
                    Software, traditional mediums, hardware rigs, or camera equipment (e.g. Procreate, Cotton Rag, Ableton).
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={toolInput}
                    onChange={(e) => setToolInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTool();
                      }
                    }}
                    placeholder="Type tool / software & press Enter..."
                    className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTool}
                    className="rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                  >
                    Add Tool
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {tools.map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#9DB5A5]/60 bg-[#9DB5A5]/25 px-3 py-1 text-xs text-[#203B35]"
                    >
                      <Wrench className="h-3 w-3 text-[#203B35]/60" />
                      <span>{tool}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTool(tool)}
                        className="text-[#203B35]/60 hover:text-[#203B35]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {tools.length === 0 && (
                    <span className="text-xs text-[#5D635F]/70 italic">
                      No tools added yet.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: OPTIONAL PROJECT DETAILS */}
          {activeTab === "details" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Project Type */}
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1.5">
                    Project Type
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["Personal", "Client", "Academic"] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setProjectType(type)}
                        className={`rounded-xl border py-2 text-xs font-medium transition-colors ${
                          projectType === type
                            ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                            : "border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Status */}
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1.5">
                    Progress Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatus("InProgress")}
                      className={`rounded-xl border py-2 text-xs font-medium transition-colors ${
                        status === "InProgress"
                          ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                          : "border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                      }`}
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus("Completed")}
                      className={`rounded-xl border py-2 text-xs font-medium transition-colors ${
                        status === "Completed"
                          ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                          : "border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                      }`}
                    >
                      Completed
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Visual Style
                  </label>
                  <input
                    type="text"
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    placeholder="e.g. Minimalist Swiss, Surreal Botanical"
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g. 6 weeks, 4 months"
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Completion Date
                  </label>
                  <input
                    type="date"
                    value={completionDate}
                    onChange={(e) => setCompletionDate(e.target.value)}
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Canvas Dimensions
                  </label>
                  <input
                    type="text"
                    value={canvasDimensions}
                    onChange={(e) => setCanvasDimensions(e.target.value)}
                    placeholder="e.g. 3840 × 2160 px, A3"
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Color Profile
                  </label>
                  <input
                    type="text"
                    value={colorProfile}
                    onChange={(e) => setColorProfile(e.target.value)}
                    placeholder="e.g. Display P3, sRGB, CMYK"
                    className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: EXTERNAL LINK & CREDITS/CONTRIBUTORS */}
          {activeTab === "links" && (
            <div className="space-y-6">
              {/* External Project URL with customizable link label */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    External Project Link
                  </label>
                  <p className="text-[11px] text-[#5D635F]">
                    Attach an interactive experience, live repository, or exhibition site.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#5D635F] mb-1 font-mono">
                      Target URL
                    </label>
                    <input
                      type="url"
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://example.com/exhibit"
                      className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs font-mono text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#5D635F] mb-1">
                      Custom Link Label
                    </label>
                    <input
                      type="text"
                      value={externalUrlLabel}
                      onChange={(e) => setExternalUrlLabel(e.target.value)}
                      placeholder="e.g. Live Interactive Experience, Read Monograph"
                      className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Credits & Contributors Section */}
              <div className="space-y-4 pt-4 border-t border-[#203B35]/10">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Credits &amp; Contributors
                  </label>
                  <p className="text-[11px] text-[#5D635F]">
                    Acknowledge fellow creatives, animators, typographers, or sound designers who collaborated.
                  </p>
                </div>

                {/* Add Contributor Row */}
                <div className="rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/40 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={contribName}
                      onChange={(e) => setContribName(e.target.value)}
                      placeholder="Contributor Name *"
                      className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={contribRole}
                      onChange={(e) => setContribRole(e.target.value)}
                      placeholder="Role (e.g. Art Director)"
                      className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                    <input
                      type="url"
                      value={contribUrl}
                      onChange={(e) => setContribUrl(e.target.value)}
                      placeholder="Portfolio / Link URL"
                      className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs font-mono text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={contribUrlLabel}
                      onChange={(e) => setContribUrlLabel(e.target.value)}
                      placeholder="Link Label (e.g. View Portfolio)"
                      className="rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleAddContributor}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Contributor</span>
                    </button>
                  </div>
                </div>

                {/* Contributors List */}
                {contributors.length > 0 && (
                  <div className="space-y-2">
                    {contributors.map((contrib, idx) => (
                      <div
                        key={contrib.id || idx}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] p-3 shadow-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#203B35] text-[#FAF8F3] text-xs font-semibold shrink-0">
                            {contrib.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#203B35]">
                              {contrib.name}
                            </p>
                            <p className="truncate text-[11px] text-[#5D635F]">
                              {contrib.role}
                              {contrib.url && (
                                <span className="ml-2 font-mono text-[10px] text-[#4E9F76]">
                                  ({contrib.urlLabel || "Link attached"})
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveContributor(idx)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Actions Chrome */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#203B35]/12 bg-[#FAF8F3] px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
            >
              Cancel
            </button>
            {initialProject && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`Are you sure you want to delete "${initialProject.title}"?`)) {
                    onDelete(initialProject.id);
                    onClose();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Project</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {(!isEditing || isCurrentlyPublished) && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSaveProject(false, "draft")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50 transition-colors shadow-sm"
              >
                <span>
                  {submittingAction === "draft" ? "Saving..." : "Save as Draft"}
                </span>
              </button>
            )}

            {(!isEditing || !isCurrentlyPublished) && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSaveProject(true, "publish")}
                className={
                  isEditing
                    ? "inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50 transition-colors shadow-sm"
                    : "inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50 transition-colors shadow-sm"
                }
              >
                <Check className="h-3.5 w-3.5 text-[#9DB5A5]" />
                <span>
                  {submittingAction === "publish"
                    ? "Uploading & Publishing..."
                    : "Publish to Profile"}
                </span>
              </button>
            )}

            {isEditing && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSaveProject(isCurrentlyPublished, "save")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50 transition-colors shadow-sm"
              >
                <Check className="h-3.5 w-3.5 text-[#9DB5A5]" />
                <span>
                  {submittingAction === "save" ? "Saving Changes..." : "Save Changes"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Asset Preview Lightbox Modal */}
      {previewingAsset && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={() => setPreviewingAsset(null)}
        >
          <div
            className="relative max-w-2xl w-full rounded-3xl bg-[#FAF8F3] overflow-hidden shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#203B35]/10 pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#5D635F]">
                  {previewingAsset.mediaType}
                </span>
                <h3 className="font-serif text-lg text-[#203B35]">
                  {previewingAsset.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingAsset(null)}
                className="p-1 rounded-full text-[#5D635F] hover:text-[#203B35]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] flex items-center justify-center overflow-hidden rounded-2xl bg-[#162A26]">
              {previewingAsset.mediaType === "image" ? (
                <img
                  src={previewingAsset.mediaUrl}
                  alt={previewingAsset.fileName}
                  className="max-h-[55vh] w-auto object-contain"
                />
              ) : previewingAsset.mediaType === "video" ? (
                previewingAsset.youtubeId || extractYouTubeId(previewingAsset.mediaUrl) ? (
                  <div className="relative aspect-video w-full">
                    <iframe
                      src={getYouTubeEmbedUrl(previewingAsset.youtubeId || previewingAsset.mediaUrl) || undefined}
                      title={previewingAsset.fileName}
                      className="h-full w-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <video
                    src={previewingAsset.mediaUrl}
                    controls
                    className="max-h-[55vh] w-full"
                  />
                )
              ) : previewingAsset.mediaType === "audio" ? (
                previewingAsset.soundCloudUrl || isSoundCloudUrl(previewingAsset.mediaUrl) ? (
                  <div className="w-full bg-[#FAF8F3] p-4">
                    <iframe
                      width="100%"
                      height="166"
                      scrolling="no"
                      frameBorder="no"
                      allow="autoplay"
                      src={getSoundCloudEmbedUrl(previewingAsset.soundCloudUrl || previewingAsset.mediaUrl) || undefined}
                      title={previewingAsset.fileName}
                      className="rounded-xl shadow-sm border-0 w-full"
                    />
                  </div>
                ) : (
                  <div className="p-8 w-full bg-[#FAF8F3]">
                    <audio
                      src={previewingAsset.mediaUrl}
                      controls
                      className="w-full"
                    />
                  </div>
                )
              ) : (
                <div className="p-12 text-center text-[#FAF8F3] space-y-2">
                  <FileText className="mx-auto h-12 w-12 text-[#9DB5A5]" />
                  <p className="text-sm font-medium">{previewingAsset.fileName}</p>
                  <a
                    href={previewingAsset.mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#9DB5A5] underline"
                  >
                    <span>Open Document</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========================================================================= */
/* 2. PUBLISH POST MODAL                                                     */
/* ========================================================================= */

interface PublishPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (post: Partial<ProfilePostItem>) => void;
  availableProjects: ProfileProjectItem[];
  initialPost?: (Partial<ProfilePostItem> & { type?: string; description?: string | null; projectId?: string | null }) | null;
}

export function PublishPostModal({
  isOpen,
  onClose,
  onSubmit,
  availableProjects,
  initialPost,
}: PublishPostModalProps) {
  const [kind, setKind] = useState<ProfilePostItem["kind"]>("Studio Note");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [tagsInput, setTagsInput] = useState("process, gouache");

  React.useEffect(() => {
    if (!isOpen) return;
    if (initialPost) {
      const derivedKind: ProfilePostItem["kind"] =
        initialPost.kind ||
        (initialPost.type === "WorkInProgress"
          ? "Process Log"
          : initialPost.type === "CreativeDiscussion"
          ? "Critique Request"
          : "Studio Note");
      setKind(derivedKind);
      setTitle(initialPost.title || "");
      setContent(initialPost.description || initialPost.content || "");
      setSelectedProjectId(
        initialPost.projectId || initialPost.projectRef?.id || ""
      );
      setTagsInput(
        Array.isArray(initialPost.tags) ? initialPost.tags.join(", ") : ""
      );
    } else {
      setKind("Studio Note");
      setTitle("");
      setContent("");
      setSelectedProjectId("");
      setTagsInput("process, gouache");
    }
  }, [isOpen, initialPost]);

  if (!isOpen) return null;

  const submitWithStatus = (status: "Published" | "Draft") => {
    if (!content.trim()) return;

    const projectRef = availableProjects.find((p) => p.id === selectedProjectId);

    onSubmit({
      id: initialPost?.id || `post-${Date.now()}`,
      kind,
      title: title.trim() || undefined,
      content: content.trim(),
      status,
      createdAt: initialPost?.createdAt || "Just now",
      likeCount: initialPost?.likeCount || 0,
      comments: initialPost?.comments || [],
      tags: tagsInput
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      projectRef: projectRef
        ? {
            id: projectRef.id,
            title: projectRef.title,
            versionTag: projectRef.versionTag,
          }
        : undefined,
    });
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitWithStatus("Published");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9DB5A5]/30 text-[#203B35]">
            <MessageSquarePlus className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-normal text-[#203B35]">
              Publish Studio Post
            </h2>
            <p className="text-xs text-[#5D635F]">
              Share insights, sketchbook updates, or solicit peer critique.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1.5">
              Post Kind
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["Studio Note", "Process Log", "Critique Request"] as const).map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`rounded-xl border py-2 text-xs font-medium transition-colors ${
                      kind === k
                        ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                        : "border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                    }`}
                  >
                    {k}
                  </button>
                )
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Headline / Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Observations on nocturnal palette contrast..."
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Content *
            </label>
            <textarea
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What are you currently exploring or looking for feedback on?"
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#203B35] mb-1">
                Link to Project (Optional)
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
              >
                <option value="">No linked project</option>
                {availableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#203B35] mb-1">
                Tags (Comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => submitWithStatus("Draft")}
              className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
            >
              Save Draft
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
            >
              {initialPost ? "Save Changes" : "Publish Post"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* 3. CREATE SERVICE MODAL                                                   */
/* ========================================================================= */

interface CreateServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (service: Partial<ProfileServiceItem>) => Promise<void> | void;
  onDelete?: (serviceId: string) => void;
  initialService?: ProfileServiceItem | null;
}

type ServiceModalTab = "core" | "pricing" | "timeslots";
type ServiceChargeUnit = "project" | "deliverable" | "hourly" | "day" | "session";

const SERVICE_COVER_PRESETS = [
  { label: "Illustration", url: "/images/landing/artwork-illustration.jpg" },
  { label: "Photography", url: "/images/landing/artwork-photography.jpg" },
  { label: "Graphic Design", url: "/images/landing/artwork-graphic-design.jpg" },
  { label: "Animation", url: "/images/landing/artwork-animation.jpg" },
  { label: "Ceramics", url: "/images/landing/artwork-ceramics.jpg" },
  { label: "Writing", url: "/images/landing/artwork-writing.jpg" },
  { label: "UI/UX", url: "/images/landing/artwork-uiux.jpg" },
  { label: "Digital Art", url: "/images/landing/artwork-digital-art.jpg" },
];

const SERVICE_CURRENCY_CATALOG: { code: string; symbol: string; name: string }[] = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "NPR", symbol: "Rs", name: "Nepalese Rupee" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "CHF", symbol: "CHF", name: "Swiss Franc" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar" },
  { code: "SEK", symbol: "kr", name: "Swedish Krona" },
];

const SERVICE_CHARGE_UNITS: {
  id: ServiceChargeUnit;
  label: string;
  hint: string;
  placeholder: string;
  supportsTimedSlot?: boolean;
}[] = [
  {
    id: "project",
    label: "Per Project",
    hint: "Full commission or creative package",
    placeholder: "e.g. 1-2 weeks",
  },
  {
    id: "deliverable",
    label: "Per Deliverable",
    hint: "Per artwork, track, page, or piece",
    placeholder: "e.g. Per finished artwork · 5-day turnaround",
  },
  {
    id: "hourly",
    label: "Hourly Rate",
    hint: "Billed by studio or consulting hour",
    placeholder: "e.g. Per hour · billed in 1h increments",
    supportsTimedSlot: true,
  },
  {
    id: "day",
    label: "Day Rate",
    hint: "Shoots, workshops, or studio days",
    placeholder: "e.g. Full 8-hour studio day",
  },
  {
    id: "session",
    label: "Timed Session",
    hint: "Live calls, shoots, or 1:1 sessions",
    placeholder: "e.g. 60 min live session",
    supportsTimedSlot: true,
  },
];

const REVISION_PRESETS = [
  "1 revision round",
  "2 structured review rounds",
  "3 review rounds",
  "Unlimited minor tweaks",
];

function inferChargeUnit(estimated?: string, durationMins?: number): ServiceChargeUnit {
  const lower = (estimated || "").toLowerCase();
  if (lower.includes("hour") || lower.includes("/hr")) return "hourly";
  if (lower.includes("day")) return "day";
  if (
    lower.includes("deliverable") ||
    lower.includes("piece") ||
    lower.includes("item") ||
    lower.includes("artwork") ||
    lower.includes("track")
  ) {
    return "deliverable";
  }
  if (lower.includes("min") || lower.includes("session") || (durationMins && lower === "")) {
    return "session";
  }
  return "project";
}

function getCurrencyMeta(code: string): { code: string; symbol: string; name: string } | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const found = SERVICE_CURRENCY_CATALOG.find((c) => c.code === normalized);
  if (found) return found;
  return { code: normalized, symbol: normalized, name: normalized };
}

export function CreateServiceModal({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  initialService,
}: CreateServiceModalProps) {
  const [activeTab, setActiveTab] = useState<ServiceModalTab>("core");

  // Tab 1: Core Offering (no pre-filled defaults for new services)
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverAlt, setCoverAlt] = useState("");
  const [coverBroken, setCoverBroken] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [shortDesc, setShortDesc] = useState("");
  const [fullDescription, setFullDescription] = useState("");

  // Tab 2: Pricing & Deliverables (no pre-filled defaults for new services)
  const [pricingModel, setPricingModel] =
    useState<ProfileServiceItem["pricingModel"] | "">("");
  const [chargeUnit, setChargeUnit] = useState<ServiceChargeUnit | "">("");
  const [priceAmount, setPriceAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [isCustomCurrency, setIsCustomCurrency] = useState(false);
  const [estimatedDuration, setEstimatedDuration] = useState("");
  const [includeTimedSlot, setIncludeTimedSlot] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState("");
  const [revisionsIncluded, setRevisionsIncluded] = useState("");
  const [deliverables, setDeliverables] = useState<string[]>([]);
  const [deliverableInput, setDeliverableInput] = useState("");
  const [isPublished, setIsPublished] = useState(true);

  // Tab 3: Time Slots & Booking Visibility
  const [timeSlots, setTimeSlots] = useState<CreatorTimeSlotConfig[]>([]);
  const [customSlotTitle, setCustomSlotTitle] = useState("");
  const [customSlotMode, setCustomSlotMode] = useState<"timed" | "async">("timed");
  const [customStartTime, setCustomStartTime] = useState("");
  const [customEndTime, setCustomEndTime] = useState("");
  const [customSlotFormatTag, setCustomSlotFormatTag] = useState("");
  const [customSlotDescription, setCustomSlotDescription] = useState("");

  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  React.useEffect(() => {
    if (!isOpen) return;
    setActiveTab("core");
    setErrorNotice(null);
    setFieldErrors({});
    setCoverBroken(false);
    setDeliverableInput("");
    setCustomSlotTitle("");
    setCustomSlotMode("timed");
    setCustomStartTime("");
    setCustomEndTime("");
    setCustomSlotFormatTag("");
    setCustomSlotDescription("");
    setIsSubmitting(false);

    if (initialService) {
      const normalizedCurr = (initialService.currency || "").toUpperCase();
      const inCatalog = SERVICE_CURRENCY_CATALOG.some((c) => c.code === normalizedCurr);
      const inferredUnit = inferChargeUnit(
        initialService.estimatedDuration,
        initialService.durationMinutes
      );

      setTitle(initialService.title || "");
      setCategory(initialService.category || "");
      setCoverUrl(initialService.coverUrl || "");
      setCoverAlt(initialService.coverAlt || "");
      setShortDesc(initialService.shortDescription || "");
      setFullDescription(initialService.fullDescription || "");
      setPricingModel(initialService.pricingModel || "");
      setChargeUnit(inferredUnit);
      setPriceAmount(
        typeof initialService.priceAmount === "number"
          ? String(initialService.priceAmount)
          : ""
      );
      setCurrency(normalizedCurr);
      setIsCustomCurrency(Boolean(normalizedCurr && !inCatalog));
      setEstimatedDuration(initialService.estimatedDuration || "");
      setIncludeTimedSlot(inferredUnit === "session" || Boolean(initialService.durationMinutes && inferredUnit === "hourly"));
      setDurationMinutes(
        typeof initialService.durationMinutes === "number" && initialService.durationMinutes > 0
          ? String(initialService.durationMinutes)
          : ""
      );
      setRevisionsIncluded(initialService.revisionsIncluded || "");
      setDeliverables(
        Array.isArray(initialService.deliverables) ? initialService.deliverables : []
      );
      const parsedSlots = parseServiceTimeSlots(initialService.availabilitySlots);
      setTimeSlots(
        parsedSlots.length > 0
          ? parsedSlots
          : PRESET_BOOKING_TIME_SLOTS.map((slot) => ({
              ...slot,
              visible: true,
              isPreset: true,
            }))
      );
      setIsPublished(initialService.isPublished ?? true);
    } else {
      setTitle("");
      setCategory("");
      setCoverUrl("");
      setCoverAlt("");
      setShortDesc("");
      setFullDescription("");
      setPricingModel("");
      setChargeUnit("");
      setPriceAmount("");
      setCurrency("");
      setIsCustomCurrency(false);
      setEstimatedDuration("");
      setIncludeTimedSlot(false);
      setDurationMinutes("");
      setRevisionsIncluded("");
      setDeliverables([]);
      setTimeSlots([]);
      setIsPublished(true);
    }
  }, [isOpen, initialService]);

  if (!isOpen) return null;

  const categoryOptions =
    category && !DISCIPLINE_OPTIONS.includes(category)
      ? [category, ...DISCIPLINE_OPTIONS]
      : DISCIPLINE_OPTIONS;

  const currencyMeta = getCurrencyMeta(currency);
  const parsedPrice = priceAmount.trim() === "" ? NaN : Number(priceAmount);
  const formattedRatePreview = Number.isFinite(parsedPrice)
    ? parsedPrice.toLocaleString()
    : "--";
  const activeUnitConfig =
    SERVICE_CHARGE_UNITS.find((u) => u.id === chargeUnit) || null;

  const handleSelectChargeUnit = (nextUnit: ServiceChargeUnit) => {
    const nextConfig = SERVICE_CHARGE_UNITS.find((u) => u.id === nextUnit);
    setChargeUnit(nextUnit);
    clearFieldError("chargeUnit");

    if (nextUnit === "session") {
      setIncludeTimedSlot(true);
    } else if (!nextConfig?.supportsTimedSlot) {
      setIncludeTimedSlot(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorNotice("Cover artwork must be an image (PNG, JPG, WebP, or GIF).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorNotice("Cover image must be under 8 MB.");
      return;
    }

    setIsUploadingCover(true);
    setErrorNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await fetch("/api/services/cover", {
        method: "POST",
        body: formData,
      });
      const uploadJson = await uploadRes.json().catch(() => null);
      const uploadedCoverUrl = uploadJson?.data?.coverUrl;
      if (!uploadRes.ok || !uploadedCoverUrl) {
        throw new Error(uploadJson?.error?.message || "Failed to upload cover artwork.");
      }

      setCoverUrl(uploadedCoverUrl);
      setCoverBroken(false);
      clearFieldError("coverUrl");
      if (!coverAlt.trim()) {
        setCoverAlt(file.name.replace(/\.[^/.]+$/, ""));
      }
    } catch (err) {
      setErrorNotice(
        err instanceof Error && err.message
          ? err.message
          : "Failed to upload cover image. Please try another file or paste an HTTPS image URL."
      );
    } finally {
      setIsUploadingCover(false);
      e.target.value = "";
    }
  };

  const addDeliverable = (value?: string) => {
    const item = (value ?? deliverableInput).trim();
    if (!item || item.length > 200) return;
    if (deliverables.length >= 25) {
      setErrorNotice("Services can list at most 25 deliverables.");
      return;
    }
    if (!deliverables.includes(item)) {
      setDeliverables((prev) => [...prev, item]);
      clearFieldError("deliverables");
    }
    if (value === undefined) setDeliverableInput("");
    setErrorNotice(null);
  };

  const removeDeliverable = (idx: number) => {
    setDeliverables((prev) => prev.filter((_, i) => i !== idx));
  };

  const togglePresetSlot = (preset: (typeof PRESET_BOOKING_TIME_SLOTS)[number]) => {
    setTimeSlots((prev) => {
      const exists = prev.some((slot) => slot.id === preset.id);
      if (exists) {
        return prev.filter((slot) => slot.id !== preset.id);
      }
      return [
        ...prev,
        {
          ...preset,
          visible: true,
          isPreset: true,
        },
      ];
    });
    clearFieldError("timeSlots");
    setErrorNotice(null);
  };

  const toggleSlotVisibility = (slotId: string) => {
    setTimeSlots((prev) =>
      prev.map((slot) =>
        slot.id === slotId ? { ...slot, visible: !slot.visible } : slot
      )
    );
    clearFieldError("timeSlots");
    setErrorNotice(null);
  };

  const removeTimeSlot = (slotId: string) => {
    setTimeSlots((prev) => prev.filter((slot) => slot.id !== slotId));
    clearFieldError("timeSlots");
  };

  const addCustomTimeSlot = () => {
    const trimmedTitle = customSlotTitle.trim();
    if (trimmedTitle.length < 2) {
      setFieldErrors((prev) => ({
        ...prev,
        customSlotTitle: "Enter a time slot title (at least 2 characters).",
      }));
      return;
    }

    let resolvedRange = "Milestone Day · Asynchronous";
    if (customSlotMode === "timed") {
      const built = buildTimeRangeLabel(customStartTime, customEndTime);
      if (!built) {
        setFieldErrors((prev) => ({
          ...prev,
          customSlotTime:
            "Select a valid start and end time (end time must be later than start time).",
        }));
        return;
      }
      resolvedRange = built;
    }

    if (timeSlots.length >= 30) {
      setErrorNotice("Services can configure at most 30 time slots.");
      return;
    }

    const newSlot: CreatorTimeSlotConfig = {
      id: `slot-custom-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      title: trimmedTitle.slice(0, 60),
      timeRange: resolvedRange,
      formatTag:
        customSlotFormatTag.trim().slice(0, 30) ||
        (customSlotMode === "async" ? "Async Studio" : "Live Studio Call"),
      description:
        customSlotDescription.trim().slice(0, 120) ||
        (customSlotMode === "async"
          ? "Asynchronous kickoff review on the selected date without a fixed live call."
          : "Creator-scheduled creative session window for briefing and milestone alignment."),
      visible: true,
      isPreset: false,
    };

    setTimeSlots((prev) => [...prev, newSlot]);
    setCustomSlotTitle("");
    setCustomStartTime("");
    setCustomEndTime("");
    setCustomSlotFormatTag("");
    setCustomSlotDescription("");
    clearFieldError("customSlotTitle");
    clearFieldError("customSlotTime");
    clearFieldError("timeSlots");
    setErrorNotice(null);
  };

  const validateCoreTab = (): { errors: Record<string, string>; firstMessage: string | null } => {
    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const trimmedCategory = category.trim();
    const trimmedShort = shortDesc.trim();
    const trimmedFull = fullDescription.trim();
    const trimmedCover = coverUrl.trim();

    if (trimmedTitle.length < 2) {
      errors.title = "Service title is required (minimum 2 characters).";
    } else if (trimmedTitle.length > 120) {
      errors.title = "Service title cannot exceed 120 characters.";
    }
    if (!trimmedCategory) {
      errors.category = "Please select a discipline / category.";
    }
    if (trimmedCover.length > 2048) {
      errors.coverUrl = "Cover image URL cannot exceed 2048 characters.";
    }
    if (trimmedShort.length < 10) {
      errors.shortDesc = "Short summary is required (minimum 10 characters).";
    }
    if (trimmedFull.length < 10) {
      errors.fullDescription = "Full scope & process is required (minimum 10 characters).";
    }

    const firstKey = Object.keys(errors)[0];
    return {
      errors,
      firstMessage: firstKey ? errors[firstKey] : null,
    };
  };

  const validatePricingTab = (): { errors: Record<string, string>; firstMessage: string | null } => {
    const errors: Record<string, string> = {};
    const trimmedCurrency = currency.trim().toUpperCase();
    const numericPrice = priceAmount.trim() === "" ? NaN : Number(priceAmount);
    const trimmedScope = estimatedDuration.trim();
    const trimmedRevisions = revisionsIncluded.trim();
    const parsedSlotMins = durationMinutes.trim() === "" ? NaN : Number(durationMinutes);

    if (!pricingModel) {
      errors.pricingModel = "Please select a pricing model.";
    }
    if (!chargeUnit) {
      errors.chargeUnit = "Please choose how you charge.";
    }
    if (!trimmedCurrency || !/^[A-Z]{3,6}$/.test(trimmedCurrency)) {
      errors.currency = "Currency is required (3 to 6 letter ISO code, e.g. USD, EUR, NPR).";
    }
    if (
      priceAmount.trim() === "" ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0 ||
      numericPrice > 10_000_000
    ) {
      errors.priceAmount = "Rate amount is required (between 0 and 10,000,000).";
    }
    if (!trimmedScope) {
      errors.estimatedDuration = "Turnaround / billing scope is required.";
    }
    if (
      includeTimedSlot &&
      (!Number.isInteger(parsedSlotMins) || parsedSlotMins < 5 || parsedSlotMins > 1440)
    ) {
      errors.durationMinutes = "Timed session length must be between 5 and 1440 minutes.";
    }
    if (!trimmedRevisions) {
      errors.revisionsIncluded = "Revisions included is required.";
    }
    if (deliverables.length === 0) {
      errors.deliverables = "Add at least one client deliverable.";
    }

    const firstKey = Object.keys(errors)[0];
    return {
      errors,
      firstMessage: firstKey ? errors[firstKey] : null,
    };
  };

  const validateTimeSlotsTab = (): { errors: Record<string, string>; firstMessage: string | null } => {
    const errors: Record<string, string> = {};
    const visibleSlots = timeSlots.filter((slot) => slot.visible);
    if (timeSlots.length === 0) {
      errors.timeSlots = "Select at least one studio preset or create a custom time slot.";
    } else if (visibleSlots.length === 0) {
      errors.timeSlots =
        "Mark at least one time slot as visible so clients can pick a window when booking.";
    }
    const firstKey = Object.keys(errors)[0];
    return {
      errors,
      firstMessage: firstKey ? errors[firstKey] : null,
    };
  };

  const handleNextStep = () => {
    if (activeTab === "core") {
      const coreValidation = validateCoreTab();
      if (coreValidation.firstMessage) {
        setFieldErrors((prev) => ({ ...prev, ...coreValidation.errors }));
        setErrorNotice(coreValidation.firstMessage);
        return;
      }
      setErrorNotice(null);
      setActiveTab("pricing");
      return;
    }

    if (activeTab === "pricing") {
      const pricingValidation = validatePricingTab();
      if (pricingValidation.firstMessage) {
        setFieldErrors((prev) => ({ ...prev, ...pricingValidation.errors }));
        setErrorNotice(pricingValidation.firstMessage);
        return;
      }
      setErrorNotice(null);
      setActiveTab("timeslots");
    }
  };

  const saveService = async (publishOverride?: boolean) => {
    const coreValidation = validateCoreTab();
    const pricingValidation = validatePricingTab();
    const timeSlotsValidation = validateTimeSlotsTab();
    const allErrors = {
      ...coreValidation.errors,
      ...pricingValidation.errors,
      ...timeSlotsValidation.errors,
    };

    if (coreValidation.firstMessage) {
      setFieldErrors(allErrors);
      setActiveTab("core");
      setErrorNotice(coreValidation.firstMessage);
      return;
    }

    if (pricingValidation.firstMessage) {
      setFieldErrors(allErrors);
      setActiveTab("pricing");
      setErrorNotice(pricingValidation.firstMessage);
      return;
    }

    if (timeSlotsValidation.firstMessage) {
      setFieldErrors(allErrors);
      setActiveTab("timeslots");
      setErrorNotice(timeSlotsValidation.firstMessage);
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedCategory = category.trim();
    const trimmedShort = shortDesc.trim();
    const trimmedFull = fullDescription.trim();
    const trimmedCover = coverUrl.trim();
    const trimmedCurrency = currency.trim().toUpperCase();
    const numericPrice = Number(priceAmount);
    const parsedSlotMins = Number(durationMinutes);
    const nextPublished =
      typeof publishOverride === "boolean" ? publishOverride : isPublished;

    setFieldErrors({});
    setErrorNotice(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        id: initialService?.id || `srv-${Date.now()}`,
        title: trimmedTitle,
        category: trimmedCategory,
        shortDescription: trimmedShort,
        fullDescription: trimmedFull,
        coverUrl: trimmedCover || "",
        coverAlt: coverAlt.trim() || trimmedTitle,
        pricingModel: pricingModel as ProfileServiceItem["pricingModel"],
        priceAmount: numericPrice,
        currency: trimmedCurrency,
        estimatedDuration: estimatedDuration.trim(),
        durationMinutes: includeTimedSlot
          ? Math.round(parsedSlotMins)
          : initialService?.durationMinutes,
        bufferMinutes: initialService?.bufferMinutes ?? 0,
        minNoticeHours: initialService?.minNoticeHours ?? 24,
        maxAdvanceDays: initialService?.maxAdvanceDays ?? 60,
        availabilityStatus: initialService?.availabilityStatus || "Available",
        availabilityDetail:
          initialService?.availabilityDetail || "Booking active slots this quarter",
        sessionFormat: initialService?.sessionFormat || "Remote / Async",
        minNotice: initialService?.minNotice || "24 hours notice",
        revisionsIncluded: revisionsIncluded.trim(),
        deliverables,
        availabilitySlots: serializeServiceTimeSlots(timeSlots),
        isPublished: nextPublished,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleSlotCount = timeSlots.filter((slot) => slot.visible).length;

  const navTabs: {
    key: ServiceModalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: "core", label: "Core Offering", icon: Briefcase },
    {
      key: "pricing",
      label: "Pricing & Deliverables",
      icon: Tag,
      badge: deliverables.length,
    },
    {
      key: "timeslots",
      label: "Time Slot",
      icon: Clock,
      badge: visibleSlotCount,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl rounded-3xl border border-[#203B35]/20 bg-[#FAF8F3] text-[#203B35] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#203B35]/12 bg-[#FAF8F3] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#203B35] text-[#FAF8F3] shadow-sm">
              <Briefcase className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#203B35] truncate">
                  {initialService ? "Edit Creative Service" : "New Creative Service"}
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium border ${
                    isPublished
                      ? "bg-[#9DB5A5]/20 border-[#203B35]/15 text-[#203B35]"
                      : "bg-[#EFECE2] border-[#203B35]/15 text-[#5D635F]"
                  }`}
                >
                  {isPublished ? "Live on Profile" : "Private Draft"}
                </span>
              </div>
              <p className="text-xs text-[#5D635F] truncate">
                Package your offering, rates, and client deliverables for booking requests. Fields marked * are required.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close service modal"
            className="rounded-full p-2 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Tab Pill Navigation Bar */}
        <div className="flex shrink-0 items-center gap-1.5 border-b border-[#203B35]/10 bg-[#EFECE2]/50 px-6 py-2.5 overflow-x-auto scrollbar-none">
          {navTabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  isActive
                    ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                    : "text-[#5D635F] hover:bg-[#FAF8F3] hover:text-[#203B35]"
                }`}
              >
                <span
                  className={`font-mono text-[10px] ${
                    isActive ? "text-[#9DB5A5]" : "text-[#5D635F]/70"
                  }`}
                >
                  0{idx + 1}
                </span>
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-[#203B35]/10 text-[#203B35]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Error Banner */}
        {errorNotice && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{errorNotice}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form
          id="create-service-modal-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void saveService();
          }}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
        >
          {/* TAB 1: CORE OFFERING */}
          {activeTab === "core" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Service Title <span className="text-[#ae361c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    aria-required="true"
                    maxLength={120}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      clearFieldError("title");
                    }}
                    placeholder="e.g. Editorial Cover Series & Spot Plates"
                    className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none ${
                      fieldErrors.title
                        ? "border-[#ae361c] focus:border-[#ae361c]"
                        : "border-[#203B35]/20 focus:border-[#203B35]"
                    }`}
                  />
                  {fieldErrors.title && (
                    <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.title}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    Discipline / Category <span className="text-[#ae361c]">*</span>
                  </label>
                  <select
                    required
                    aria-required="true"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      clearFieldError("category");
                    }}
                    className={`w-full rounded-xl border bg-[#FAF8F3] px-3 py-2.5 text-xs focus:outline-none ${
                      category ? "text-[#203B35]" : "text-[#5D635F]"
                    } ${
                      fieldErrors.category
                        ? "border-[#ae361c] focus:border-[#ae361c]"
                        : "border-[#203B35]/20 focus:border-[#203B35]"
                    }`}
                  >
                    <option value="" disabled>
                      Select discipline...
                    </option>
                    {categoryOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.category}</p>
                  )}
                </div>
              </div>

              {/* Cover Artwork Picker & Preview */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/45 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#203B35]">
                      Cover Artwork <span className="font-normal text-[#5D635F]">(optional)</span>
                    </label>
                    <p className="text-[11px] text-[#5D635F]">
                      Pick a studio preset, upload artwork, or paste a cover image URL.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {coverUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverUrl("");
                          setCoverAlt("");
                          setCoverBroken(false);
                        }}
                        className="rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1.5 text-[11px] font-medium text-[#5D635F] hover:text-[#ae361c] transition-colors"
                      >
                        Clear
                      </button>
                    )}
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-[11px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors">
                      <Upload className="h-3 w-3" />
                      <span>{isUploadingCover ? "Uploading..." : "Upload Image"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingCover}
                        onChange={handleCoverUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                  <div className="relative aspect-[16/10] w-full sm:w-44 shrink-0 overflow-hidden rounded-xl border border-dashed border-[#203B35]/20 bg-[#EFECE2]">
                    {coverUrl && !coverBroken ? (
                      <img
                        src={coverUrl}
                        alt={coverAlt || title || "Service cover preview"}
                        onError={() => setCoverBroken(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center text-[#5D635F]">
                        <ImageIcon className="h-5 w-5 text-[#203B35]/50" />
                        <span className="font-mono text-[10px]">No cover selected</span>
                      </div>
                    )}
                    {category && (
                      <span className="absolute top-2 left-2 rounded-full bg-[#FAF8F3]/95 px-2 py-0.5 text-[10px] font-medium text-[#203B35] border border-[#203B35]/10">
                        {category}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-2.5">
                    <div>
                      <p className="text-[11px] font-medium text-[#5D635F] mb-1.5">
                        Studio Presets
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SERVICE_COVER_PRESETS.map((preset) => {
                          const isSelected = coverUrl === preset.url;
                          return (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() => {
                                setCoverUrl(preset.url);
                                setCoverBroken(false);
                                if (!coverAlt.trim()) setCoverAlt(`${preset.label} studio cover`);
                              }}
                              title={preset.label}
                              className={`group relative aspect-[16/10] overflow-hidden rounded-lg border transition-all ${
                                isSelected
                                  ? "border-[#203B35] ring-2 ring-[#203B35]/30"
                                  : "border-[#203B35]/15 hover:border-[#203B35]/40"
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="h-full w-full object-cover"
                              />
                              <span className="sr-only">{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={coverUrl}
                        onChange={(e) => {
                          setCoverUrl(e.target.value);
                          setCoverBroken(false);
                          clearFieldError("coverUrl");
                        }}
                        placeholder="Paste image URL (https://...)"
                        className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 font-mono text-[11px] text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={240}
                        value={coverAlt}
                        onChange={(e) => setCoverAlt(e.target.value)}
                        placeholder="Cover alt text for accessibility"
                        className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-1.5 text-[11px] text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#203B35]">
                    Short Summary <span className="text-[#ae361c]">*</span>
                  </label>
                  <span className="font-mono text-[10px] text-[#5D635F]">
                    {shortDesc.trim().length > 0 && shortDesc.trim().length < 10
                      ? `${shortDesc.trim().length}/10 min chars`
                      : `${shortDesc.length}/300`}
                  </span>
                </div>
                <textarea
                  rows={2}
                  required
                  aria-required="true"
                  maxLength={300}
                  value={shortDesc}
                  onChange={(e) => {
                    setShortDesc(e.target.value);
                    clearFieldError("shortDesc");
                  }}
                  placeholder="One or two concise sentences shown directly on your service card (min 10 chars)."
                  className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none leading-relaxed ${
                    fieldErrors.shortDesc
                      ? "border-[#ae361c] focus:border-[#ae361c]"
                      : "border-[#203B35]/20 focus:border-[#203B35]"
                  }`}
                />
                {fieldErrors.shortDesc && (
                  <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.shortDesc}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#203B35]">
                    Full Scope &amp; Process <span className="text-[#ae361c]">*</span>
                  </label>
                  <span className="font-mono text-[10px] text-[#5D635F]">
                    {fullDescription.trim().length > 0 &&
                    fullDescription.trim().length < 10
                      ? `${fullDescription.trim().length}/10 min chars`
                      : `${fullDescription.length}/4000`}
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  aria-required="true"
                  maxLength={4000}
                  value={fullDescription}
                  onChange={(e) => {
                    setFullDescription(e.target.value);
                    clearFieldError("fullDescription");
                  }}
                  placeholder="Describe creative stages, kickoff briefing, art direction depth, and ideal client fit (min 10 chars)..."
                  className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none leading-relaxed ${
                    fieldErrors.fullDescription
                      ? "border-[#ae361c] focus:border-[#ae361c]"
                      : "border-[#203B35]/20 focus:border-[#203B35]"
                  }`}
                />
                {fieldErrors.fullDescription && (
                  <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.fullDescription}</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PRICING & DELIVERABLES */}
          {activeTab === "pricing" && (
            <div className="space-y-4">
              {/* Universal Charging Structure */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/45 p-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1.5">
                    Pricing Model <span className="text-[#ae361c]">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          value: "Fixed price" as const,
                          hint: "Exact rate upfront for the defined scope",
                        },
                        {
                          value: "Starting at" as const,
                          hint: "Base rate; final quote scales with scope",
                        },
                      ] as const
                    ).map((option) => {
                      const active = pricingModel === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => {
                            setPricingModel(option.value);
                            clearFieldError("pricingModel");
                          }}
                          className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                            active
                              ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3] shadow-sm"
                              : fieldErrors.pricingModel
                              ? "border-[#ae361c] bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                              : "border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                          }`}
                        >
                          <div className="text-xs font-semibold">{option.value}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? "text-[#FAF8F3]/75" : "text-[#5D635F]"
                            }`}
                          >
                            {option.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.pricingModel && (
                    <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.pricingModel}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#203B35] mb-1">
                    How You Charge <span className="text-[#ae361c]">*</span>
                  </label>
                  <p className="text-[11px] text-[#5D635F] mb-2">
                    Pick the unit that matches your practice — whether per project, piece, day, hour, or timed session.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SERVICE_CHARGE_UNITS.map((unit) => {
                      const active = chargeUnit === unit.id;
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() => handleSelectChargeUnit(unit.id)}
                          title={unit.hint}
                          className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-all ${
                            active
                              ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3] shadow-sm"
                              : fieldErrors.chargeUnit
                              ? "border-[#ae361c] bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                              : "border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                          }`}
                        >
                          {unit.label}
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.chargeUnit && (
                    <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.chargeUnit}</p>
                  )}
                </div>

                {/* Currency & Rate Amount */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-[#203B35] mb-1">
                      Currency <span className="text-[#ae361c]">*</span>
                    </label>
                    <div className="relative">
                      <Globe className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#5D635F]" />
                      <select
                        required
                        aria-required="true"
                        value={
                          isCustomCurrency
                            ? "CUSTOM"
                            : currencyMeta?.code || ""
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          clearFieldError("currency");
                          if (val === "CUSTOM") {
                            setIsCustomCurrency(true);
                            setCurrency("");
                          } else {
                            setIsCustomCurrency(false);
                            setCurrency(val);
                          }
                        }}
                        className={`w-full rounded-xl border bg-[#FAF8F3] pl-8 pr-3 py-2.5 text-xs focus:outline-none ${
                          currency || isCustomCurrency ? "text-[#203B35]" : "text-[#5D635F]"
                        } ${
                          fieldErrors.currency
                            ? "border-[#ae361c] focus:border-[#ae361c]"
                            : "border-[#203B35]/20 focus:border-[#203B35]"
                        }`}
                      >
                        <option value="" disabled>
                          Select currency...
                        </option>
                        {SERVICE_CURRENCY_CATALOG.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} ({c.symbol}) — {c.name}
                          </option>
                        ))}
                        <option value="CUSTOM">Other ISO Code (Custom)...</option>
                      </select>
                    </div>
                    {isCustomCurrency && (
                      <input
                        type="text"
                        maxLength={6}
                        value={currency}
                        onChange={(e) => {
                          setCurrency(
                            e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase()
                          );
                          clearFieldError("currency");
                        }}
                        placeholder="ISO code e.g. AED, KRW, BRL"
                        className="mt-2 w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 font-mono text-xs uppercase text-[#203B35] focus:border-[#203B35] focus:outline-none"
                      />
                    )}
                    {fieldErrors.currency && (
                      <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.currency}</p>
                    )}
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-[#203B35] mb-1">
                      Rate Amount <span className="text-[#ae361c]">*</span>
                    </label>
                    <div
                      className={`flex items-center overflow-hidden rounded-xl border bg-[#FAF8F3] ${
                        fieldErrors.priceAmount
                          ? "border-[#ae361c] focus-within:border-[#ae361c]"
                          : "border-[#203B35]/20 focus-within:border-[#203B35]"
                      }`}
                    >
                      <span className="shrink-0 border-r border-[#203B35]/10 bg-[#EFECE2]/70 px-3 py-2.5 font-mono text-xs font-semibold text-[#203B35]">
                        {currencyMeta?.symbol || "--"}
                      </span>
                      <input
                        type="number"
                        required
                        aria-required="true"
                        min={0}
                        max={10000000}
                        step="any"
                        value={priceAmount}
                        onChange={(e) => {
                          setPriceAmount(e.target.value);
                          clearFieldError("priceAmount");
                        }}
                        placeholder="Enter amount"
                        className="w-full bg-transparent px-3 py-2.5 font-mono text-xs text-[#203B35] placeholder:font-sans placeholder:text-[#5D635F]/60 focus:outline-none"
                      />
                      <span className="shrink-0 pr-3 font-mono text-[10.5px] text-[#5D635F]">
                        {currencyMeta?.code || "---"}
                      </span>
                    </div>
                    {fieldErrors.priceAmount && (
                      <p className="mt-1 text-[11px] text-[#ae361c]">{fieldErrors.priceAmount}</p>
                    )}
                  </div>
                </div>

                {/* Turnaround / Billing Scope + Optional Timed Length */}
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#203B35] mb-1">
                      Turnaround / Billing Scope <span className="text-[#ae361c]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      aria-required="true"
                      maxLength={120}
                      value={estimatedDuration}
                      onChange={(e) => {
                        setEstimatedDuration(e.target.value);
                        clearFieldError("estimatedDuration");
                      }}
                      placeholder={
                        activeUnitConfig?.placeholder ||
                        "e.g. 1-2 weeks, Per finished artwork, Full studio day, or 60 min live session"
                      }
                      className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none ${
                        fieldErrors.estimatedDuration
                          ? "border-[#ae361c] focus:border-[#ae361c]"
                          : "border-[#203B35]/20 focus:border-[#203B35]"
                      }`}
                    />
                    {fieldErrors.estimatedDuration && (
                      <p className="mt-1 text-[11px] text-[#ae361c]">
                        {fieldErrors.estimatedDuration}
                      </p>
                    )}
                  </div>

                  {activeUnitConfig?.supportsTimedSlot ? (
                    <div className="rounded-xl border border-[#203B35]/12 bg-[#FAF8F3] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#203B35]">
                          <Clock className="h-3.5 w-3.5 text-[#4E9F76]" />
                          Timed Session Length (minutes){" "}
                          {includeTimedSlot && <span className="text-[#ae361c]">*</span>}
                        </span>
                        {chargeUnit !== "session" && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5D635F] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeTimedSlot}
                              onChange={(e) => {
                                setIncludeTimedSlot(e.target.checked);
                                clearFieldError("durationMinutes");
                              }}
                              className="h-3.5 w-3.5 rounded border-[#203B35]/30 text-[#203B35] focus:ring-0"
                            />
                            Specify slot length
                          </label>
                        )}
                      </div>

                      {includeTimedSlot && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min={5}
                              max={1440}
                              value={durationMinutes}
                              onChange={(e) => {
                                setDurationMinutes(e.target.value);
                                clearFieldError("durationMinutes");
                              }}
                              placeholder="Mins"
                              className={`w-24 rounded-xl border bg-[#FAF8F3] px-3 py-1.5 font-mono text-xs text-[#203B35] focus:outline-none ${
                                fieldErrors.durationMinutes
                                  ? "border-[#ae361c] focus:border-[#ae361c]"
                                  : "border-[#203B35]/20 focus:border-[#203B35]"
                              }`}
                            />
                            <div className="flex flex-wrap gap-1">
                              {[30, 45, 60, 90, 120].map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => {
                                    setDurationMinutes(String(mins));
                                    clearFieldError("durationMinutes");
                                  }}
                                  className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] border transition-colors ${
                                    durationMinutes === String(mins)
                                      ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                                      : "border-[#203B35]/15 bg-[#EFECE2]/60 text-[#203B35] hover:bg-[#EFECE2]"
                                  }`}
                                >
                                  {mins}m
                                </button>
                              ))}
                            </div>
                          </div>
                          {fieldErrors.durationMinutes && (
                            <p className="text-[11px] text-[#ae361c]">
                              {fieldErrors.durationMinutes}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Live Client-Facing Rate Summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#203B35]/12 bg-[#FAF8F3] px-3.5 py-2.5">
                  <span className="text-[11px] text-[#5D635F]">
                    Displayed to clients as
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#203B35]">
                    {pricingModel === "Starting at" ? "From " : ""}
                    {currencyMeta ? `${currencyMeta.symbol}${formattedRatePreview} ${currencyMeta.code}` : "Select currency & rate"}
                    {estimatedDuration.trim()
                      ? ` · ${estimatedDuration.trim()}`
                      : activeUnitConfig
                      ? ` · ${activeUnitConfig.label}`
                      : ""}
                  </span>
                </div>
              </div>

              {/* Revisions Included */}
              <div>
                <label className="block text-xs font-semibold text-[#203B35] mb-1">
                  Revisions Included <span className="text-[#ae361c]">*</span>
                </label>
                <input
                  type="text"
                  required
                  aria-required="true"
                  maxLength={120}
                  value={revisionsIncluded}
                  onChange={(e) => {
                    setRevisionsIncluded(e.target.value);
                    clearFieldError("revisionsIncluded");
                  }}
                  placeholder="e.g. 2 structured review rounds"
                  className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none ${
                    fieldErrors.revisionsIncluded
                      ? "border-[#ae361c] focus:border-[#ae361c]"
                      : "border-[#203B35]/20 focus:border-[#203B35]"
                  }`}
                />
                {fieldErrors.revisionsIncluded && (
                  <p className="mt-1 text-[11px] text-[#ae361c]">
                    {fieldErrors.revisionsIncluded}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {REVISION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setRevisionsIncluded(preset);
                        clearFieldError("revisionsIncluded");
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] border transition-colors ${
                        revisionsIncluded === preset
                          ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                          : "border-[#203B35]/15 bg-[#EFECE2]/70 text-[#5D635F] hover:text-[#203B35]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Deliverables Checklist */}
              <div
                className={`rounded-2xl border bg-[#EFECE2]/45 p-4 space-y-3 ${
                  fieldErrors.deliverables ? "border-[#ae361c]" : "border-[#203B35]/12"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-[#203B35]">
                      Deliverables Checklist <span className="text-[#ae361c]">*</span>
                    </label>
                    <p className="text-[11px] text-[#5D635F]">
                      Add at least one deliverable for clients to select when submitting a booking request.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-[#5D635F]">
                    {deliverables.length}/25
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={deliverableInput}
                    onChange={(e) => setDeliverableInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDeliverable();
                      }
                    }}
                    placeholder="Add deliverable (e.g. Vector logo kit & brand guidelines)..."
                    className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => addDeliverable()}
                    className="inline-flex items-center gap-1 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {deliverables.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {deliverables.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] pl-3 pr-2 py-1 text-xs text-[#203B35]"
                      >
                        <Check className="h-3 w-3 text-[#4E9F76] shrink-0" />
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => removeDeliverable(idx)}
                          aria-label={`Remove ${item}`}
                          className="rounded-full p-0.5 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#ae361c] transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {fieldErrors.deliverables && (
                  <p className="text-[11px] text-[#ae361c]">{fieldErrors.deliverables}</p>
                )}
              </div>

              {/* Public Visibility Toggle Card */}
              <label className="flex items-center justify-between gap-4 rounded-2xl border border-[#203B35]/15 bg-[#EFECE2]/65 p-4 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-[#203B35]">
                    Publish to Public Studio Profile
                  </p>
                  <p className="text-[11px] text-[#5D635F]">
                    Visible under Profile → Services for clients to view and request bookings. Turn off to keep as a private draft.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-[#203B35]/30 text-[#203B35] focus:ring-0 shrink-0"
                />
              </label>
            </div>
          )}

          {/* TAB 3: TIME SLOT */}
          {activeTab === "timeslots" && (
            <div className="space-y-4">
              {/* Guidance Banner */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/55 p-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold text-[#203B35]">
                    Configure Booking Time Slots &amp; Visibility <span className="text-[#ae361c]">*</span>
                  </h3>
                  <p className="text-[11px] leading-relaxed text-[#5D635F]">
                    Select preset studio windows or create custom time slots. Toggle visibility on each slot below to decide exactly which windows appear in <span className="font-medium text-[#203B35]">&ldquo;2. Preferred Time Slot / Window&rdquo;</span> when clients book.
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#203B35]">
                  {visibleSlotCount} visible
                </span>
              </div>

              {/* Studio Preset Picker */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/45 p-4 space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#203B35]">
                    Select Existing Studio Time Slots
                  </label>
                  <p className="text-[11px] text-[#5D635F]">
                    Click any preset window to include or remove it from this service.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PRESET_BOOKING_TIME_SLOTS.map((preset) => {
                    const selectedEntry = timeSlots.find((s) => s.id === preset.id);
                    const isAdded = Boolean(selectedEntry);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => togglePresetSlot(preset)}
                        className={`rounded-2xl border p-3 text-left transition-all ${
                          isAdded
                            ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3] shadow-sm"
                            : "border-[#203B35]/15 bg-[#FAF8F3] text-[#203B35] hover:bg-[#EFECE2]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider mb-1 ${
                                isAdded
                                  ? "bg-white/15 text-[#FAF8F3]"
                                  : "bg-[#EFECE2] text-[#5D635F]"
                              }`}
                            >
                              {preset.formatTag}
                            </span>
                            <div className="text-xs font-semibold truncate">
                              {preset.title}
                            </div>
                            <div
                              className={`text-[11px] font-mono mt-0.5 ${
                                isAdded ? "text-[#9DB5A5]" : "text-[#5D635F]"
                              }`}
                            >
                              {preset.timeRange}
                            </div>
                          </div>
                          <div
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              isAdded
                                ? "border-[#9DB5A5] bg-[#9DB5A5] text-[#203B35]"
                                : "border-[#203B35]/25 bg-[#FAF8F3]"
                            }`}
                          >
                            {isAdded && <Check className="h-3 w-3" />}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Time Slot Builder */}
              <div className="rounded-2xl border border-[#203B35]/12 bg-[#EFECE2]/45 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#203B35]">
                      Create Custom Time Slot
                    </label>
                    <p className="text-[11px] text-[#5D635F]">
                      Define your own scheduled call hours or flexible async window.
                    </p>
                  </div>
                  <div className="inline-flex rounded-full border border-[#203B35]/15 bg-[#FAF8F3] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSlotMode("timed");
                        clearFieldError("customSlotTime");
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                        customSlotMode === "timed"
                          ? "bg-[#203B35] text-[#FAF8F3]"
                          : "text-[#5D635F] hover:text-[#203B35]"
                      }`}
                    >
                      Timed Hours
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSlotMode("async");
                        clearFieldError("customSlotTime");
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                        customSlotMode === "async"
                          ? "bg-[#203B35] text-[#FAF8F3]"
                          : "text-[#5D635F] hover:text-[#203B35]"
                      }`}
                    >
                      Flexible Async
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                      Slot Title <span className="text-[#ae361c]">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={customSlotTitle}
                      onChange={(e) => {
                        setCustomSlotTitle(e.target.value);
                        clearFieldError("customSlotTitle");
                      }}
                      placeholder="e.g. Evening Art Direction Review"
                      className={`w-full rounded-xl border bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:outline-none ${
                        fieldErrors.customSlotTitle
                          ? "border-[#ae361c] focus:border-[#ae361c]"
                          : "border-[#203B35]/20 focus:border-[#203B35]"
                      }`}
                    />
                    {fieldErrors.customSlotTitle && (
                      <p className="mt-1 text-[11px] text-[#ae361c]">
                        {fieldErrors.customSlotTitle}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                      Session Label / Format Tag
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={customSlotFormatTag}
                      onChange={(e) => setCustomSlotFormatTag(e.target.value)}
                      placeholder={
                        customSlotMode === "async"
                          ? "e.g. Async Studio"
                          : "e.g. Live Studio Call"
                      }
                      className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                    />
                  </div>
                </div>

                {customSlotMode === "timed" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        Start Time <span className="text-[#ae361c]">*</span>
                      </label>
                      <input
                        type="time"
                        value={customStartTime}
                        onChange={(e) => {
                          setCustomStartTime(e.target.value);
                          clearFieldError("customSlotTime");
                        }}
                        className={`w-full rounded-xl border bg-[#FAF8F3] px-3 py-2 font-mono text-xs text-[#203B35] focus:outline-none ${
                          fieldErrors.customSlotTime
                            ? "border-[#ae361c] focus:border-[#ae361c]"
                            : "border-[#203B35]/20 focus:border-[#203B35]"
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#203B35] mb-1">
                        End Time <span className="text-[#ae361c]">*</span>
                      </label>
                      <input
                        type="time"
                        value={customEndTime}
                        onChange={(e) => {
                          setCustomEndTime(e.target.value);
                          clearFieldError("customSlotTime");
                        }}
                        className={`w-full rounded-xl border bg-[#FAF8F3] px-3 py-2 font-mono text-xs text-[#203B35] focus:outline-none ${
                          fieldErrors.customSlotTime
                            ? "border-[#ae361c] focus:border-[#ae361c]"
                            : "border-[#203B35]/20 focus:border-[#203B35]"
                        }`}
                      />
                    </div>
                    {fieldErrors.customSlotTime && (
                      <p className="col-span-2 text-[11px] text-[#ae361c]">
                        {fieldErrors.customSlotTime}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={customSlotDescription}
                    onChange={(e) => setCustomSlotDescription(e.target.value)}
                    placeholder="Optional note shown inside the booking card (e.g. Portfolio critique & palette sign-off)..."
                    className="flex-1 rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomTimeSlot}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Custom Slot</span>
                  </button>
                </div>
              </div>

              {/* Configured Time Slots & Visibility Control */}
              <div
                className={`rounded-2xl border bg-[#FAF8F3] p-4 space-y-3 ${
                  fieldErrors.timeSlots ? "border-[#ae361c]" : "border-[#203B35]/15"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold text-[#203B35]">
                      Booking Form Visibility (&ldquo;2. Preferred Time Slot / Window&rdquo;)
                    </h4>
                    <p className="text-[11px] text-[#5D635F]">
                      Only slots marked <span className="font-medium text-[#203B35]">Visible in Booking</span> appear to clients.
                    </p>
                  </div>
                  <span className="font-mono text-[10.5px] text-[#5D635F]">
                    {timeSlots.length}/30 configured
                  </span>
                </div>

                {timeSlots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#203B35]/20 bg-[#EFECE2]/40 px-4 py-5 text-center text-xs text-[#5D635F]">
                    No time slots configured yet. Select one or more studio presets above, or add your own custom time slot.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {timeSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                          slot.visible
                            ? "border-[#203B35]/20 bg-[#9DB5A5]/10"
                            : "border-[#203B35]/10 bg-[#EFECE2]/40 opacity-75"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#203B35]">
                              {slot.title}
                            </span>
                            <span className="rounded-full border border-[#203B35]/10 bg-[#FAF8F3] px-2 py-0.5 font-mono text-[9.5px] uppercase text-[#5D635F]">
                              {slot.formatTag}
                            </span>
                            <span className="rounded-full bg-[#EFECE2] px-2 py-0.5 font-mono text-[9.5px] text-[#5D635F]">
                              {slot.isPreset ? "Preset" : "Custom"}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] font-medium text-[#203B35]">
                            {slot.timeRange}
                          </div>
                          {slot.description && (
                            <p className="mt-0.5 text-[11px] text-[#5D635F] line-clamp-1">
                              {slot.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleSlotVisibility(slot.id)}
                            aria-pressed={slot.visible}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                              slot.visible
                                ? "border-[#203B35] bg-[#203B35] text-[#FAF8F3]"
                                : "border-[#203B35]/20 bg-[#FAF8F3] text-[#5D635F] hover:text-[#203B35]"
                            }`}
                          >
                            <Eye className="h-3 w-3" />
                            <span>
                              {slot.visible ? "Visible in Booking" : "Hidden"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => removeTimeSlot(slot.id)}
                            aria-label={`Remove ${slot.title}`}
                            className="rounded-full p-1.5 text-[#5D635F] hover:bg-[#ae361c]/10 hover:text-[#ae361c] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {fieldErrors.timeSlots && (
                  <p className="text-[11px] text-[#ae361c]">
                    {fieldErrors.timeSlots}
                  </p>
                )}
              </div>
            </div>
          )}
        </form>

        {/* Footer Action Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#203B35]/12 bg-[#FAF8F3] px-6 py-4">
          <div className="flex items-center gap-2">
            {initialService && onDelete && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  onDelete(initialService.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-[#ae361c] hover:bg-[#ae361c]/10 disabled:opacity-50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
            {(activeTab === "pricing" || activeTab === "timeslots") && (
              <button
                type="button"
                onClick={() => {
                  setErrorNotice(null);
                  setActiveTab(activeTab === "timeslots" ? "pricing" : "core");
                }}
                className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#EFECE2] transition-colors"
            >
              Cancel
            </button>

            {(activeTab === "core" || activeTab === "pricing") && (
              <button
                type="button"
                onClick={handleNextStep}
                className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] transition-colors"
              >
                Next Step
              </button>
            )}

            {!initialService && isPublished && (
              <button
                type="button"
                disabled={isSubmitting || isUploadingCover}
                onClick={() => void saveService(false)}
                className="rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#203B35] hover:bg-[#EFECE2] disabled:opacity-50 transition-colors"
              >
                Save Draft
              </button>
            )}

            <button
              type="submit"
              form="create-service-modal-form"
              disabled={isSubmitting || isUploadingCover}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] disabled:opacity-50 transition-colors shadow-sm"
            >
              <Check className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span>
                {isSubmitting
                  ? "Saving..."
                  : initialService
                  ? "Save Changes"
                  : isPublished
                  ? "Publish Service"
                  : "Save Draft"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
/* ========================================================================= */
/* 4. START IDEA MODAL                                                       */
/* ========================================================================= */

interface StartIdeaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (idea: Partial<DashboardIdeaItem>) => void;
}

export function StartIdeaModal({
  isOpen,
  onClose,
  onSubmit,
}: StartIdeaModalProps) {
  const [title, setTitle] = useState("");
  const [discipline, setDiscipline] = useState("Animation & Sound");
  const [spark, setSpark] = useState("");
  const [tagsInput, setTagsInput] = useState("collaboration, experimental");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !spark.trim()) return;

    onSubmit({
      id: `idea-${Date.now()}`,
      title: title.trim(),
      discipline,
      spark: spark.trim(),
      stage: "Spark",
      stageProgress: 20,
      role: "Owner",
      leadName: "Creator",
      leadUsername: "creator",
      collaborators: [
        {
          name: "Creator",
          username: "creator",
          initials: "CR",
          tone: "#203B35",
          accent: "#C8BDE0",
          role: "Lead & Visuals",
        },
      ],
      tags: tagsInput
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      lastUpdate: "Spark initiated just now",
      nextMilestone: "Milestone: Gather concept moodboard & seed first collaborator",
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5A93C]/25 text-[#8E5A1C]">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-normal text-[#203B35]">
              Start an Idea / Collaboration
            </h2>
            <p className="text-xs text-[#5D635F]">
              Seed an early spark and assemble peers across disciplines.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Idea Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Kyoto Shadow & Sound Study"
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Primary Creative Field
            </label>
            <select
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
            >
              <option value="Animation & Sound">Animation & Sound</option>
              <option value="Graphic Design & Print">Graphic Design & Print</option>
              <option value="Digital Art & Film">Digital Art & Film</option>
              <option value="Ceramics & Mixed Media">Ceramics & Mixed Media</option>
              <option value="Interactive & Web">Interactive & Web</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              The Creative Spark / Pitch *
            </label>
            <textarea
              required
              rows={3}
              value={spark}
              onChange={(e) => setSpark(e.target.value)}
              placeholder="What is the concept? What excites you about exploring this with others?"
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#203B35] placeholder:text-[#5D635F]/60 focus:border-[#203B35] focus:outline-none leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Tags
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full rounded-xl border border-[#203B35]/20 bg-[#FAF8F3] px-3 py-2 text-xs text-[#203B35] focus:border-[#203B35] focus:outline-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5D635F] hover:bg-[#EFECE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#203B35] px-5 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
            >
              Start Idea
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* 5. BOOKING DETAIL MODAL                                                   */
/* ========================================================================= */

interface BookingDetailModalProps {
  booking: UnifiedBookingItem | null;
  onClose: () => void;
  onSelectToProceed?: (id: string) => void;
  onReleaseSelection?: (id: string) => void;
  onConfirmBooking?: (id: string) => void;
  onCompleteBooking?: (id: string) => void;
  onDecline: (id: string) => void;
  onOpenAlternative?: (booking: UnifiedBookingItem, actorRole: "creator" | "client") => void;
  onAcceptAlternative?: (id: string, actor: "creator" | "client") => void;
  onDeclineAlternative?: (id: string, actor: "creator" | "client") => void;
  onOpenMessaging?: (booking: UnifiedBookingItem) => void;
}

export function BookingDetailModal({
  booking,
  onClose,
  onSelectToProceed,
  onReleaseSelection,
  onConfirmBooking,
  onCompleteBooking,
  onDecline,
  onOpenAlternative,
  onAcceptAlternative,
  onDeclineAlternative,
  onOpenMessaging,
}: BookingDetailModalProps) {
  if (!booking) return null;

  const isIncoming = booking.direction === "incoming";
  const isPending = booking.status === "Pending";
  const isSelected = booking.status === "Selected";
  const isNegotiating =
    booking.proposalStatus === "ProposedByCreator" ||
    booking.proposalStatus === "ProposedByClient";
  const isConfirmed = booking.status === "Confirmed";
  const isCompleted = booking.status === "Completed";

  const otherPartyName = isIncoming ? booking.clientName : booking.creatorName;
  const otherPartyHandle = isIncoming ? booking.clientHandle : booking.creatorHandle;
  const otherPartyRole = isIncoming
    ? booking.clientRole
    : booking.creatorRole || "Service Creator";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in text-[#282B2A]">
      <div className="relative w-full max-w-xl rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header Summary */}
        <div className="flex items-center gap-3.5 border-b border-[#203B35]/10 pb-4">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-base font-serif font-semibold text-[#FAF8F3] shadow-sm shrink-0"
            style={{
              backgroundColor: isIncoming
                ? booking.clientAvatarTone || "#203B35"
                : booking.creatorAvatarTone || "#3B4A44",
            }}
          >
            {isIncoming
              ? booking.clientInitials
              : booking.creatorName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#5D635F]">
              <span>{isIncoming ? "Client Inquiry" : "Outgoing Request"}</span>
              <span>·</span>
              <span>Ref: {booking.id}</span>
            </div>
            <h3 className="font-serif text-lg sm:text-xl font-normal text-[#203B35]">
              {otherPartyName}
            </h3>
            <p className="text-xs text-[#5D635F]">
              @{otherPartyHandle} · {otherPartyRole}
            </p>
          </div>
        </div>

        {/* 48-Hour Informational Notice if selected */}
        {isSelected && booking.has48HourReminder && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E5A93C]/60 bg-[#E5A93C]/20 p-3 text-xs text-[#8E5A1C]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">48-Hour Selection Reminder</p>
              <p className="text-[11.5px] text-[#8E5A1C]/90 mt-0.5">
                48 hours have elapsed since selecting this client. Please proceed with external arrangements or release selection. (No automatic cancellation will occur).
              </p>
            </div>
          </div>
        )}

        {/* Service requested */}
        <div className="space-y-1.5">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
            Service Details
          </span>
          <div className="flex items-baseline justify-between rounded-xl border border-[#203B35]/12 bg-[#EFECE2]/60 p-3.5">
            <div>
              <p className="font-serif text-base font-medium text-[#203B35]">
                {booking.serviceTitle}
              </p>
              <p className="text-xs text-[#5D635F]">{booking.serviceCategory}</p>
            </div>
            <div className="text-right">
              <span className="font-serif text-xl font-medium text-[#203B35]">
                ${booking.priceAmount}
              </span>
              <span className="ml-1 text-[11px] text-[#5D635F]">{booking.currency}</span>
            </div>
          </div>
        </div>

        {/* Client Brief */}
        <div className="space-y-1.5">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
            Project Scope &amp; Creative Brief
          </span>
          <p className="rounded-xl border border-[#203B35]/10 bg-[#FAF8F3] p-3.5 text-xs text-[#282B2A]/90 leading-relaxed italic">
            &ldquo;{booking.clientNote}&rdquo;
          </p>
        </div>

        {/* Schedule & Deliverables */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
              Scheduled Date (Active)
            </span>
            <p className="mt-1 font-medium text-[#203B35]">{booking.scheduledDate}</p>
            <p className="text-[11px] text-[#5D635F]">{booking.timeSlot}</p>
          </div>
          <div className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/40 p-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5D635F]">
              Session Format
            </span>
            <p className="mt-1 font-medium text-[#203B35]">{booking.sessionFormat}</p>
          </div>
        </div>

        {/* Selected State Informational Banner */}
        {isSelected && (
          <div className="rounded-2xl border border-[#203B35]/20 bg-[#F6F3EB] p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#203B35]">
              <Sparkles className="h-3.5 w-3.5 text-[#203B35]" />
              <span>Client Selected · Awaiting Arrangement</span>
            </div>
            <p className="text-[11.5px] text-[#5D635F] leading-relaxed">
              This client has been selected to proceed. Competing requests remain pending.
              Private booking messaging unlocks exclusively once the booking is confirmed.
            </p>
          </div>
        )}

        {/* Dual Slot Holds Info (if negotiating) */}
        {isNegotiating && (
          <div className="rounded-2xl border border-[#C8BDE0] bg-[#C8BDE0]/20 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between font-semibold text-[#203B35]">
              <span>Active Negotiation Dual Slot Holds</span>
              <span className="font-mono text-[10px] bg-[#FAF8F3] px-2 py-0.5 rounded-full border border-[#203B35]/10">
                24-Hour Timer Active
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
              <div className="p-2 rounded-xl bg-[#FAF8F3] border border-[#203B35]/10">
                <span className="block font-mono text-[9.5px] uppercase text-[#5D635F]">
                  Original Slot S1 (Protected)
                </span>
                <span className="font-medium text-[#203B35]">
                  {booking.originalDate} ({booking.originalSlot})
                </span>
              </div>
              <div className="p-2 rounded-xl bg-[#FAF8F3] border border-[#C8BDE0]">
                <span className="block font-mono text-[9.5px] uppercase text-[#8E5A1C]">
                  Proposed Slot S2 (Protected)
                </span>
                <span className="font-medium text-[#8E5A1C]">
                  {booking.proposedAlternativeDate} ({booking.proposedAlternativeSlot})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Deliverables */}
        <div className="space-y-1.5">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
            Deliverables ({booking.deliverables.length})
          </span>
          <ul className="space-y-1">
            {booking.deliverables.map((del, i) => (
              <li
                key={i}
                className="flex items-center gap-2 text-xs text-[#282B2A]/85"
              >
                <Check className="h-3.5 w-3.5 text-[#4E9F76] shrink-0" />
                <span>{del}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Negotiation History Thread */}
        {booking.negotiationHistory && booking.negotiationHistory.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#203B35]/10">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5D635F]">
              Negotiation History Log
            </span>
            <div className="space-y-2">
              {booking.negotiationHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[#203B35]/10 bg-[#EFECE2]/35 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#203B35]">
                      {entry.actorName} ({entry.actor === "creator" ? "Provider" : "Client"})
                    </span>
                    <span className="font-mono text-[10px] text-[#5D635F]">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#282B2A]">
                    Proposed date: <strong>{entry.proposedDate}</strong> ({entry.proposedSlot})
                  </p>
                  {entry.note && (
                    <p className="text-[11px] italic text-[#5D635F]">
                      &ldquo;{entry.note}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions Bar */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#203B35]/10">
          <span className="font-mono text-[11px] text-[#5D635F]">
            Requested {booking.dateRequested}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* INCOMING PERSPECTIVE ACTIONS */}
            {isIncoming && (
              <>
                {isPending && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onDecline(booking.id);
                        onClose();
                      }}
                      className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#5D635F] hover:text-[#ae361c]"
                    >
                      Decline
                    </button>

                    {onSelectToProceed && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectToProceed(booking.id);
                          onClose();
                        }}
                        className="rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                      >
                        Select Client
                      </button>
                    )}
                  </>
                )}

                {isSelected && (
                  <>
                    {onConfirmBooking && (
                      <button
                        type="button"
                        onClick={() => {
                          onConfirmBooking(booking.id);
                          onClose();
                        }}
                        className="rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
                      >
                        Confirm Booking
                      </button>
                    )}

                    {onReleaseSelection && (
                      <button
                        type="button"
                        onClick={() => {
                          onReleaseSelection(booking.id);
                          onClose();
                        }}
                        className="rounded-full border border-[#203B35]/25 bg-[#FAF8F3] px-3.5 py-1.5 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2]"
                      >
                        Release Selection
                      </button>
                    )}
                  </>
                )}

                {booking.proposalStatus === "ProposedByClient" && (
                  <>
                    {onDeclineAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeclineAlternative(booking.id, "creator");
                          onClose();
                        }}
                        className="rounded-full px-3 py-1.5 text-xs text-[#ae361c]"
                      >
                        Decline
                      </button>
                    )}

                    {onOpenAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenAlternative(booking, "creator");
                          onClose();
                        }}
                        className="rounded-full border border-[#203B35]/15 px-3 py-1.5 text-xs font-medium text-[#203B35]"
                      >
                        Counter-Propose
                      </button>
                    )}

                    {onAcceptAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onAcceptAlternative(booking.id, "creator");
                          onClose();
                        }}
                        className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3]"
                      >
                        Accept Proposal
                      </button>
                    )}
                  </>
                )}
              </>
            )}

            {/* OUTGOING PERSPECTIVE ACTIONS */}
            {!isIncoming && (
              <>
                {booking.proposalStatus === "ProposedByCreator" && (
                  <>
                    {onDeclineAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeclineAlternative(booking.id, "client");
                          onClose();
                        }}
                        className="rounded-full px-3 py-1.5 text-xs text-[#ae361c]"
                      >
                        Decline
                      </button>
                    )}

                    {onOpenAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenAlternative(booking, "client");
                          onClose();
                        }}
                        className="rounded-full border border-[#203B35]/15 px-3 py-1.5 text-xs font-medium text-[#203B35]"
                      >
                        Counter-Propose
                      </button>
                    )}

                    {onAcceptAlternative && (
                      <button
                        type="button"
                        onClick={() => {
                          onAcceptAlternative(booking.id, "client");
                          onClose();
                        }}
                        className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3]"
                      >
                        Accept Proposed Time
                      </button>
                    )}
                  </>
                )}
              </>
            )}

            {isIncoming && isConfirmed && onCompleteBooking && (
              <button
                type="button"
                onClick={() => {
                  onCompleteBooking(booking.id);
                  onClose();
                }}
                className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
              >
                Mark Completed
              </button>
            )}

            {/* MESSAGE ACTION (FOR SELECTED, CONFIRMED, OR COMPLETED) */}
            {(isSelected || isConfirmed || isCompleted) && onOpenMessaging && (
              <button
                type="button"
                onClick={() => {
                  onOpenMessaging(booking);
                  onClose();
                }}
                className="rounded-full bg-[#203B35] px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
              >
                {isCompleted
                  ? "View Archived Messages"
                  : isSelected
                  ? "Open Session Chat (Payment)"
                  : "Open Session Chat"}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#203B35]/15 px-4 py-1.5 text-xs font-medium text-[#5D635F] hover:bg-[#EFECE2]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
