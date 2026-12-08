import { prisma } from "@/lib/prisma";
import {
  IdeaParticipantStatus,
  IdeaStatus,
  VersionStatus,
  Visibility,
} from "@prisma/client";
import { MOCK_PROFILES } from "@/data/mockProfiles";
import { storageService } from "@/lib/storage";
import { consolidateIdeaRoles } from "@/lib/idea-roles";
import { sanitizeExploreImageUrl } from "@/components/explore/exploreTypes";
import type {
  ExploreCreatorItem,
  ExploreIdeaItem,
  ExploreIdeaRoleItem,
  ExplorePostItem,
  ExploreProjectItem,
  ExploreServiceItem,
} from "@/components/explore/exploreTypes";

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

export async function getExploreInitialData(): Promise<{
  projects: ExploreProjectItem[];
  creators: ExploreCreatorItem[];
  posts: ExplorePostItem[];
  services: ExploreServiceItem[];
  ideas: ExploreIdeaItem[];
}> {
  try {
    const [dbProjects, dbUsers, dbPosts, dbServices, dbIdeas] = await Promise.all([
      // 01. Projects: Public projects with creator and assets
      prisma.project.findMany({
        where: { visibility: Visibility.Public },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              disciplines: true,
            },
          },
          assets: {
            where: {
              version: {
                status: { in: [VersionStatus.Approved, VersionStatus.Final] },
              },
            },
            take: 1,
            orderBy: { createdAt: "desc" },
          },
          projectTags: {
            include: { tag: true },
          },
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
          },
          _count: {
            select: {
              likes: true,
              comments: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),

      // 02. Creators: Public user profiles
      prisma.user.findMany({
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
              createdProjects: { where: { visibility: Visibility.Public } },
              followers: true,
              creatorServices: { where: { isActive: true } },
              createdIdeas: { where: { status: { not: IdeaStatus.Draft } } },
            },
          },
        },
        orderBy: [{ followers: { _count: "desc" } }, { createdAt: "desc" }],
        take: 30,
      }),

      // 03. Posts: Published community posts
      prisma.post.findMany({
        where: {
          status: "Published",
          visibility: "Public",
        },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          media: {
            orderBy: { order: "asc" },
            take: 1,
          },
          tags: {
            include: { tag: true },
          },
          _count: {
            select: {
              likes: true,
              comments: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),

      // 04. Services: Active atelier creator services
      prisma.creatorService.findMany({
        where: { isActive: true },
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
        take: 30,
      }),

      // 05. Ideas: Collaborative ideas open for team inquiry / recruitment
      prisma.idea.findMany({
        where: {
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
          roles: {
            include: {
              _count: {
                select: {
                  participants: {
                    where: { status: IdeaParticipantStatus.Active },
                  },
                },
              },
            },
          },
          _count: {
            select: {
              participants: {
                where: { status: IdeaParticipantStatus.Active },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    // Map DB Ideas to ExploreIdeaItem
    const mappedDbIdeas: ExploreIdeaItem[] = dbIdeas.map((idea) => {
      const rawRolesList = idea.roles.map((r) => ({
        id: r.id,
        title: r.title,
        skills: Array.isArray(r.skills) ? (r.skills as string[]) : [],
        quantityNeeded: r.quantityNeeded,
        acceptedCount: r._count?.participants ?? 0,
        compensationType: r.compensationType,
        compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
        compensationCurrency: r.compensationCurrency || "NPR",
        compensationRateType: r.compensationRateType,
      }));

      const rolesList: ExploreIdeaRoleItem[] = consolidateIdeaRoles(rawRolesList);
      const compSummary = calculateCompensationSummary(rolesList);
      const openRolesCount = rolesList.filter(
        (r) => (r.acceptedCount ?? 0) < r.quantityNeeded
      ).length;
      const allSkills = Array.from(new Set(rolesList.flatMap((r) => r.skills || [])));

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
          disciplines: Array.isArray(idea.owner.disciplines)
            ? (idea.owner.disciplines as string[])
            : [],
        },
        createdAt: idea.createdAt.toISOString(),
        updatedAt: idea.updatedAt.toISOString(),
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

    // Map DB Projects to ExploreProjectItem
    const mappedDbProjects: ExploreProjectItem[] = await Promise.all(dbProjects.map(async (p) => {
      const latestVer = p.versions[0];
      const versionTag = latestVer
        ? `v${latestVer.versionNumber} · ${latestVer.status}`
        : p.status === "Completed"
        ? "Published"
        : p.status;

      const firstAsset = p.assets[0];
      let coverUrl = sanitizeExploreImageUrl(firstAsset?.thumbnailPath);
      if (!coverUrl && firstAsset?.storagePath && firstAsset.mimeType?.startsWith("image/")) {
        coverUrl = sanitizeExploreImageUrl(
          await storageService.tryGetSignedDownloadUrl(firstAsset.storagePath, 3600)
        );
      }

      let creatorDisciplines: string[] = [];
      if (Array.isArray(p.creator.disciplines)) {
        creatorDisciplines = p.creator.disciplines as string[];
      }

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        discipline: p.category,
        coverUrl,
        coverAlt: p.title,
        tags: p.projectTags.map((pt) => pt.tag.name),
        likesCount: p._count.likes,
        commentsCount: p._count.comments,
        versionTag,
        isFeatured: p._count.likes > 5,
        creator: {
          id: p.creator.id,
          username: p.creator.username,
          displayName: p.creator.displayName || p.creator.username,
          avatarUrl: p.creator.avatarUrl,
          disciplines: creatorDisciplines,
        },
        createdAt: p.createdAt.toISOString(),
      };
    }));

    // Map DB Posts to ExplorePostItem
    const mappedDbPosts: ExplorePostItem[] = dbPosts.map((post) => {
      let kind = "Process Log";
      if (post.type === "CollaborationCall") kind = "Collaboration Call";
      else if (post.type === "BehindTheScenes") kind = "Studio Note";
      else if (post.type === "WorkShowcase") kind = "Milestone";
      else if (post.type === "CreativeDiscussion") kind = "Critique Request";

      return {
        id: post.id,
        kind,
        title: post.title,
        content: post.description || "",
        discipline: post.category || "Creative Practice",
        coverUrl: sanitizeExploreImageUrl(post.media[0]?.thumbnailUrl) ?? sanitizeExploreImageUrl(post.media[0]?.fileUrl),
        tags: post.tags.map((t) => t.tag.name),
        likesCount: post._count.likes,
        commentsCount: post._count.comments,
        authorUsername: post.creator.username,
        authorDisplayName: post.creator.displayName || post.creator.username,
        authorAvatarUrl: post.creator.avatarUrl,
        createdAt: post.createdAt.toISOString(),
      };
    });

    // Map DB Services to ExploreServiceItem
    const mappedDbServices: ExploreServiceItem[] = dbServices.map((s) => ({
      id: s.id,
      title: s.title,
      shortDescription: s.description,
      category: "Creative Services",
      coverUrl: null,
      priceDisplay: `${s.currency} ${(Number(s.priceInMinorUnits) / 100).toLocaleString()}`,
      pricingModel: "Starting At",
      estimatedDuration: `${s.durationMinutes} mins`,
      availabilityStatus: "Available",
      creatorUsername: s.creator.username,
      creatorDisplayName: s.creator.displayName || s.creator.username,
      creatorAvatarUrl: s.creator.avatarUrl,
    }));

    // Curated mock fallbacks for development/fresh environments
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

    const mockProjects: ExploreProjectItem[] = [];

    const mockPosts: ExplorePostItem[] = [];

    const mockServices: ExploreServiceItem[] = [];

    // Combine creators without duplicating usernames
    const existingUsernames = new Set(mappedDbCreators.map((c) => c.username.toLowerCase()));
    const additionalMockCreators = mockCreators.filter(
      (mc) => !existingUsernames.has(mc.username.toLowerCase())
    );
    const finalCreators = [...mappedDbCreators, ...additionalMockCreators];

    // Combine projects (real DB projects first, followed by mock projects if DB has few)
    const finalProjects =
      mappedDbProjects.length > 0 ? [...mappedDbProjects, ...mockProjects] : mockProjects;

    // Combine posts (real DB posts first, followed by mock posts)
    const finalPosts =
      mappedDbPosts.length > 0 ? [...mappedDbPosts, ...mockPosts] : mockPosts;

    // Combine services (real DB services first, followed by mock services)
    const finalServices =
      mappedDbServices.length > 0 ? [...mappedDbServices, ...mockServices] : mockServices;

    // Ideas (real DB ideas first)
    const finalIdeas = mappedDbIdeas;

    return {
      projects: finalProjects,
      creators: finalCreators,
      posts: finalPosts,
      services: finalServices,
      ideas: finalIdeas,
    };
  } catch (err) {
    console.error("Failed to fetch initial explore data from database:", err);
    return {
      projects: [],
      creators: [],
      posts: [],
      services: [],
      ideas: [],
    };
  }
}
