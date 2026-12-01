const fs = require("fs");
let cf = fs.readFileSync("src/components/feed/CommunityFeed.tsx", "utf8");

// 1. Add dbPosts state and API fetching
const stateAddition = `  // Local React state for posts, interactions, filters, and composer preview
  const [dbPosts, setDbPosts] = useState<any[]>([]);
  const [posts, setPosts] = useState<FeedPostItem[]>(() => INITIAL_FEED_POSTS);`;

cf = cf.replace(
  "  // Local React state for posts, interactions, filters, and composer preview\r\n  const [posts, setPosts] = useState<FeedPostItem[]>(() => INITIAL_FEED_POSTS);",
  stateAddition
);
cf = cf.replace(
  "  // Local React state for posts, interactions, filters, and composer preview\n  const [posts, setPosts] = useState<FeedPostItem[]>(() => INITIAL_FEED_POSTS);",
  stateAddition
);

const fetchEffect = `  // Load real posts from backend API
  useEffect(() => {
    let active = true;
    async function loadFeed() {
      try {
        const params = new URLSearchParams();
        if (activeStream === "following") params.set("stream", "following");
        else if (activeStream === "saved") params.set("stream", "saved");
        else if (activeStream === "explore") params.set("stream", "explore");
        else if (activeStream === "latest") params.set("stream", "latest");
        else params.set("stream", "for-you");

        if (activeDiscipline && activeDiscipline !== "All") params.set("discipline", activeDiscipline);
        if (activeTag) params.set("tag", activeTag);
        if (searchQuery) params.set("search", searchQuery);

        const res = await fetch(\`/api/posts?\${params.toString()}\`);
        if (!res.ok) return;
        const json = await res.json();
        if (active && json.data?.posts && json.data.posts.length > 0) {
          setDbPosts(json.data.posts);
        }
      } catch (err) {
        // Fallback to local posts
      }
    }
    loadFeed();
    return () => {
      active = false;
    };
  }, [activeStream, activeDiscipline, activeTag, searchQuery]);
`;

cf = cf.replace(
  "  // Clear highlight outline after a short focus cue",
  fetchEffect + "\r\n  // Clear highlight outline after a short focus cue"
);

// 2. Add handleVotePoll and handlePostCreated
const handlersAddition = `  const handleVotePoll = async (postId: string, optionId: string) => {
    try {
      const res = await fetch(\`/api/posts/\${postId}/poll/vote\`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId }),
      });
      const data = await res.json();
      if (res.ok && data.data?.poll) {
        setDbPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, poll: data.data.poll } : p))
        );
      }
    } catch {
      // Ignored
    }
  };

  const handlePostCreated = (newPost: any) => {
    setDbPosts((prev) => [newPost, ...prev]);
    setActiveStream("for-you");
    setHasSessionChanges(true);
    setSessionNotice("Post published successfully to the Community Feed!");
  };
`;

cf = cf.replace(
  "  const handlePublishPreviewPost = (newPost: FeedPostItem) => {",
  handlersAddition + "\r\n  const handlePublishPreviewPost = (newPost: FeedPostItem) => {"
);

// 3. Connect API calls to toggleLike and toggleBookmark
cf = cf.replace(
  "  const handleToggleLike = (postId: string) => {\r\n    setLikedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));\r\n  };",
  `  const handleToggleLike = (postId: string) => {
    setLikedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));
    fetch(\`/api/posts/\${postId}/like\`, { method: "POST" }).catch(() => {});
  };`
);
cf = cf.replace(
  "  const handleToggleBookmark = (postId: string) => {\r\n    setBookmarkedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));\r\n  };",
  `  const handleToggleBookmark = (postId: string) => {
    setBookmarkedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));
    fetch(\`/api/posts/\${postId}/bookmark\`, { method: "POST" }).catch(() => {});
  };`
);

// 4. Update combined posts mapping in filteredPosts
cf = cf.replace(
  "    const list = posts.filter((post) => {",
  `    const allPosts = dbPosts.length > 0 ? [...dbPosts, ...posts.filter(p => !dbPosts.some(dp => dp.id === p.id))] : posts;
    const list = allPosts.filter((post) => {`
);

// 5. Pass onVotePoll to FeedPostCard and onPostCreated to PostComposerModal
cf = cf.replace(
  "                        onToggleCommentLike={handleToggleCommentLike}",
  "                        onToggleCommentLike={handleToggleCommentLike}\r\n                        onVotePoll={handleVotePoll}"
);

cf = cf.replace(
  "            onPublishPreviewPost={handlePublishPreviewPost}",
  "            onPublishPreviewPost={handlePublishPreviewPost}\r\n            onPostCreated={handlePostCreated}"
);

fs.writeFileSync("src/components/feed/CommunityFeed.tsx", cf, "utf8");
console.log("Updated CommunityFeed.tsx successfully");
