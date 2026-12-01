const fs = require("fs");

// 1. PostDetailClient.tsx
let pdc = fs.readFileSync("src/components/posts/PostDetailClient.tsx", "utf8");
pdc = pdc.replace(
  "createPostComment(post.id, {\n        content: text,\n        parentId: commentId,\n      });",
  "createPostComment(post.id, {\n        content: text,\n        parentId: commentId,\n        isFeedback: false,\n      });"
);
pdc = pdc.replace(
  "createPostComment(post.id, {\r\n        content: text,\r\n        parentId: commentId,\r\n      });",
  "createPostComment(post.id, {\r\n        content: text,\r\n        parentId: commentId,\r\n        isFeedback: false,\r\n      });"
);
fs.writeFileSync("src/components/posts/PostDetailClient.tsx", pdc, "utf8");

// 2. PostComposerModal.tsx
let pcm = fs.readFileSync("src/components/feed/PostComposerModal.tsx", "utf8");
pcm = pcm.replace(
  `interface PostComposerModalProps {
  isOpen: boolean;
  initialType?: FunctionalPostType;
  currentAuthor: FeedCreatorSummary;
  onClose: () => void;
  onPostCreated: (newPost: PostDetailItem) => void;
}`,
  `interface PostComposerModalProps {
  isOpen: boolean;
  initialType?: FunctionalPostType;
  initialKind?: string;
  currentAuthor: FeedCreatorSummary;
  onClose: () => void;
  onPostCreated?: (newPost: PostDetailItem) => void;
  onPublishPreviewPost?: (newPost: any) => void;
}`
);
pcm = pcm.replace(
  `export function PostComposerModal({
  isOpen,
  initialType = "WorkInProgress",
  currentAuthor,
  onClose,
  onPostCreated,
}: PostComposerModalProps) {
  const [postType, setPostType] = useState<FunctionalPostType>(initialType);`,
  `function resolveInitialPostType(type?: FunctionalPostType, kind?: string): FunctionalPostType {
  if (type) return type;
  if (kind === "Process Log") return "BehindTheScenes";
  if (kind === "Critique Request") return "WorkInProgress";
  if (kind === "Milestone") return "WorkShowcase";
  if (kind === "Project Update") return "ProjectUpdate";
  return "WorkInProgress";
}

export function PostComposerModal({
  isOpen,
  initialType,
  initialKind,
  currentAuthor,
  onClose,
  onPostCreated,
  onPublishPreviewPost,
}: PostComposerModalProps) {
  const defaultType = resolveInitialPostType(initialType, initialKind);
  const [postType, setPostType] = useState<FunctionalPostType>(defaultType);`
);
pcm = pcm.replace(
  `      const created = await createPost(postInput);
      onPostCreated(created);`,
  `      const created = await createPost(postInput);
      if (onPostCreated) onPostCreated(created);
      if (onPublishPreviewPost) onPublishPreviewPost(created);`
);
fs.writeFileSync("src/components/feed/PostComposerModal.tsx", pcm, "utf8");

// 3. PublicIdeaView.tsx
let piv = fs.readFileSync("src/components/ideas/PublicIdeaView.tsx", "utf8");
piv = piv.replace("roles={idea.roles}", "roles={idea.roles as any}");
fs.writeFileSync("src/components/ideas/PublicIdeaView.tsx", piv, "utf8");

console.log("Types fixed successfully");
