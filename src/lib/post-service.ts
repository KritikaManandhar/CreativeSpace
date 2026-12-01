import { prisma } from "@/lib/prisma";

export async function fetchFullPostDetails(postId: string, viewerId: string | null) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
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
        include: {
          media: true,
        },
      },
      poll: {
        include: {
          options: {
            orderBy: { order: "asc" },
            include: {
              _count: { select: { votes: true } },
            },
          },
          votes: viewerId ? { where: { userId: viewerId } } : false,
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
      likes: viewerId ? { where: { userId: viewerId } } : false,
      bookmarks: viewerId ? { where: { userId: viewerId } } : false,
      _count: {
        select: {
          likes: true,
          comments: true,
          bookmarks: true,
        },
      },
    },
  });

  if (!post) return null;

  let isFollowing = false;
  if (viewerId) {
    const follow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: post.creatorId,
        },
      },
    });
    isFollowing = Boolean(follow);
  }

  const isLiked = viewerId ? post.likes && post.likes.length > 0 : false;
  const isBookmarked = viewerId ? post.bookmarks && post.bookmarks.length > 0 : false;

  let pollData = null;
  if (post.poll) {
    const totalVotes = post.poll.options.reduce((acc, opt) => acc + opt._count.votes, 0);
    const userVote = post.poll.votes?.[0];
    pollData = {
      id: post.poll.id,
      question: post.poll.question,
      closedAt: post.poll.closedAt,
      totalVotes,
      userVotedOptionId: userVote?.optionId ?? null,
      options: post.poll.options.map((opt) => ({
        id: opt.id,
        text: opt.text,
        order: opt.order,
        mediaUrl: opt.mediaUrl,
        versionId: opt.versionId,
        voteCount: opt._count.votes,
        percentage: totalVotes > 0 ? Math.round((opt._count.votes / totalVotes) * 100) : 0,
      })),
    };
  }

  return {
    id: post.id,
    creatorId: post.creatorId,
    creator: {
      id: post.creator.id,
      username: post.creator.username,
      displayName: post.creator.displayName,
      avatarUrl: post.creator.avatarUrl,
      bio: post.creator.bio,
      disciplines: Array.isArray(post.creator.disciplines) ? post.creator.disciplines : [],
    },
    title: post.title,
    description: post.description,
    type: post.type,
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
    isLiked,
    isBookmarked,
    isFollowingAuthor: isFollowing,
  };
}
