"use client";

import type {
  ProfileProjectItem,
  ProfileProjectVersion,
  ProjectGalleryAsset,
  ProjectContributorItem,
} from "@/data/mockProfiles";
import type { ProfileDisplayProject } from "@/components/profile/ProfileProjectCard";

const STORAGE_KEY = "creativespace_projects_v3";

/**
 * Initial empty collection for projects (mock data removed).
 */
function createDefaultProjects(): ProfileProjectItem[] {
  return [];
}

/**
 * Retrieve all projects from persistent storage.
 */
export function getStoredProjects(username?: string): ProfileProjectItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (username) {
        return parsed.filter(
          (p) =>
            p.collaborators?.some((c: any) => c.username === username) ||
            p.contributors?.some((c: any) => c.username === username)
        );
      }
      return parsed;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Save projects to localStorage and dispatch custom update event.
 */
export function saveStoredProjects(projects: ProfileProjectItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    window.dispatchEvent(
      new CustomEvent("creativespace_projects_updated", { detail: projects })
    );
  } catch {
    // Graceful fallback
  }
}

/**
 * Subscribe to project changes across components and browser windows.
 */
export function subscribeToProjects(
  callback: (projects: ProfileProjectItem[]) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (e: Event) => {
    const custom = e as CustomEvent<ProfileProjectItem[]>;
    if (custom.detail) {
      callback(custom.detail);
    } else {
      callback(getStoredProjects());
    }
  };

  window.addEventListener("creativespace_projects_updated", handler);
  window.addEventListener("storage", handler);

  return () => {
    window.removeEventListener("creativespace_projects_updated", handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Create or save a new project to the persistent store.
 */
export function createStoredProject(
  projectData: Partial<ProfileProjectItem>
): ProfileProjectItem {
  const current = getStoredProjects();
  const id = projectData.id || `proj-${Date.now()}`;
  const now = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const fullProject: ProfileProjectItem = {
    id,
    title: projectData.title?.trim() || "Untitled Project",
    discipline: projectData.discipline || "Illustration",
    description: projectData.description?.trim() || "New project created in atelier.",
    versionTag: projectData.versionTag || "v1.0 · Initial Release",
    status: projectData.status || "InProgress",
    featured: Boolean(projectData.featured),
    coverUrl: projectData.coverUrl || "/images/landing/artwork-illustration.jpg",
    coverAlt: projectData.coverAlt || projectData.title || "Project cover",
    tags: projectData.tags || [projectData.discipline?.toLowerCase() || "studio"],
    tools: projectData.tools || ["CreativeSpace Atelier"],
    updatedAt: "Just now",
    likeCount: projectData.likeCount || 0,
    commentCount: projectData.commentCount || 0,
    collaborators: projectData.collaborators || [],
    versions: projectData.versions || [
      {
        version: "v1.0",
        label: "Initial Spark",
        date: "Today",
        status: "Draft",
        note: "Opened in personal atelier.",
      },
    ],
    isPublished: projectData.isPublished !== undefined ? projectData.isPublished : true,
    fullDescription: projectData.fullDescription,
    background: projectData.background,
    objectives: projectData.objectives,
    creativeApproach: projectData.creativeApproach,
    galleryAssets: projectData.galleryAssets || [],
    skills: projectData.skills || [],
    projectType: projectData.projectType,
    style: projectData.style,
    duration: projectData.duration,
    completionDate: projectData.completionDate,
    canvasDimensions: projectData.canvasDimensions,
    colorProfile: projectData.colorProfile,
    externalUrl: projectData.externalUrl,
    externalUrlLabel: projectData.externalUrlLabel,
    youtubeUrl: projectData.youtubeUrl,
    soundCloudUrl: projectData.soundCloudUrl,
    deployedUrl: projectData.deployedUrl,
    contributors: projectData.contributors || [],
    metadata: {
      ...(projectData.metadata || {}),
      fullDescription: projectData.fullDescription,
      background: projectData.background,
      objectives: projectData.objectives,
      creativeApproach: projectData.creativeApproach,
      projectType: projectData.projectType,
      style: projectData.style,
      duration: projectData.duration,
      completionDate: projectData.completionDate,
      canvasDimensions: projectData.canvasDimensions,
      colorProfile: projectData.colorProfile,
      youtubeUrl: projectData.youtubeUrl,
      soundCloudUrl: projectData.soundCloudUrl,
      deployedUrl: projectData.deployedUrl,
      projectUrl: projectData.externalUrl,
      externalUrl: projectData.externalUrl,
      externalUrlLabel: projectData.externalUrlLabel,
      skills: projectData.skills,
      tools: projectData.tools,
      software: projectData.tools,
      galleryAssets: projectData.galleryAssets,
      credits: projectData.contributors,
      contributors: projectData.contributors,
      publishedAt: projectData.isPublished ? now : undefined,
    },
  };

  const next = [fullProject, ...current.filter((p) => p.id !== id)];
  saveStoredProjects(next);
  return fullProject;
}

/**
 * Update an existing project in persistent storage.
 */
export function updateStoredProject(
  projectId: string,
  updates: Partial<ProfileProjectItem>
): ProfileProjectItem | null {
  const current = getStoredProjects();
  const existing = current.find((p) => p.id === projectId);
  if (!existing) return null;

  const mergedMetadata = {
    ...(existing.metadata || {}),
    ...(updates.metadata || {}),
    fullDescription: updates.fullDescription ?? existing.fullDescription,
    background: updates.background ?? existing.background,
    objectives: updates.objectives ?? existing.objectives,
    creativeApproach: updates.creativeApproach ?? existing.creativeApproach,
    projectType: updates.projectType ?? existing.projectType,
    style: updates.style ?? existing.style,
    duration: updates.duration ?? existing.duration,
    completionDate: updates.completionDate ?? existing.completionDate,
    canvasDimensions: updates.canvasDimensions ?? existing.canvasDimensions,
    colorProfile: updates.colorProfile ?? existing.colorProfile,
    youtubeUrl: updates.youtubeUrl ?? existing.youtubeUrl,
    soundCloudUrl: updates.soundCloudUrl ?? existing.soundCloudUrl,
    deployedUrl: updates.deployedUrl ?? existing.deployedUrl,
    projectUrl: updates.externalUrl ?? existing.externalUrl,
    externalUrl: updates.externalUrl ?? existing.externalUrl,
    externalUrlLabel: updates.externalUrlLabel ?? existing.externalUrlLabel,
    skills: updates.skills ?? existing.skills,
    tools: updates.tools ?? existing.tools,
    software: updates.tools ?? existing.tools,
    galleryAssets: updates.galleryAssets ?? existing.galleryAssets,
    credits: updates.contributors ?? existing.contributors,
    contributors: updates.contributors ?? existing.contributors,
  };

  const updated: ProfileProjectItem = {
    ...existing,
    ...updates,
    youtubeUrl: updates.youtubeUrl ?? existing.youtubeUrl,
    soundCloudUrl: updates.soundCloudUrl ?? existing.soundCloudUrl,
    deployedUrl: updates.deployedUrl ?? existing.deployedUrl,
    updatedAt: "Just now",
    metadata: mergedMetadata,
  };

  const next = current.map((p) => (p.id === projectId ? updated : p));
  saveStoredProjects(next);
  return updated;
}

/**
 * Delete a project from storage.
 */
export function deleteStoredProject(projectId: string): void {
  const current = getStoredProjects();
  const next = current.filter((p) => p.id !== projectId);
  saveStoredProjects(next);
}

/**
 * Bridge helper converting a ProfileProjectItem to ProfileDisplayProject
 * for rendering on public profile and ProjectDetailModal.
 */
export function toProfileDisplayProject(
  item: ProfileProjectItem,
  creatorFallback?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  }
): ProfileDisplayProject {
  const meta = (item.metadata || {}) as Record<string, unknown>;

  // Convert gallery assets into project assets format if present
  const galleryAssets = item.galleryAssets || (meta.galleryAssets as ProjectGalleryAsset[]) || [];

  return {
    id: item.id,
    title: item.title,
    description: item.description,
    discipline: item.discipline,
    status: item.status,
    versionTag: item.versionTag,
    featured: item.featured,
    coverUrl: item.coverUrl,
    coverAlt: item.coverAlt,
    tags: item.tags || [],
    tools: item.tools || [],
    updatedAt: item.updatedAt,
    createdAt: item.completionDate || item.updatedAt,
    galleryAssets,
    externalUrl: item.externalUrl || (meta.externalUrl as string) || (meta.projectUrl as string) || undefined,
    externalUrlLabel: item.externalUrlLabel || (meta.externalUrlLabel as string) || undefined,
    youtubeUrl: item.youtubeUrl || (meta.youtubeUrl as string) || undefined,
    soundCloudUrl: item.soundCloudUrl || (meta.soundCloudUrl as string) || undefined,
    deployedUrl: item.deployedUrl || (meta.deployedUrl as string) || undefined,
    isPublished: item.isPublished,
    metadata: {
      ...meta,
      fullDescription: item.fullDescription || meta.fullDescription,
      background: item.background || meta.background,
      objectives: item.objectives || meta.objectives,
      creativeApproach: item.creativeApproach || meta.creativeApproach,
      projectType: item.projectType || meta.projectType,
      style: item.style || meta.style,
      duration: item.duration || meta.duration,
      completionDate: item.completionDate || meta.completionDate,
      canvasDimensions: item.canvasDimensions || meta.canvasDimensions,
      colorProfile: item.colorProfile || meta.colorProfile,
      projectUrl: item.externalUrl || meta.projectUrl || meta.externalUrl,
      externalUrl: item.externalUrl || meta.externalUrl,
      externalUrlLabel: item.externalUrlLabel || meta.externalUrlLabel,
      skills: item.skills || meta.skills || item.tags,
      tools: item.tools || meta.tools,
      software: item.tools || meta.software,
      galleryAssets,
      credits: item.contributors || meta.credits || meta.contributors,
      contributors: item.contributors || meta.contributors,
      publishedAt: item.isPublished ? meta.publishedAt || item.updatedAt : undefined,
    },
    likeCount: item.likeCount,
    commentCount: item.commentCount,
    collaborators: (item.collaborators || []).map((c) => ({
      name: c.name,
      username: c.username,
      initials: c.initials,
      tone: c.tone,
      accent: c.accent,
      role: c.role,
      url: c.url,
      urlLabel: c.urlLabel,
    })),
    versions: (item.versions || []).map((v, i) => ({
      id: `${item.id}-v-${i}`,
      version: v.version,
      label: v.label,
      date: v.date,
      status: v.status,
      note: v.note,
    })),
    creator: creatorFallback || {
      id: "creator",
      username: "creator",
      displayName: "Creator",
      avatarUrl: null,
      bio: null,
      disciplines: [],
    },
  };
}
