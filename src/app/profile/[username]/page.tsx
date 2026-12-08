import React from "react";
import type { Metadata } from "next";
import {
  InvitationStatus,
  VersionStatus,
  Visibility,
  IdeaStatus,
  IdeaParticipantStatus,
} from "@prisma/client";
import { resolveSafePublicFeedPreview } from "@/lib/activity";
import { hydrateProjectMediaForViewer } from "@/lib/project-backend";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatRelativeDate } from "@/lib/features/assets";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import { sanitizeExternalUrl } from "@/lib/features/profile";
import {
  filterSocialLinksForViewer,
  getConnectionPairKey,
} from "@/lib/social-privacy";
import { deriveInitials, resolveMockProfile } from "@/data/mockProfiles";
import { serializeService } from "@/lib/booking-backend";
import { mapApiServiceToProfileService } from "@/lib/dashboard-mappers";
import {
  ProfilePageClient,
  type InitialCreatorPortfolioData,
} from "@/components/profile/ProfilePageClient";
import type { ProfileDisplayProject } from "@/components/profile/ProfileProjectCard";
import type { ProfileDisplayIdea } from "@/components/profile/ProfileIdeaCard";

export const dynamic = "force-dynamic";

interface ProfilePageProps {
  params: {
    username: string;
  };
  searchParams?: {
    tab?: string;
    serviceId?: string;
    action?: string;
  };
}

function normalizeUsernameParam(rawUsername: string): string {
  try {
    return decodeURIComponent(rawUsername || "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase();
  } catch {
    return (rawUsername || "").trim().replace(/^@+/, "").toLowerCase();
  }
}

function normalizeSocialMap(rawLinks: unknown): Record<string, string> {
  if (!rawLinks || typeof rawLinks !== "object" || Array.isArray(rawLinks)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawLinks as Record<string, unknown>)) {
    const candidate =
      typeof val === "string"
        ? val
        : val && typeof val === "object" && "url" in val
        ? (val as { url?: unknown }).url
        : null;
    const safe = sanitizeExternalUrl(candidate);
    if (safe) {
      result[key] = safe;
    }
  }
  return result;
}

function extractToolsFromMetadata(
  meta: Record<string, unknown> | null | undefined
): string[] {
  if (!meta || typeof meta !== "object") return [];
  const toolKeys = ["software", "tools", "toolsUsed", "daw", "designTool", "medium"];
  const collected = new Set<string>();
  for (const key of toolKeys) {
    const val = meta[key];
    if (typeof val === "string" && val.trim()) {
      val
        .split(/,|(?:\s+&\s+)/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => collected.add(s));
    } else if (Array.isArray(val)) {
      val
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
        .forEach((s) => collected.add(s));
    }
  }
  return Array.from(collected);
}

async function loadPublicProfilePortfolio(
  rawUsername: string
): Promise<{
  data: InitialCreatorPortfolioData | null;
  error: string | null;
}> {
  const username = normalizeUsernameParam(rawUsername);
  if (!username) {
    return { data: null, error: null };
  }

  try {
    const [viewer, user] = await Promise.all([
      getCurrentUser(),
      prisma.user.findUnique({
        where: { username },
        select: {
          id: true,
          username: true,
          displayName: true,
          bio: true,
          avatarUrl: true,
          disciplines: true,
          socialLinks: true,
          socialPrivacy: true,
          createdAt: true,
          _count: {
            select: {
              createdProjects: { where: { visibility: Visibility.Public } },
              followers: true,
              following: true,
            },
          },
        },
      }),
    ]);

    if (!user) {
      return {
        data: {
          foundInDb: false,
          creator: null,
          isFollowing: false,
          projects: [],
        },
        error: null,
      };
    }

    const isOwner = Boolean(viewer?.id && viewer.id === user.id);
    let isFollowing = false;
    let isAcceptedConnection = false;

    if (viewer?.id && !isOwner) {
      const pairKey = getConnectionPairKey(viewer.id, user.id);
      const [conn, follow] = await Promise.all([
        prisma.connection.findUnique({
          where: { pairKey },
          select: { status: true },
        }),
        prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewer.id,
              followingId: user.id,
            },
          },
          select: { id: true },
        }),
      ]);
      isAcceptedConnection = conn?.status === "Accepted";
      isFollowing = Boolean(follow);
    }

    const visibleSocialLinks = normalizeSocialMap(
      filterSocialLinksForViewer(user.socialLinks, user.socialPrivacy, {
        isOwner,
        isAcceptedConnection,
      })
    );
    const publicSocialLinks = isOwner
      ? normalizeSocialMap(
          filterSocialLinksForViewer(user.socialLinks, user.socialPrivacy, {
            isOwner: false,
            isAcceptedConnection: false,
          })
        )
      : visibleSocialLinks;

    const creatorDisciplines = Array.isArray(user.disciplines)
      ? user.disciplines
          .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
          .map((d) => d.trim())
      : [];

    const [foundProjects, foundPosts, collaborationsCount, foundIdeas, foundServices] = await Promise.all([
      prisma.project.findMany({
        where: {
          creatorId: user.id,
          visibility: Visibility.Public,
        },
        include: {
          portfolioProjects: {
            select: { featured: true },
          },
          versions: {
            where: {
              status: { in: [VersionStatus.Approved, VersionStatus.Final] },
            },
            select: { id: true, versionNumber: true, status: true },
            orderBy: { versionNumber: "desc" },
          },
          assets: {
            where: {
              OR: [
                {
                  version: {
                    status: { in: [VersionStatus.Approved, VersionStatus.Final] },
                  },
                },
                { versionId: null },
              ],
            },
            select: {
              id: true,
              versionId: true,
              storagePath: true,
              thumbnailPath: true,
              mimeType: true,
              fileName: true,
              fileSize: true,
              createdAt: true,
              version: {
                select: { id: true, status: true },
              },
            },
            take: 50,
            orderBy: { createdAt: "desc" },
          },
          projectTags: {
            include: { tag: true },
          },
          collaborators: {
            where: { status: InvitationStatus.Accepted },
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          },
          _count: {
            select: { versions: true, likes: true, comments: true },
          },
          likes: viewer?.id
            ? { where: { userId: viewer.id }, select: { id: true } }
            : false,
        },
        orderBy: { createdAt: "desc" },
      }),
            prisma.post.findMany({
        where: {
          creatorId: user.id,
          ...(isOwner
            ? {}
            : {
                status: "Published",
                visibility: isFollowing
                  ? { in: ["Public", "FollowersOnly"] }
                  : "Public",
              }),
        },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
            include: { media: { orderBy: { order: "asc" } } },
          },
          media: {
            orderBy: { order: "asc" },
          },
          tags: {
            include: { tag: true },
          },
          project: {
            select: { id: true, title: true },
          },
          comments: {
            include: {
              author: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
            take: 10,
            orderBy: { createdAt: "desc" },
          },
          likes: viewer?.id
            ? { where: { userId: viewer.id }, select: { id: true } }
            : false,
          _count: {
            select: { likes: true, comments: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.projectCollaborator.count({
        where: {
          userId: user.id,
          status: InvitationStatus.Accepted,
          project: { visibility: Visibility.Public },
        },
      }),
      prisma.idea.findMany({
        where: {
          ownerId: user.id,
          ...(isOwner
            ? {}
            : {
                status: {
                  in: [
                    IdeaStatus.Recruiting,
                    IdeaStatus.InProgress,
                    IdeaStatus.Completed,
                  ],
                },
              }),
        },
        include: {
          roles: true,
          owner: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              bio: true,
              disciplines: true,
            },
          },
          participants: {
            where: { status: IdeaParticipantStatus.Active },
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                  bio: true,
                  disciplines: true,
                },
              },
              role: {
                select: {
                  id: true,
                  title: true,
                },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.creatorService.findMany({
        where: {
          creatorId: user.id,
          isActive: true,
        },
        orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    const creatorSummary = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      disciplines: creatorDisciplines,
    };

    const mappedProjects: ProfileDisplayProject[] = await Promise.all(
      foundProjects
        .filter((p) => {
          const rawMeta = (p.metadata || null) as Record<string, unknown> | null;
          return (
            rawMeta?.publicationStatus !== "Draft" &&
            rawMeta?.isPublished !== false
          );
        })
        .map(async (p) => {
          const hydrated = await hydrateProjectMediaForViewer(p, {
            isMember: false,
          });
          const meta = (hydrated.metadata || null) as Record<string, any> | null;
          const latestVer = hydrated.versions?.[0] || null;
          const versionTag =
            typeof meta?.versionTag === "string" && meta.versionTag.trim()
              ? meta.versionTag.trim()
              : latestVer
              ? `v${latestVer.versionNumber} · ${latestVer.status}`
              : hydrated.status === ProjectStatusLabel.Completed
              ? "Published"
              : hydrated.status;

          const coverUrl =
            (typeof hydrated.coverUrl === "string" && hydrated.coverUrl.trim()
              ? hydrated.coverUrl.trim()
              : null) ||
            (typeof meta?.coverUrl === "string" && meta.coverUrl.trim()
              ? meta.coverUrl.trim()
              : null) ||
            resolveSafePublicFeedPreview(hydrated);
          const isLikedByViewer =
            Array.isArray(hydrated.likes) && hydrated.likes.length > 0;
          const toolsList =
            Array.isArray(meta?.tools) && meta.tools.length > 0
              ? meta.tools.filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
              : extractToolsFromMetadata(meta);

          return {
            id: hydrated.id,
            title: hydrated.title,
            description: hydrated.description || "",
            discipline: hydrated.category,
            status: hydrated.status,
            versionTag,
            featured: hydrated.portfolioProjects.some((pp: any) => pp.featured),
            coverUrl,
            coverAlt: (typeof meta?.coverAlt === "string" && meta.coverAlt.trim()) || hydrated.title,
            tags: hydrated.projectTags.map((pt: any) => pt.tag.name),
            tools: toolsList,
            updatedAt:
              formatRelativeDate(hydrated.updatedAt) ||
              formatRelativeDate(hydrated.createdAt),
            createdAt: hydrated.createdAt.toISOString(),
            metadata: meta,
            galleryAssets: Array.isArray(meta?.galleryAssets)
              ? meta.galleryAssets
              : [],
            externalUrl:
              typeof meta?.externalUrl === "string"
                ? meta.externalUrl
                : typeof meta?.deployedUrl === "string"
                ? meta.deployedUrl
                : undefined,
            externalUrlLabel:
              typeof meta?.externalUrlLabel === "string"
                ? meta.externalUrlLabel
                : undefined,
            youtubeUrl:
              typeof meta?.youtubeUrl === "string" ? meta.youtubeUrl : undefined,
            soundCloudUrl:
              typeof meta?.soundCloudUrl === "string"
                ? meta.soundCloudUrl
                : undefined,
            deployedUrl:
              typeof meta?.deployedUrl === "string"
                ? meta.deployedUrl
                : typeof meta?.externalUrl === "string"
                ? meta.externalUrl
                : undefined,
            isPublished: true,
            likeCount: hydrated._count.likes,
            commentCount: hydrated._count.comments,
            hasLiked: isLikedByViewer,
            collaborators: hydrated.collaborators
              .filter((c: any) => c.role !== "Owner")
              .map((c: any) => ({
                name: c.user.displayName,
                username: c.user.username,
                initials: deriveInitials(c.user.displayName),
                tone: "#203B35",
                accent: "#9DB5A5",
                role: c.role === "ClientReviewer" ? "Client Reviewer" : c.role,
                avatarUrl: c.user.avatarUrl,
              })),
            versions: latestVer
              ? [
                  {
                    id: latestVer.id,
                    version: `v${latestVer.versionNumber}`,
                    label: latestVer.status,
                    date: formatRelativeDate(hydrated.updatedAt),
                    status: latestVer.status,
                    note: "",
                  },
                ]
              : [],
            creator: creatorSummary,
          };
        })
    );

        const mapPostTypeToKind = (type: string) => {
      switch (type) {
        case "WorkInProgress": return "Process Log";
        case "WorkShowcase": return "Milestone";
        case "BehindTheScenes": return "Process Log";
        case "ProjectUpdate": return "Milestone";
        case "CollaborationCall": return "Critique Request";
        case "CreativeDiscussion": return "Studio Note";
        default: return "Studio Note";
      }
    };

    const mappedPosts = foundPosts.map((post) => {
      const coverMedia = post.media[0] || post.versions[0]?.media[0];
      const isLikedByViewer = Array.isArray(post.likes) && post.likes.length > 0;
      const latestVer = post.versions[0];

      return {
        id: post.id,
        kind: mapPostTypeToKind(post.type) as any,
        title: post.title,
        content: post.description || "",
        createdAt: formatRelativeDate(post.publishedAt || post.createdAt),
        projectRef: post.project
          ? {
              id: post.project.id,
              title: post.project.title,
              versionTag: latestVer?.label || undefined,
            }
          : undefined,
        imageUrl: coverMedia?.fileUrl || null,
        imageAlt: post.title,
        tags: post.tags.map((pt) => pt.tag.name),
        likeCount: post._count.likes,
        hasLiked: isLikedByViewer,
        status: post.status,
        visibility: post.visibility,
        comments: post.comments.map((c) => ({
          id: c.id,
          authorName: c.author.displayName,
          authorHandle: c.author.username,
          initials: deriveInitials(c.author.displayName),
          tone: "#203B35",
          accent: "#9DB5A5",
          createdAt: formatRelativeDate(c.createdAt),
          content: c.content,
        })),
      };
    });

    const mappedIdeas: ProfileDisplayIdea[] = foundIdeas.map((idea) => {
      // Map participants by role to compute accepted counts
      const roleParticipantsMap = new Map<string, typeof idea.participants>();
      for (const p of idea.participants) {
        const list = roleParticipantsMap.get(p.roleId) || [];
        list.push(p);
        roleParticipantsMap.set(p.roleId, list);
      }

      const rawRolesList = idea.roles.map((r) => {
        const assigned = roleParticipantsMap.get(r.id) || [];
        const acceptedCount = assigned.length;
        const isFilled = acceptedCount >= r.quantityNeeded;
        const isOpen = !isFilled;

        return {
          id: r.id,
          title: r.title,
          description: r.description,
          responsibilities: r.responsibilities,
          skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
          quantityNeeded: r.quantityNeeded,
          compensationType: r.compensationType as "Fixed" | "Negotiable" | "Unpaid",
          compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
          compensationCurrency: r.compensationCurrency || "NPR",
          compensationRateType: r.compensationRateType as "PerPerson" | "Total",
          acceptedCount,
          isOpen,
        };
      });

      const rolesList = consolidateIdeaRoles(rawRolesList);
      const payingRoles = rolesList.filter(
        (r) => r.compensationType === "Fixed" && r.compensationAmount && r.compensationAmount > 0
      );
      let compSummary: string | null = null;
      if (payingRoles.length > 0) {
        const amounts = payingRoles.map((r) => r.compensationAmount as number);
        const minAmount = Math.min(...amounts);
        const maxAmount = Math.max(...amounts);
        const currency = payingRoles[0].compensationCurrency || "NPR";
        compSummary =
          minAmount === maxAmount
            ? `${currency} ${minAmount.toLocaleString()}`
            : `${currency} ${minAmount.toLocaleString()} – ${maxAmount.toLocaleString()}`;
      } else if (rolesList.some((r) => r.compensationType === "Negotiable")) {
        compSummary = "Negotiable";
      } else if (rolesList.some((r) => r.compensationType === "Unpaid")) {
        compSummary = "Unpaid";
      }

      const mappedParticipants = idea.participants.map((p) => ({
        id: p.id,
        roleId: p.roleId,
        roleTitle: p.role?.title || "Collaborator",
        user: {
          id: p.user.id,
          username: p.user.username,
          displayName: p.user.displayName,
          avatarUrl: p.user.avatarUrl,
          bio: p.user.bio,
          disciplines: Array.isArray(p.user.disciplines)
            ? (p.user.disciplines as string[])
            : [],
        },
        joinedAt: p.joinedAt.toISOString(),
      }));

      const completedAt =
        idea.status === IdeaStatus.Completed ? idea.updatedAt.toISOString() : null;

      return {
        id: idea.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        status: idea.status as any,
        objectives: idea.objectives,
        guidelines: idea.guidelines,
        coverImage: idea.coverImage,
        supportingMedia: Array.isArray(idea.supportingMedia)
          ? (idea.supportingMedia as string[])
          : [],
        roles: rolesList,
        owner: {
          id: idea.owner.id,
          username: idea.owner.username,
          displayName: idea.owner.displayName,
          avatarUrl: idea.owner.avatarUrl,
          bio: idea.owner.bio,
          disciplines: Array.isArray(idea.owner.disciplines)
            ? (idea.owner.disciplines as string[])
            : [],
        },
        compensationSummary: compSummary,
        activeParticipantsCount: idea.participants.length,
        participants: mappedParticipants,
        completedAt,
        creativeOutcome: idea.objectives || null,
        updatedAt: idea.updatedAt.toISOString(),
        createdAt: idea.createdAt.toISOString(),
      };
    });

    return {
      data: {
        foundInDb: true,
        isOwner,
        creator: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          bio: user.bio,
          avatarUrl: user.avatarUrl,
          disciplines: creatorDisciplines,
          socialLinks: visibleSocialLinks,
          publicSocialLinks,
          joinedAt: user.createdAt.toISOString(),
          stats: {
            createdProjects: user._count.createdProjects,
            followers: user._count.followers,
            following: user._count.following,
            collaborations: collaborationsCount,
          },
        },
        isFollowing,
        projects: mappedProjects,
        services: foundServices.map((svc) => mapApiServiceToProfileService(serializeService(svc))),
        posts: mappedPosts,
        ideas: mappedIdeas,
        viewerId: viewer?.id || null,
      },
      error: null,
    };
  } catch (err) {
    console.error("Failed to load DB profile portfolio:", err);
    return {
      data: null,
      error: "Unable to load published works from the database.",
    };
  }
}

const ProjectStatusLabel = {
  Completed: "Completed",
} as const;

export async function generateMetadata({
  params,
}: ProfilePageProps): Promise<Metadata> {
  const normalized = normalizeUsernameParam(params.username);
  try {
    const dbCreator = await prisma.user.findUnique({
      where: { username: normalized },
      select: { displayName: true, username: true, bio: true },
    });
    if (dbCreator) {
      return {
        title: `${dbCreator.displayName} (@${dbCreator.username}) — CreativeSpace`,
        description:
          dbCreator.bio ||
          `Explore ${dbCreator.displayName}'s published projects and studio work on CreativeSpace.`,
      };
    }
  } catch {
    // Fallback to static title below
  }

  const profile = resolveMockProfile(params.username);
  return {
    title: `${profile.displayName} (@${profile.username}) — CreativeSpace`,
    description:
      profile.bio ||
      `Explore ${profile.displayName}'s creative projects, studio notes, and collaborations on CreativeSpace.`,
  };
}

export default async function ProfilePage({
  params,
  searchParams,
}: ProfilePageProps) {
  const { data: initialPortfolio, error: portfolioError } =
    await loadPublicProfilePortfolio(params.username);

  return (
    <ProfilePageClient
      username={params.username}
      initialTab={searchParams?.tab}
      initialServiceId={searchParams?.serviceId}
      initialAction={searchParams?.action}
      initialPortfolio={initialPortfolio}
      portfolioError={portfolioError}
    />
  );
}
