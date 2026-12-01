const fs = require("fs");
let content = fs.readFileSync("prisma/schema.prisma", "utf8");

// 1. NotificationType additions
content = content.replace(
  /IdeaNewMessage\r?\n\}/,
  "IdeaNewMessage\r\n  // Post Notifications\r\n  PostLike\r\n  PostComment\r\n  PostCommentReply\r\n  PostFeedback\r\n  PostVersionAdded\r\n  PollVote\r\n}"
);

// 2. Add enums before model User
const enumsToAdd = `
enum PostType {
  WorkInProgress
  WorkShowcase
  BehindTheScenes
  ProjectUpdate
  CollaborationCall
  CreativeDiscussion
}

enum PostStatus {
  Draft
  Published
  Archived
}

enum PostVisibility {
  Public
  FollowersOnly
  CollaboratorsOnly
  Private
}
`;
content = content.replace(/model User \{/, enumsToAdd.trim() + "\r\n\r\nmodel User {");

// 3. User model additions (under ideaActivities)
const userRelations = `  ideaActivities         IdeaActivityLog[]             @relation("IdeaActivityActor")
  // Post Module Relations
  createdPosts           Post[]                        @relation("PostCreator")
  postComments           PostComment[]                 @relation("UserPostComments")
  postCommentLikes       PostCommentLike[]             @relation("UserPostCommentLikes")
  postLikes              PostLike[]                    @relation("UserPostLikes")
  postBookmarks          PostBookmark[]                @relation("UserPostBookmarks")
  postPollVotes          PostPollVote[]                @relation("UserPostPollVotes")`;

content = content.replace(
  /ideaActivities\s+IdeaActivityLog\[\]\s+\@relation\("IdeaActivityActor"\)/,
  userRelations
);

// 4. Project model addition (under projectTags)
content = content.replace(
  /projectTags\s+ProjectTag\[\]\r?\n\s+notifications\s+Notification\[\]/,
  "projectTags       ProjectTag[]\r\n  posts             Post[]\r\n  notifications     Notification[]"
);

// 5. Idea model addition (under activityLogs)
content = content.replace(
  /activityLogs\s+IdeaActivityLog\[\]\r?\n\s+notifications\s+Notification\[\]/,
  "activityLogs     IdeaActivityLog[]\r\n  posts            Post[]\r\n  notifications    Notification[]"
);

// 6. Tag model addition (under projectTags in model Tag)
content = content.replace(
  /(model Tag \{[^}]+?projectTags\s+ProjectTag\[\]\r?\n)/,
  "$1  postTags    PostTag[]\r\n"
);

// 7. Notification model additions
content = content.replace(
  /relatedIdea\s+Idea\?\s+\@relation\(fields: \[relatedIdeaId\], references: \[id\], onDelete: Cascade\)\r?\n\s+isRead/,
  `relatedIdea         Idea?            @relation(fields: [relatedIdeaId], references: [id], onDelete: Cascade)\r\n  relatedPostId       String?\r\n  relatedPost         Post?            @relation(fields: [relatedPostId], references: [id], onDelete: Cascade)\r\n  isRead`
);

content = content.replace(
  /\@\@index\(\[relatedIdeaId\]\)\r?\n\s+\@\@map\("notifications"\)/,
  `@@index([relatedIdeaId])\r\n  @@index([relatedPostId])\r\n  @@map("notifications")`
);

// 8. Append post models
const postModels = `
// ==========================================
// === POST MODULE MODELS ===================
// ==========================================

model Post {
  id                  String         @id @default(uuid())
  creatorId           String
  creator             User           @relation("PostCreator", fields: [creatorId], references: [id], onDelete: Cascade)
  title               String
  description         String?        @db.Text
  type                PostType       @default(WorkInProgress)
  status              PostStatus     @default(Draft)
  visibility          PostVisibility @default(Public)
  category            String?
  feedbackRequested   Boolean        @default(false)
  feedbackPrompt      String?        @db.Text
  projectId           String?
  project             Project?       @relation(fields: [projectId], references: [id], onDelete: SetNull)
  ideaId              String?
  idea                Idea?          @relation(fields: [ideaId], references: [id], onDelete: SetNull)
  collaborationSkills String[]       @default([])
  metadata            Json           @default("{}")
  createdAt           DateTime       @default(now())
  updatedAt           DateTime       @updatedAt
  publishedAt         DateTime?

  media         PostMedia[]
  versions      PostVersion[]
  poll          PostPoll?
  comments      PostComment[]
  likes         PostLike[]
  bookmarks     PostBookmark[]
  tags          PostTag[]
  notifications Notification[]

  @@index([creatorId])
  @@index([status])
  @@index([visibility])
  @@index([type])
  @@index([category])
  @@index([createdAt])
  @@index([status, visibility, createdAt])
  @@map("posts")
}

model PostVersion {
  id            String        @id @default(uuid())
  postId        String
  post          Post          @relation(fields: [postId], references: [id], onDelete: Cascade)
  versionNumber Int
  label         String?
  changeNotes   String?       @db.Text
  isFinal       Boolean       @default(false)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  media       PostMedia[]
  comments    PostComment[]
  pollOptions PostPollOption[]

  @@unique([postId, versionNumber])
  @@index([postId])
  @@map("post_versions")
}

model PostMedia {
  id            String       @id @default(uuid())
  postId        String
  post          Post         @relation(fields: [postId], references: [id], onDelete: Cascade)
  versionId     String?
  version       PostVersion? @relation(fields: [versionId], references: [id], onDelete: SetNull)
  storagePath   String
  fileUrl       String
  fileName      String
  mimeType      String
  fileSize      Int
  thumbnailUrl  String?
  caption       String?
  order         Int          @default(0)
  createdAt     DateTime     @default(now())

  @@index([postId])
  @@index([versionId])
  @@map("post_media")
}

model PostPoll {
  id        String           @id @default(uuid())
  postId    String           @unique
  post      Post             @relation(fields: [postId], references: [id], onDelete: Cascade)
  question  String
  closedAt  DateTime?
  createdAt DateTime         @default(now())

  options   PostPollOption[]
  votes     PostPollVote[]

  @@map("post_polls")
}

model PostPollOption {
  id        String         @id @default(uuid())
  pollId    String
  poll      PostPoll       @relation(fields: [pollId], references: [id], onDelete: Cascade)
  text      String
  order     Int            @default(0)
  mediaUrl  String?
  versionId String?
  version   PostVersion?   @relation(fields: [versionId], references: [id], onDelete: SetNull)
  votes     PostPollVote[]

  @@index([pollId])
  @@map("post_poll_options")
}

model PostPollVote {
  id        String         @id @default(uuid())
  pollId    String
  poll      PostPoll       @relation(fields: [pollId], references: [id], onDelete: Cascade)
  optionId  String
  option    PostPollOption @relation(fields: [optionId], references: [id], onDelete: Cascade)
  userId    String
  user      User           @relation("UserPostPollVotes", fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime       @default(now())

  @@unique([pollId, userId])
  @@index([optionId])
  @@index([userId])
  @@map("post_poll_votes")
}

model PostComment {
  id          String            @id @default(uuid())
  postId      String
  post        Post              @relation(fields: [postId], references: [id], onDelete: Cascade)
  versionId   String?
  version     PostVersion?      @relation(fields: [versionId], references: [id], onDelete: SetNull)
  authorId    String
  author      User              @relation("UserPostComments", fields: [authorId], references: [id], onDelete: Cascade)
  parentId    String?
  parent      PostComment?      @relation("PostCommentReplies", fields: [parentId], references: [id], onDelete: Cascade)
  replies     PostComment[]     @relation("PostCommentReplies")
  content     String            @db.Text
  isFeedback  Boolean           @default(false)
  createdAt   DateTime          @default(now())
  updatedAt   DateTime          @default(now()) @updatedAt

  likes       PostCommentLike[]

  @@index([postId])
  @@index([versionId])
  @@index([authorId])
  @@index([parentId])
  @@map("post_comments")
}

model PostCommentLike {
  id        String      @id @default(uuid())
  commentId String
  comment   PostComment @relation(fields: [commentId], references: [id], onDelete: Cascade)
  userId    String
  user      User        @relation("UserPostCommentLikes", fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime    @default(now())

  @@unique([userId, commentId])
  @@index([commentId])
  @@index([userId])
  @@map("post_comment_likes")
}

model PostLike {
  id        String   @id @default(uuid())
  postId    String
  post      Post     @relation(fields: [postId], references: [id], onDelete: Cascade)
  userId    String
  user      User     @relation("UserPostLikes", fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([userId, postId])
  @@index([postId])
  @@index([userId])
  @@map("post_likes")
}

model PostBookmark {
  id        String   @id @default(uuid())
  postId    String
  post      Post     @relation(fields: [postId], references: [id], onDelete: Cascade)
  userId    String
  user      User     @relation("UserPostBookmarks", fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([userId, postId])
  @@index([postId])
  @@index([userId])
  @@map("post_bookmarks")
}

model PostTag {
  id     String @id @default(uuid())
  postId String
  post   Post   @relation(fields: [postId], references: [id], onDelete: Cascade)
  tagId  String
  tag    Tag    @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@unique([postId, tagId])
  @@index([postId])
  @@index([tagId])
  @@map("post_tags")
}
`;

content += "\r\n" + postModels;
fs.writeFileSync("prisma/schema.prisma", content, "utf8");
console.log("Applied post schema successfully");
