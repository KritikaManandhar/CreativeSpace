import { prisma } from "@/lib/prisma";
import { getExploreInitialData } from "@/lib/exploreBackend";
import { PostStatus, PostVisibility, Visibility } from "@prisma/client";
import type {
  FeedCommentData,
  FeedPostRecord,
  FeedPostType,
  HomeFeedInitialPayload,
  SuggestedCreatorCardItem,
} from "@/components/feed/feedTypes";

export async function getHomeFeedInitialData(
  viewerId: string
): Promise<HomeFeedInitialPayload> {
  const [viewerRecord, followRows, discoveryData, dbPosts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: viewerId },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        disciplines: true,
      },
    }),
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
    getExploreInitialData("Home"),
    prisma.post.findMany({
      where: {
        status: PostStatus.Published,
        OR: [
          { visibility: PostVisibility.Public },
          { creatorId: viewerId },
          {
            visibility: PostVisibility.FollowersOnly,
            creator: { followers: { some: { followerId: viewerId } } },
          },
        ],
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 30,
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
        media: {
          orderBy: { order: "asc" },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: { media: true },
        },
        poll: {
          include: {
            options: {
              orderBy: { order: "asc" },
              include: {
                _count: { select: { votes: true } },
              },
            },
            votes: { where: { userId: viewerId } },
          },
        },
        tags: {
          include: { tag: true },
        },
        project: {
          select: { id: true, title: true, category: true, status: true },
        },
        idea: {
          select: { id: true, title: true, category: true, status: true },
        },
        comments: {
          where: { parentId: null },
          orderBy: { createdAt: "asc" },
          take: 20,
          include: {
            author: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                disciplines: true,
              },
            },
            version: {
              select: { id: true, versionNumber: true, label: true },
            },
            likes: { where: { userId: viewerId } },
            _count: { select: { likes: true } },
            replies: {
              orderBy: { createdAt: "asc" },
              include: {
                author: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true,
                  },
                },
                likes: { where: { userId: viewerId } },
                _count: { select: { likes: true } },
              },
            },
          },
        },
        likes: { where: { userId: viewerId } },
        bookmarks: { where: { userId: viewerId } },
        _count: {
          select: { likes: true, comments: true, bookmarks: true },
        },
      },
    }),
  ]);

  const followingCreatorIds = followRows.map((f) => f.followingId);
  const followingSet = new Set(followingCreatorIds);
  const excludeIds = Array.from(new Set([viewerId, ...followingCreatorIds]));

  const suggestedCandidates = await prisma.user.findMany({
    where: {
      id: { notIn: excludeIds },
      isSuspended: false,
      role: { not: "ADMIN" },
      OR: [
        { createdProjects: { some: { visibility: Visibility.Public } } },
        { createdPosts: { some: { status: PostStatus.Published, visibility: PostVisibility.Public } } },
        { creatorServices: { some: { isActive: true } } },
      ],
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      avatarUrl: true,
      disciplines: true,
      _count: {
        select: {
          followers: true,
          createdProjects: { where: { visibility: Visibility.Public } },
        },
      },
    },
    orderBy: [{ followers: { _count: "desc" } }, { createdAt: "desc" }],
    take: 5,
  });

  const suggestedCreators: SuggestedCreatorCardItem[] = suggestedCandidates.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    disciplines: Array.isArray(u.disciplines) ? (u.disciplines as string[]) : [],
    followerCount: u._count.followers,
    publicProjectCount: u._count.createdProjects,
    isFollowing: false,
  }));

  const formattedPosts: FeedPostRecord[] = dbPosts.map((post) => {
    const pollData = post.poll
      ? (() => {
          const totalVotes = post.poll.options.reduce(
            (acc, opt) => acc + opt._count.votes,
            0
          );
          const userVote = post.poll.votes?.[0];
          return {
            id: post.poll.id,
            question: post.poll.question,
            closedAt: post.poll.closedAt ? post.poll.closedAt.toISOString() : null,
            totalVotes,
            userVotedOptionId: userVote?.optionId ?? null,
            options: post.poll.options.map((opt) => ({
              id: opt.id,
              text: opt.text,
              order: opt.order,
              mediaUrl: opt.mediaUrl,
              versionId: opt.versionId,
              voteCount: opt._count.votes,
              percentage:
                totalVotes > 0
                  ? Math.round((opt._count.votes / totalVotes) * 100)
                  : 0,
            })),
          };
        })()
      : null;

    const comments: FeedCommentData[] = post.comments.map((c) => ({
      id: c.id,
      content: c.content,
      isFeedback: c.isFeedback,
      createdAt: c.createdAt.toISOString(),
      versionId: c.versionId,
      version: c.version,
      author: {
        id: c.author.id,
        username: c.author.username,
        displayName: c.author.displayName || c.author.username,
        avatarUrl: c.author.avatarUrl,
        disciplines: Array.isArray(c.author.disciplines)
          ? (c.author.disciplines as string[])
          : [],
      },
      likeCount: c._count.likes,
      isLiked: c.likes.length > 0,
      replies: c.replies.map((r) => ({
        id: r.id,
        content: r.content,
        createdAt: r.createdAt.toISOString(),
        author: {
          id: r.author.id,
          username: r.author.username,
          displayName: r.author.displayName || r.author.username,
          avatarUrl: r.author.avatarUrl,
        },
        likeCount: r._count.likes,
        isLiked: r.likes.length > 0,
      })),
    }));

    return {
      id: post.id,
      creatorId: post.creatorId,
      creator: {
        id: post.creator.id,
        username: post.creator.username,
        displayName: post.creator.displayName || post.creator.username,
        avatarUrl: post.creator.avatarUrl,
        bio: post.creator.bio,
        disciplines: Array.isArray(post.creator.disciplines)
          ? (post.creator.disciplines as string[])
          : [],
      },
      title: post.title,
      description: post.description,
      type: post.type as FeedPostType,
      status: post.status,
      visibility: post.visibility,
      category: post.category,
      feedbackRequested: post.feedbackRequested,
      feedbackPrompt: post.feedbackPrompt,
      collaborationSkills: post.collaborationSkills,
      createdAt: post.createdAt.toISOString(),
      publishedAt: post.publishedAt?.toISOString() ?? null,
      media: post.media.map((m) => ({
        id: m.id,
        storagePath: m.storagePath,
        fileUrl: m.fileUrl,
        fileName: m.fileName,
        mimeType: m.mimeType,
        fileSize: m.fileSize,
        thumbnailUrl: m.thumbnailUrl,
        caption: m.caption,
        order: m.order,
        versionId: m.versionId,
      })),
      versions: post.versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        label: v.label,
        changeNotes: v.changeNotes,
        isFinal: v.isFinal,
        createdAt: v.createdAt.toISOString(),
        media: v.media.map((vm) => ({
          id: vm.id,
          fileUrl: vm.fileUrl,
          fileName: vm.fileName,
          mimeType: vm.mimeType,
        })),
      })),
      poll: pollData,
      tags: post.tags.map((t) => t.tag.name),
      project: post.project,
      idea: post.idea,
      likeCount: post._count.likes,
      commentCount: post._count.comments,
      bookmarkCount: post._count.bookmarks,
      isLiked: post.likes.length > 0,
      isBookmarked: post.bookmarks.length > 0,
      isFollowingAuthor:
        post.creatorId === viewerId || followingSet.has(post.creatorId),
      comments,
    };
  });

  const promotedItems = discoveryData.feed.filter((item) => item.isPromoted);
  const organicWorks = discoveryData.feed.filter((item) => !item.isPromoted);

  return {
    viewer: {
      id: viewerRecord?.id || viewerId,
      username: viewerRecord?.username || "creator",
      displayName: viewerRecord?.displayName || viewerRecord?.username || "Creator",
      avatarUrl: viewerRecord?.avatarUrl ?? null,
      bio: viewerRecord?.bio ?? null,
      disciplines: Array.isArray(viewerRecord?.disciplines)
        ? (viewerRecord.disciplines as string[])
        : [],
    },
    posts: formattedPosts,
    promotedItems,
    organicWorks,
    allProjects: discoveryData.projects,
    allIdeas: discoveryData.ideas,
    allServices: discoveryData.services,
    followingCreatorIds,
    suggestedCreators,
  };
}
