import type {
  ProfilePostItem,
  ProfileProjectItem,
  ProfileServiceItem,
} from "@/data/mockProfiles";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function formatRelativeTime(input?: string | Date | null): string {
  if (!input) return "Just now";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function mapDbProjectStatus(
  status?: string | null
): ProfileProjectItem["status"] {
  if (status === "Completed") return "Completed";
  if (status === "InReview") return "InReview";
  return "InProgress";
}

export function mapDbProjectToProfileProject(p: any): ProfileProjectItem {
  const meta =
    p?.metadata && typeof p.metadata === "object"
      ? (p.metadata as Record<string, any>)
      : {};

  const collaborators = Array.isArray(p?.collaborators)
    ? p.collaborators
        .filter((c: any) => c?.user)
        .map((c: any) => {
          const name = c.user.displayName || c.user.username || "Collaborator";
          return {
            name,
            username: c.user.username || "collaborator",
            initials:
              name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w: string) => w[0]?.toUpperCase() || "")
                .join("") || "CO",
            tone: "#203B35",
            accent: "#C8BDE0",
            role: c.role || "Collaborator",
          };
        })
    : [];

  const metaCollaborators = Array.isArray(meta.contributors)
    ? meta.contributors.map((c: any) => ({
        name: c.name || "Collaborator",
        username:
          c.username ||
          String(c.name || "collaborator")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "_"),
        initials:
          String(c.name || "CO")
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w: string) => w[0]?.toUpperCase() || "")
            .join("") || "CO",
        tone: "#203B35",
        accent: "#C8BDE0",
        role: c.role || "Contributor",
        url: c.url,
        urlLabel: c.urlLabel,
      }))
    : [];

  const versions = Array.isArray(meta.versions)
    ? meta.versions
    : [
        {
          version: meta.versionTag?.split(" ")[0] || "v1.0",
          label: "Studio Revision",
          date: formatRelativeTime(p.updatedAt || p.createdAt),
          status: p.visibility === "Public" ? ("Approved" as const) : ("Draft" as const),
          note: "Synced with workspace.",
        },
      ];

  return {
    id: p.id,
    title: p.title,
    description: p.description || "",
    discipline: p.category || "Illustration",
    status: mapDbProjectStatus(p.status),
    versionTag: meta.versionTag || "v1.0",
    featured: Boolean(meta.featured),
    coverUrl: meta.coverUrl || "/images/landing/artwork-illustration.jpg",
    coverAlt: meta.coverAlt || p.title || "Creative project cover",
    tags: Array.isArray(p.tags)
      ? p.tags
      : Array.isArray(p.projectTags)
      ? p.projectTags.map((pt: any) => pt.tag?.name).filter(Boolean)
      : [],
    tools: Array.isArray(meta.tools) ? meta.tools : ["CreativeSpace Atelier"],
    updatedAt: formatRelativeTime(p.updatedAt || p.createdAt),
    likeCount: p._count?.likes ?? p.likeCount ?? 0,
    commentCount: p._count?.comments ?? p.commentCount ?? 0,
    collaborators:
      metaCollaborators.length > 0 ? metaCollaborators : collaborators,
    versions,
    isPublished: p.visibility !== "Private",
    fullDescription: meta.fullDescription,
    background: meta.background,
    objectives: meta.objectives,
    creativeApproach: meta.creativeApproach,
    galleryAssets: Array.isArray(meta.galleryAssets) ? meta.galleryAssets : [],
    skills: Array.isArray(meta.skills) ? meta.skills : [],
    projectType: meta.projectType || "Personal",
    style: meta.style,
    duration: meta.duration,
    completionDate: meta.completionDate,
    canvasDimensions: meta.canvasDimensions,
    colorProfile: meta.colorProfile,
    externalUrl: meta.externalUrl || meta.deployedUrl || meta.projectUrl,
    externalUrlLabel: meta.externalUrlLabel,
    youtubeUrl: meta.youtubeUrl,
    soundCloudUrl: meta.soundCloudUrl,
    deployedUrl: meta.deployedUrl || meta.externalUrl,
    contributors: Array.isArray(meta.contributors) ? meta.contributors : [],
    metadata: meta,
  };
}

export function mapProfileProjectToApiPayload(proj: ProfileProjectItem) {
  return {
    title: proj.title.trim(),
    description: proj.description?.trim() || undefined,
    category: proj.discipline?.trim() || "Illustration",
    status: proj.status || "InProgress",
    visibility: proj.isPublished === false ? ("Private" as const) : ("Public" as const),
    tags: proj.tags || [],
    metadata: {
      ...(proj.metadata || {}),
      versionTag: proj.versionTag,
      featured: Boolean(proj.featured),
      coverUrl: proj.coverUrl,
      coverAlt: proj.coverAlt,
      tools: proj.tools,
      versions: proj.versions,
      fullDescription: proj.fullDescription,
      background: proj.background,
      objectives: proj.objectives,
      creativeApproach: proj.creativeApproach,
      galleryAssets: proj.galleryAssets,
      skills: proj.skills,
      projectType: proj.projectType,
      style: proj.style,
      duration: proj.duration,
      completionDate: proj.completionDate,
      canvasDimensions: proj.canvasDimensions,
      colorProfile: proj.colorProfile,
      externalUrl: proj.externalUrl,
      externalUrlLabel: proj.externalUrlLabel,
      youtubeUrl: proj.youtubeUrl,
      soundCloudUrl: proj.soundCloudUrl,
      deployedUrl: proj.deployedUrl || proj.externalUrl,
      contributors: proj.contributors,
    },
  };
}

export function mapPostKindToPostType(kind?: string): string {
  switch (kind) {
    case "Process Log":
      return "WorkInProgress";
    case "Critique Request":
      return "CreativeDiscussion";
    case "Milestone":
      return "WorkShowcase";
    case "Studio Note":
    default:
      return "WorkShowcase";
  }
}

export function mapPostTypeToKind(
  type?: string,
  feedbackRequested?: boolean
): ProfilePostItem["kind"] {
  if (type === "WorkInProgress" || type === "BehindTheScenes") return "Process Log";
  if (type === "CreativeDiscussion" || feedbackRequested) return "Critique Request";
  if (type === "ProjectUpdate") return "Milestone";
  return "Studio Note";
}

export function mapApiServiceToProfileService(svc: any): ProfileServiceItem {
  return {
    id: svc.id,
    title: svc.title,
    category: svc.category || "General",
    shortDescription: svc.shortDescription || svc.description || "",
    fullDescription: svc.fullDescription || svc.description || "",
    coverUrl: svc.coverUrl || "/images/landing/artwork-illustration.jpg",
    coverAlt: svc.coverAlt || svc.title,
    pricingModel:
      svc.pricingModel === "Starting at" ? "Starting at" : "Fixed price",
    priceAmount: Number(svc.priceAmount ?? 0),
    currency: svc.currency || "USD",
    estimatedDuration: svc.estimatedDuration || `${svc.durationMinutes || 60} mins`,
    availabilityStatus: svc.availabilityStatus || "Available",
    availabilityDetail: svc.availabilityDetail || "Flexible scheduling",
    sessionFormat: svc.sessionFormat || "Remote / Async",
    minNotice: svc.minNotice || "24 hours notice",
    revisionsIncluded: svc.revisionsIncluded || "2 revisions included",
    deliverables: Array.isArray(svc.deliverables) ? svc.deliverables : [],
    isPublished: Boolean(svc.isPublished ?? svc.isActive ?? true),
  };
}
