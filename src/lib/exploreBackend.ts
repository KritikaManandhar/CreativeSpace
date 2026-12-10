import { prisma } from "@/lib/prisma";
import {
  IdeaParticipantStatus,
  IdeaStatus,
  InvitationStatus,
  VersionStatus,
  Visibility,
} from "@prisma/client";
import { deriveInitials, MOCK_PROFILES, formatServicePrice } from "@/data/mockProfiles";
import { getCurrentUser } from "@/lib/auth";
import { hydrateProjectMediaForViewer } from "@/lib/project-backend";
import { resolveSafePublicFeedPreview } from "@/lib/activity";
import { formatRelativeDate } from "@/lib/features/assets";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import { getActivePromotionsMap } from "@/lib/promotions";
import { serializeService } from "@/lib/booking-backend";
import { mapApiServiceToProfileService } from "@/lib/dashboard-mappers";
import {
  buildUnifiedExploreFeed,
  sanitizeExploreImageUrl,
  type ExploreCreatorItem,
  type ExploreFeedItem,
  type ExploreIdeaItem,
  type ExploreIdeaRoleItem,
  type ExploreProjectItem,
  type ExploreServiceItem,
} from "@/components/explore/exploreTypes";
import type { ProfileDisplayProject } from "@/components/profile/ProfileProjectCard";
import type { ProfileDisplayIdea } from "@/components/profile/ProfileIdeaCard";

function calculateCompensationSummary(roles: ExploreIdeaRoleItem[]): string | null {
  const payingRoles = roles.filter(
    (r) =>
      r.compensationType === "Fixed" &&
      r.compensationAmount !== null &&
      r.compensationAmount !== undefined &&
      Number(r.compensationAmount) > 0
  );

  if (payingRoles.length > 0) {
    const amounts = payingRoles.map((r) => Number(r.compensationAmount));
    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);
    const currency = payingRoles[0].compensationCurrency || "NPR";
    return minAmount === maxAmount
      ? `${currency} ${minAmount.toLocaleString()}`
      : `${currency} ${minAmount.toLocaleString()} – ${maxAmount.toLocaleString()}`;
  }

  if (roles.some((r) => r.compensationType === "Negotiable")) {
    return "Negotiable";
  }

  if (roles.some((r) => r.compensationType === "Unpaid")) {
    return "Unpaid";
  }

  return null;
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

export async function getExploreInitialData(
  promotionPlacement: "Explore" | "Home" = "Explore"
): Promise<{
  viewerId: string | null;
  projects: ExploreProjectItem[];
  creators: ExploreCreatorItem[];
  services: ExploreServiceItem[];
  ideas: ExploreIdeaItem[];
  feed: ExploreFeedItem[];
}> {
  try {
    const viewer = await getCurrentUser().catch(() => null);

    const [activeExplorePromos, dbProjects, dbUsers, dbServices, dbIdeas] = await Promise.all([
      getActivePromotionsMap(promotionPlacement).catch(() => new Map()),
      // 01. Projects: Public projects with full profile card & detail modal media
      prisma.project.findMany({
        where: { visibility: Visibility.Public, isRemoved: false },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              bio: true,
              disciplines: true,
            },
          },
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
            select: {
              versions: true,
              likes: true,
              comments: true,
            },
          },
          likes: viewer?.id
            ? { where: { userId: viewer.id }, select: { id: true } }
            : false,
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),

      // 02. Creators: Public user profiles
      prisma.user.findMany({
        where: {
          isSuspended: false,
          role: { not: "ADMIN" },
        },
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          bio: true,
          disciplines: true,
          createdAt: true,
          _count: {
            select: {
              createdProjects: { where: { visibility: Visibility.Public, isRemoved: false } },
              followers: true,
              creatorServices: { where: { isActive: true, isRemoved: false } },
              createdIdeas: { where: { status: { not: IdeaStatus.Draft }, isRemoved: false } },
            },
          },
        },
        orderBy: [{ followers: { _count: "desc" } }, { createdAt: "desc" }],
        take: 30,
      }),

      // 03. Services: Active atelier creator services
      prisma.creatorService.findMany({
        where: { isActive: true, isRemoved: false },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),

      // 04. Ideas: Collaborative ideas open for team inquiry / recruitment
      prisma.idea.findMany({
        where: {
          isRemoved: false,
          status: {
            in: [
              IdeaStatus.Recruiting,
              IdeaStatus.InProgress,
              IdeaStatus.Completed,
            ],
          },
        },
        include: {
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
          roles: true,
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
        take: 40,
      }),
    ]);

    // Map DB Ideas to ExploreIdeaItem with ProfileDisplayIdea
    const mappedDbIdeas: ExploreIdeaItem[] = dbIdeas.map((idea) => {
      const roleParticipantsMap = new Map<string, typeof idea.participants>();
      for (const p of idea.participants) {
        const list = roleParticipantsMap.get(p.roleId) || [];
        list.push(p);
        roleParticipantsMap.set(p.roleId, list);
      }

      const rawRolesList = idea.roles.map((r) => {
        const assigned = roleParticipantsMap.get(r.id) || [];
        const acceptedCount = assigned.length;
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
          isOpen: acceptedCount < r.quantityNeeded,
        };
      });

      const rolesList = consolidateIdeaRoles(rawRolesList);
      const compSummary = calculateCompensationSummary(rolesList);
      const openRolesCount = rolesList.filter((r) => r.isOpen !== false).length;
      const allSkills = Array.from(new Set(rolesList.flatMap((r) => r.skills || [])));

      const ownerDisciplines = Array.isArray(idea.owner.disciplines)
        ? (idea.owner.disciplines as string[])
        : [];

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

      const profileCardData: ProfileDisplayIdea = {
        id: idea.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        status: idea.status as ProfileDisplayIdea["status"],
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
          displayName: idea.owner.displayName || idea.owner.username,
          avatarUrl: idea.owner.avatarUrl,
          bio: idea.owner.bio,
          disciplines: ownerDisciplines,
        },
        compensationSummary: compSummary,
        activeParticipantsCount: idea.participants.length,
        participants: mappedParticipants,
        completedAt,
        creativeOutcome: idea.objectives || null,
        updatedAt: idea.updatedAt.toISOString(),
        createdAt: idea.createdAt.toISOString(),
      };

      return {
        id: idea.id,
        title: idea.title,
        description: idea.description,
        category: idea.category,
        status: idea.status,
        coverUrl: sanitizeExploreImageUrl(idea.coverImage),
        objectives: idea.objectives,
        compensationSummary: compSummary,
        roles: rolesList,
        rolesCount: rolesList.length,
        openRolesCount,
        tags: allSkills,
        creator: {
          id: idea.owner.id,
          username: idea.owner.username,
          displayName: idea.owner.displayName || idea.owner.username,
          avatarUrl: idea.owner.avatarUrl,
          bio: idea.owner.bio,
          disciplines: ownerDisciplines,
        },
        createdAt: idea.createdAt.toISOString(),
        updatedAt: idea.updatedAt.toISOString(),
        profileCardData,
      };
    });

    // Map DB Users to ExploreCreatorItem
    const mappedDbCreators: ExploreCreatorItem[] = dbUsers.map((u) => {
      let userDisciplines: string[] = [];
      if (Array.isArray(u.disciplines)) {
        userDisciplines = u.disciplines as string[];
      } else if (typeof u.disciplines === "string") {
        try {
          userDisciplines = JSON.parse(u.disciplines);
        } catch {
          userDisciplines = [];
        }
      }

      return {
        id: u.id,
        username: u.username,
        displayName: u.displayName || u.username,
        avatarUrl: u.avatarUrl,
        bio: u.bio || "Independent creator on CreativeSpace.",
        disciplines: userDisciplines.length > 0 ? userDisciplines : ["Multidisciplinary"],
        projectsCount: u._count.createdProjects,
        followersCount: u._count.followers,
        servicesCount: u._count.creatorServices,
        ideasCount: u._count.createdIdeas,
        isAvailableForWork: true,
      };
    });

    // Map DB Projects to ExploreProjectItem with ProfileDisplayProject
    const publishedDbProjects = dbProjects.filter((p) => {
      const rawMeta = (p.metadata || null) as Record<string, unknown> | null;
      return (
        rawMeta?.publicationStatus !== "Draft" &&
        rawMeta?.isPublished !== false
      );
    });

    const mappedDbProjects: ExploreProjectItem[] = await Promise.all(
      publishedDbProjects.map(async (p) => {
        const hydrated = await hydrateProjectMediaForViewer(p, { isMember: false });
        const meta = (hydrated.metadata || null) as Record<string, any> | null;
        const latestVer = hydrated.versions?.[0] || null;
        const versionTag =
          typeof meta?.versionTag === "string" && meta.versionTag.trim()
            ? meta.versionTag.trim()
            : latestVer
            ? `v${latestVer.versionNumber} · ${latestVer.status}`
            : hydrated.status === "Completed"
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

        const creatorDisciplines = Array.isArray(p.creator.disciplines)
          ? (p.creator.disciplines as string[])
          : [];

        const creatorSummary = {
          id: p.creator.id,
          username: p.creator.username,
          displayName: p.creator.displayName || p.creator.username,
          avatarUrl: p.creator.avatarUrl,
          bio: p.creator.bio,
          disciplines: creatorDisciplines,
        };

        const toolsList =
          Array.isArray(meta?.tools) && meta.tools.length > 0
            ? meta.tools.filter((t: unknown): t is string => typeof t === "string" && t.trim().length > 0)
            : extractToolsFromMetadata(meta);

        const isLikedByViewer =
          Array.isArray(hydrated.likes) && hydrated.likes.length > 0;

        const profileCardData: ProfileDisplayProject = {
          id: hydrated.id,
          title: hydrated.title,
          description: hydrated.description || "",
          discipline: hydrated.category,
          status: hydrated.status as ProfileDisplayProject["status"],
          versionTag,
          featured: hydrated.portfolioProjects.some((pp: any) => pp.featured),
          coverUrl,
          coverAlt:
            (typeof meta?.coverAlt === "string" && meta.coverAlt.trim()) ||
            hydrated.title,
          tags: hydrated.projectTags.map((pt: any) => pt.tag.name),
          tools: toolsList,
          updatedAt:
            formatRelativeDate(hydrated.updatedAt) ||
            formatRelativeDate(hydrated.createdAt),
          createdAt: hydrated.createdAt.toISOString(),
          metadata: meta,
          galleryAssets: Array.isArray(meta?.galleryAssets) ? meta.galleryAssets : [],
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
            typeof meta?.soundCloudUrl === "string" ? meta.soundCloudUrl : undefined,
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

        return {
          id: hydrated.id,
          title: hydrated.title,
          description: hydrated.description,
          discipline: hydrated.category,
          coverUrl: sanitizeExploreImageUrl(coverUrl) || coverUrl,
          coverAlt: profileCardData.coverAlt,
          tags: profileCardData.tags,
          likesCount: hydrated._count.likes,
          commentsCount: hydrated._count.comments,
          versionTag,
          isFeatured: profileCardData.featured || hydrated._count.likes > 5,
          creator: creatorSummary,
          createdAt: hydrated.createdAt.toISOString(),
          profileCardData,
        };
      })
    );

    // Map DB Services to ExploreServiceItem with ProfileServiceItem
    const mappedDbServices: ExploreServiceItem[] = dbServices.map((s) => {
      const profileCardData = mapApiServiceToProfileService(serializeService(s));
      return {
        id: s.id,
        title: profileCardData.title,
        shortDescription: profileCardData.shortDescription,
        category: profileCardData.category,
        coverUrl: sanitizeExploreImageUrl(profileCardData.coverUrl),
        coverAlt: profileCardData.coverAlt,
        priceDisplay: formatServicePrice(profileCardData),
        pricingModel: profileCardData.pricingModel,
        estimatedDuration: profileCardData.estimatedDuration,
        availabilityStatus: profileCardData.availabilityStatus,
        creatorId: s.creator.id,
        creatorUsername: s.creator.username,
        creatorDisplayName: s.creator.displayName || s.creator.username,
        creatorAvatarUrl: s.creator.avatarUrl,
        createdAt: s.createdAt.toISOString(),
        profileCardData,
      };
    });

    // Curated mock creator fallbacks for fresh environments
    const mockCreators: ExploreCreatorItem[] = Object.values(MOCK_PROFILES).map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
      bio: p.bio,
      disciplines: p.disciplines,
      projectsCount: p.stats.projects,
      followersCount: p.stats.followers,
      servicesCount: p.stats.services,
      ideasCount: p.stats.ideas,
      isAvailableForWork: p.openToCollab,
      location: p.location,
    }));

    const existingUsernames = new Set(mappedDbCreators.map((c) => c.username.toLowerCase()));
    const additionalMockCreators = mockCreators.filter(
      (mc) => !existingUsernames.has(mc.username.toLowerCase())
    );
    const finalCreators = [...mappedDbCreators, ...additionalMockCreators];

    const enrichedProjects = mappedDbProjects
      .map((project) => {
        const promo = activeExplorePromos.get(`Project:${project.id}`);
        return promo
          ? {
              ...project,
              isPromoted: true,
              promotionId: promo.promotionId,
              promotionBadge: promo.badgeLabel,
              promotionPriority: promo.priorityScore,
            }
          : project;
      })
      .sort((a, b) => (b.promotionPriority ?? 0) - (a.promotionPriority ?? 0));

    const enrichedServices = mappedDbServices
      .map((service) => {
        const promo = activeExplorePromos.get(`Service:${service.id}`);
        return promo
          ? {
              ...service,
              isPromoted: true,
              promotionId: promo.promotionId,
              promotionBadge: promo.badgeLabel,
              promotionPriority: promo.priorityScore,
            }
          : service;
      })
      .sort((a, b) => (b.promotionPriority ?? 0) - (a.promotionPriority ?? 0));

    const enrichedIdeas = mappedDbIdeas
      .map((idea) => {
        const promo = activeExplorePromos.get(`Idea:${idea.id}`);
        return promo
          ? {
              ...idea,
              isPromoted: true,
              promotionId: promo.promotionId,
              promotionBadge: promo.badgeLabel,
              promotionPriority: promo.priorityScore,
            }
          : idea;
      })
      .sort((a, b) => (b.promotionPriority ?? 0) - (a.promotionPriority ?? 0));

    const feed = buildUnifiedExploreFeed(
      enrichedProjects,
      enrichedIdeas,
      enrichedServices
    );

    return {
      viewerId: viewer?.id || null,
      projects: enrichedProjects,
      creators: finalCreators,
      services: enrichedServices,
      ideas: enrichedIdeas,
      feed,
    };
  } catch (err) {
    console.error("Failed to fetch initial explore data from database:", err);
    return {
      viewerId: null,
      projects: [],
      creators: [],
      services: [],
      ideas: [],
      feed: [],
    };
  }
}
