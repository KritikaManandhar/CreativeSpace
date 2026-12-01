const fs = require("fs");
let dc = fs.readFileSync("src/components/dashboard/DashboardClient.tsx", "utf8");

// 1. Add import
dc = dc.replace(
  'import { MyPostsSection } from "./MyPostsSection";',
  'import { MyPostsSection } from "./MyPostsSection";\r\nimport { AddPostVersionModal } from "./AddPostVersionModal";'
);

// 2. Add state
dc = dc.replace(
  "  const [messagingBooking, setMessagingBooking] = useState<UnifiedBookingItem | null>(null);",
  "  const [messagingBooking, setMessagingBooking] = useState<UnifiedBookingItem | null>(null);\r\n  const [addVersionPostId, setAddVersionPostId] = useState<string | null>(null);"
);

// 3. Add useEffect to load posts
const loadEffect = `  // Load real posts and drafts for user
  React.useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;
    async function loadUserPosts() {
      try {
        const [pubRes, draftRes] = await Promise.all([
          fetch(\`/api/posts?creatorId=\${currentUser.id}&status=Published\`),
          fetch(\`/api/posts?creatorId=\${currentUser.id}&status=Draft\`),
        ]);
        const pubJson = await pubRes.json();
        const draftJson = await draftRes.json();
        const combined = [
          ...(draftJson.data?.posts || []),
          ...(pubJson.data?.posts || []),
        ];
        if (active && combined.length > 0) {
          setPosts(combined);
        }
      } catch {
        // Fallback
      }
    }
    loadUserPosts();
    return () => {
      active = false;
    };
  }, [currentUser?.id]);
`;

dc = dc.replace(
  "  // Subscribe to persistent project store",
  loadEffect + "\r\n  // Subscribe to persistent project store"
);

// 4. Update handleDeletePost and add handlePublishDraft
const postHandlers = `  const handlePublishDraft = async (postId: string) => {
    try {
      const res = await fetch(\`/api/posts/\${postId}\`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Published" }),
      });
      if (res.ok) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, status: "Published" } : p))
        );
        showToast("Draft Published", "Your post is now published to the Community Feed.");
      }
    } catch {
      showToast("Error", "Failed to publish draft.");
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await fetch(\`/api/posts/\${postId}\`, { method: "DELETE" });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast("Post Removed", "The post has been deleted from your studio.");
    } catch {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast("Post Removed", "The post has been deleted from your studio.");
    }
  };`;

dc = dc.replace(
  /  const handleDeletePost = \(postId: string\) => \{[\s\S]+?  \};/,
  postHandlers
);

// 5. Update MyPostsSection props
dc = dc.replace(
  "              onDeletePost={handleDeletePost}",
  "              onDeletePost={handleDeletePost}\r\n              onPublishDraft={handlePublishDraft}\r\n              onAddVersion={(postId) => setAddVersionPostId(postId)}"
);

// 6. Add modal render before Floating Toast Notification Container
const modalRender = `        {addVersionPostId && (
          <AddPostVersionModal
            isOpen={Boolean(addVersionPostId)}
            postId={addVersionPostId}
            postTitle={posts.find((p) => p.id === addVersionPostId)?.title}
            onClose={() => setAddVersionPostId(null)}
            onVersionAdded={() => {
              showToast("Version Added", "New version has been saved to your post.");
            }}
          />
        )}
`;

dc = dc.replace(
  "{/* Floating Toast Notification Container",
  modalRender + "\r\n        {/* Floating Toast Notification Container"
);

fs.writeFileSync("src/components/dashboard/DashboardClient.tsx", dc, "utf8");
console.log("Updated DashboardClient.tsx successfully");
