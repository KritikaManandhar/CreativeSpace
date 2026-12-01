const fs = require("fs");
let content = fs.readFileSync("src/data/mockFeed.ts", "utf8");
content = content.replace(
  'export type FeedStreamTab = "for-you" | "following" | "critiques" | "saved";',
  'export type FeedStreamTab = "for-you" | "following" | "explore" | "latest" | "critiques" | "saved";'
);
fs.writeFileSync("src/data/mockFeed.ts", content, "utf8");
console.log("Updated mockFeed.ts");
