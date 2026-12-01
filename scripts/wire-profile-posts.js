const fs = require('fs');
const path = require('path');

// 1. Update src/components/profile/ProfilePageClient.tsx
const clientPath = path.join(__dirname, '..', 'src', 'components', 'profile', 'ProfilePageClient.tsx');
let clientContent = fs.readFileSync(clientPath, 'utf8');

// Add posts to InitialCreatorPortfolioData
if (!clientContent.includes('posts?: ProfilePostItem[];')) {
  clientContent = clientContent.replace(
    /projects:\s*ProfileDisplayProject\[\];\s*\}/,
    'projects: ProfileDisplayProject[];\n  posts?: ProfilePostItem[];\n}'
  );
}

// Hydrate profile.posts in buildHydratedProfile
if (!clientContent.includes('posts: postsList,')) {
  clientContent = clientContent.replace(
    /return\s*\{\s*\.\.\.base,\s*id:\s*creator\.id,/s,
    `const postsList = initialPortfolio.posts && initialPortfolio.posts.length > 0 ? initialPortfolio.posts : base.posts;\n\n  return {\n    ...base,\n    id: creator.id,`
  );

  clientContent = clientContent.replace(
    /socialLinks:\s*creator\.socialLinks,\s*stats:\s*\{/s,
    `socialLinks: creator.socialLinks,\n    posts: postsList,\n    stats: {`
  );

  clientContent = clientContent.replace(
    /projects:\s*initialPortfolio\.projects\.length,\s*followers:/s,
    `projects: initialPortfolio.projects.length,\n      posts: postsList.length,\n      followers:`
  );
}

// Initialize likedPostIds from initialPortfolio
if (!clientContent.includes('for (const post of initialPortfolio?.posts ?? [])')) {
  clientContent = clientContent.replace(
    /const \[likedPostIds, setLikedPostIds\] = useState<Record<string, boolean>>\(\(\) => \(\{\}\)\);/,
    `const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>(() => {\n    const map: Record<string, boolean> = {};\n    for (const post of initialPortfolio?.posts ?? []) {\n      if ((post as any).hasLiked) {\n        map[post.id] = true;\n      }\n    }\n    return map;\n  });`
  );
}

// Wire real API calls to post handlers in ProfilePageClient
clientContent = clientContent.replace(
  /const handleTogglePostLike = \(postId: string\) => \{/,
  `const handleTogglePostLike = async (postId: string) => {\n    fetch(\`/api/posts/\${postId}/like\`, { method: "POST" }).catch(() => {});`
);

clientContent = clientContent.replace(
  /const handleTogglePostSave = \(postId: string\) => \{/,
  `const handleTogglePostSave = async (postId: string) => {\n    fetch(\`/api/posts/\${postId}/bookmark\`, { method: "POST" }).catch(() => {});`
);

clientContent = clientContent.replace(
  /const handleAddPostComment = \(postId: string, comment: ProfilePostComment\) => \{/,
  `const handleAddPostComment = async (postId: string, comment: ProfilePostComment) => {\n    fetch(\`/api/posts/\${postId}/comments\`, {\n      method: "POST",\n      headers: { "Content-Type": "application/json" },\n      body: JSON.stringify({ content: comment.content, isFeedback: false }),\n    }).catch(() => {});`
);

clientContent = clientContent.replace(
  /const handleAddLocalPost = \(newPost: ProfilePostItem\) => \{/,
  `const handleAddLocalPost = async (newPost: ProfilePostItem) => {\n    fetch("/api/posts", {\n      method: "POST",\n      headers: { "Content-Type": "application/json" },\n      body: JSON.stringify({\n        title: newPost.title || "Studio Note",\n        description: newPost.content,\n        type: "CreativeDiscussion",\n        status: "Published",\n        visibility: "Public",\n        tags: newPost.tags,\n      }),\n    }).catch(() => {});`
);

fs.writeFileSync(clientPath, clientContent, 'utf8');
console.log('Successfully updated ProfilePageClient.tsx');

// 2. Update src/app/profile/[username]/page.tsx
const pagePath = path.join(__dirname, '..', 'src', 'app', 'profile', '[username]', 'page.tsx');
let pageContent = fs.readFileSync(pagePath, 'utf8');

if (!pageContent.includes('foundPosts')) {
  pageContent = pageContent.replace(
    /const \[foundProjects, collaborationsCount\] = await Promise\.all\(\[/,
    `const [foundProjects, foundPosts, collaborationsCount] = await Promise.all([`
  );

  const postsQueryBlock = `      prisma.post.findMany({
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
          postTags: {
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
      }),\n      prisma.projectCollaborator.count({`;

  pageContent = pageContent.replace(/prisma\.projectCollaborator\.count\(\{/, postsQueryBlock);

  const mappingBlock = `    const mapPostTypeToKind = (type: string) => {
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
              versionTag: latestVer ? latestVer.label : undefined,
            }
          : undefined,
        imageUrl: coverMedia?.fileUrl || null,
        imageAlt: post.title,
        tags: post.postTags.map((pt) => pt.tag.name),
        likeCount: post._count.likes,
        hasLiked: isLikedByViewer,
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
    });\n\n    return {`;

  pageContent = pageContent.replace(/return\s*\{\s*data:\s*\{\s*foundInDb:\s*true,/s, mappingBlock + '\n      data: {\n        foundInDb: true,');

  pageContent = pageContent.replace(
    /projects:\s*mappedProjects,\s*\},/s,
    'projects: mappedProjects,\n        posts: mappedPosts,\n      },'
  );

  fs.writeFileSync(pagePath, pageContent, 'utf8');
  console.log('Successfully updated page.tsx with foundPosts querying and mapping');
}
