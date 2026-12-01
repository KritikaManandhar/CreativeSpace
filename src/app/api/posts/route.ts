import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import {
  CreatePostSchema,
  ListPostsQuerySchema,
} from "@/lib/validations/post";
import { PostStatus, PostVisibility, Prisma } from "@prisma/client";
import { fetchFullPostDetails } from "@/lib/post-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to create a post", 401);
    }

    const body = await req.json();
    const validated = CreatePostSchema.parse(body);

    const isPublished = validated.status === "Published";

    const createdPost = await prisma.$transaction(async (tx) => {
      // 1. Create Post
      const post = await tx.post.create({
        data: {
          creatorId: user.id,
          title: validated.title,
          description: validated.description ?? null,
          type: validated.type,
          status: validated.status,
          visibility: validated.visibility,
          category: validated.category ?? null,
          feedbackRequested: validated.feedbackRequested,
          feedbackPrompt: validated.feedbackPrompt ?? null,
          projectId: validated.projectId ?? null,
          ideaId: validated.ideaId ?? null,
          collaborationSkills: validated.collaborationSkills ?? [],
          publishedAt: isPublished ? new Date() : null,
        },
      });

      // 2. Handle Initial Version and Media
      const hasMedia = validated.media && validated.media.length > 0;
      const hasVersion = Boolean(validated.initialVersion) || hasMedia;

      let versionId: string | null = null;
      if (hasVersion) {
        const version = await tx.postVersion.create({
          data: {
            postId: post.id,
            versionNumber: 1,
            label: validated.initialVersion?.label ?? "v1",
            changeNotes: validated.initialVersion?.changeNotes ?? null,
            isFinal: validated.initialVersion?.isFinal ?? false,
          },
        });
        versionId = version.id;
      }

      // 3. Attach Media
      if (hasMedia) {
        await tx.postMedia.createMany({
          data: validated.media.map((m, idx) => ({
            postId: post.id,
            versionId: m.versionNumber === 1 || !m.versionNumber ? versionId : null,
            storagePath: m.storagePath,
            fileUrl: m.fileUrl,
            fileName: m.fileName,
            mimeType: m.mimeType,
            fileSize: m.fileSize,
            thumbnailUrl: m.thumbnailUrl ?? null,
            caption: m.caption ?? null,
            order: m.order ?? idx,
          })),
        });
      }

      // 4. Handle Poll
      if (validated.poll) {
        const poll = await tx.postPoll.create({
          data: {
            postId: post.id,
            question: validated.poll.question,
            closedAt: validated.poll.closedAt ? new Date(validated.poll.closedAt) : null,
          },
        });

        const pollOptionData = validated.poll.options.map((opt, idx) => {
          if (typeof opt === "string") {
            return {
              pollId: poll.id,
              text: opt,
              order: idx,
            };
          }
          return {
            pollId: poll.id,
            text: opt.text,
            mediaUrl: opt.mediaUrl ?? null,
            versionId: opt.versionId ?? null,
            order: opt.order ?? idx,
          };
        });

        await tx.postPollOption.createMany({
          data: pollOptionData,
        });
      }

      return post;
    }, {
      maxWait: 15000,
      timeout: 30000,
    });

    // 5. Handle Tags
    if (validated.tags && validated.tags.length > 0) {
      for (const tagName of validated.tags) {
        const cleanTag = tagName.toLowerCase().trim();
        if (!cleanTag) continue;
        const tag = await prisma.tag.upsert({
          where: { name: cleanTag },
          create: { name: cleanTag },
          update: {},
        });
        await prisma.postTag.upsert({
          where: { postId_tagId: { postId: createdPost.id, tagId: tag.id } },
          create: { postId: createdPost.id, tagId: tag.id },
          update: {},
        });
      }
    }

    // Fetch full post for response
    const postDetails = await fetchFullPostDetails(createdPost.id, user.id);
    return apiSuccess(postDetails, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);

    const query = ListPostsQuerySchema.parse({
      stream: searchParams.get("stream") ?? "for-you",
      discipline: searchParams.get("discipline") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      tag: searchParams.get("tag") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      creatorId: searchParams.get("creatorId") ?? undefined,
      creatorUsername: searchParams.get("creatorUsername") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      limit: searchParams.get("limit") ?? 20,
      cursor: searchParams.get("cursor") ?? undefined,
    });

    // Draft management permission rule:
    // Drafts can ONLY be viewed by their creator!
    if (query.status === PostStatus.Draft) {
      if (!user) {
        return apiError("UNAUTHORIZED", "Authentication required to view drafts", 401);
      }
      if (query.creatorId && query.creatorId !== user.id) {
        return apiError("FORBIDDEN", "You cannot view private drafts of other creators", 403);
      }
    }

    const where: Prisma.PostWhereInput = {};

    // 1. Status Filter
    if (query.status) {
      where.status = query.status;
      if (query.status === PostStatus.Draft) {
        where.creatorId = user!.id;
      }
    } else {
      // Default: Only Published posts appear in public feeds
      where.status = PostStatus.Published;
    }

    // 2. Creator Filter
    if (query.creatorId) {
      where.creatorId = query.creatorId;
    } else if (query.creatorUsername) {
      where.creator = { username: query.creatorUsername };
    }

    // 3. Category / Discipline Filter
    const catFilter = query.category || query.discipline;
    if (catFilter && catFilter !== "All") {
      where.category = { equals: catFilter, mode: "insensitive" };
    }

    // 4. Tag Filter
    if (query.tag) {
      where.tags = {
        some: {
          tag: { name: { equals: query.tag.toLowerCase(), mode: "insensitive" } },
        },
      };
    }

    // 5. Post Type Filter
    if (query.type) {
      where.type = query.type;
    }

    // 6. Search Filter
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { category: { contains: term, mode: "insensitive" } },
        { tags: { some: { tag: { name: { contains: term.toLowerCase(), mode: "insensitive" } } } } },
      ];
    }

    // 7. Stream-Specific Logic
    if (query.stream === "saved") {
      if (!user) {
        return apiError("UNAUTHORIZED", "Must be logged in to view saved posts", 401);
      }
      where.bookmarks = { some: { userId: user.id } };
    } else if (query.stream === "following") {
      if (!user) {
        return apiSuccess({ posts: [], nextCursor: null });
      }
      const follows = await prisma.follow.findMany({
        where: { followerId: user.id },
        select: { followingId: true },
      });
      const followingIds = follows.map((f) => f.followingId);
      where.creatorId = { in: followingIds };
    }

    // 8. Visibility Enforcement
    // Never expose private/restricted posts to unauthorized users
    if (where.status === PostStatus.Published) {
      if (!user) {
        where.visibility = PostVisibility.Public;
      } else {
        where.AND = [
          ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
          {
            OR: [
              { visibility: PostVisibility.Public },
              { creatorId: user.id },
              {
                visibility: PostVisibility.FollowersOnly,
                creator: { followers: { some: { followerId: user.id } } },
              },
            ],
          },
        ];
      }
    }

    const posts = await prisma.post.findMany({
      where,
      take: query.limit + 1,
      ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
      orderBy: query.stream === "latest" ? [{ createdAt: "desc" }] : [{ createdAt: "desc" }, { id: "desc" }],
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
            votes: user ? { where: { userId: user.id } } : false,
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
        likes: user ? { where: { userId: user.id } } : false,
        bookmarks: user ? { where: { userId: user.id } } : false,
        _count: {
          select: {
            likes: true,
            comments: true,
            bookmarks: true,
          },
        },
      },
    });

    let nextCursor: string | null = null;
    let items = posts;
    if (posts.length > query.limit) {
      const nextItem = posts.pop();
      nextCursor = nextItem!.id;
      items = posts;
    }

    // Check author following map if user logged in
    let followingCreatorIds = new Set<string>();
    if (user && items.length > 0) {
      const authorIds = Array.from(new Set(items.map((p) => p.creatorId)));
      const follows = await prisma.follow.findMany({
        where: {
          followerId: user.id,
          followingId: { in: authorIds },
        },
        select: { followingId: true },
      });
      followingCreatorIds = new Set(follows.map((f) => f.followingId));
    }

    const formattedPosts = items.map((post) => {
      const isLiked = user ? post.likes && post.likes.length > 0 : false;
      const isBookmarked = user ? post.bookmarks && post.bookmarks.length > 0 : false;
      const isFollowing = user ? followingCreatorIds.has(post.creatorId) : false;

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
    });

    return apiSuccess({
      posts: formattedPosts,
      nextCursor,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
