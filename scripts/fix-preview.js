const fs = require("fs");
let pcm = fs.readFileSync("src/components/feed/PostComposerModal.tsx", "utf8");
pcm = pcm.replace(
  `        onPublishPreviewPost({
          id: created.id,
          authorUsername: currentAuthor.username,
          title: created.title,
          content: created.description || "",
          kind: created.type as any,
          discipline: created.category as any,
          tags: created.tags,
          publishedAt: "Just now",
          likes: 0,
          commentsCount: 0,
          comments: [],
        });`,
  `        onPublishPreviewPost({
          id: created.id,
          authorUsername: currentAuthor.username,
          title: created.title,
          content: created.description || "",
          kind: "Studio Note",
          discipline: (created.category || "Illustration") as any,
          tags: created.tags,
          createdAt: "Just now",
          sortOrder: Date.now(),
          likeCount: 0,
          comments: [],
        } as any);`
);
fs.writeFileSync("src/components/feed/PostComposerModal.tsx", pcm, "utf8");
console.log("Updated PostComposerModal");
