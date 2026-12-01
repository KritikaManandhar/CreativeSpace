import type {
  CreatePostInput,
  UpdatePostInput,
  CreatePostVersionInput,
  UpdatePostVersionInput,
  CreatePostCommentInput,
  ConvertPostToProjectInput,
  ListPostsQuery,
} from "@/lib/validations/post";

export interface PostCreatorSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  disciplines: string[];
}

export interface PostMediaItem {
  id: string;
  storagePath: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  thumbnailUrl: string | null;
  caption: string | null;
  order: number;
  versionId?: string | null;
}

export interface PostVersionItem {
  id: string;
  versionNumber: number;
  label: string | null;
  changeNotes: string | null;
  isFinal: boolean;
  createdAt: string;
  media: {
    id: string;
    fileUrl: string;
    fileName: string;
    mimeType: string;
  }[];
}

export interface PostPollOptionItem {
  id: string;
  text: string;
  order: number;
  mediaUrl: string | null;
  versionId: string | null;
  voteCount: number;
  percentage: number;
}

export interface PostPollItem {
  id: string;
  question: string;
  closedAt: string | null;
  totalVotes: number;
  userVotedOptionId: string | null;
  options: PostPollOptionItem[];
}

export interface PostCommentReplyItem {
  id: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  likeCount: number;
  isLiked: boolean;
}

export interface PostCommentItem {
  id: string;
  content: string;
  isFeedback: boolean;
  createdAt: string;
  versionId: string | null;
  version: {
    id: string;
    versionNumber: number;
    label: string | null;
  } | null;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    disciplines: string[];
  };
  likeCount: number;
  isLiked: boolean;
  replies: PostCommentReplyItem[];
}

export interface PostDetailItem {
  id: string;
  creatorId: string;
  creator: PostCreatorSummary;
  title: string;
  description: string | null;
  type:
    | "WorkInProgress"
    | "WorkShowcase"
    | "BehindTheScenes"
    | "ProjectUpdate"
    | "CollaborationCall"
    | "CreativeDiscussion";
  status: "Draft" | "Published" | "Archived";
  visibility: "Public" | "FollowersOnly" | "CollaboratorsOnly" | "Private";
  category: string | null;
  feedbackRequested: boolean;
  feedbackPrompt: string | null;
  collaborationSkills: string[];
  createdAt: string;
  publishedAt: string | null;
  media: PostMediaItem[];
  versions: PostVersionItem[];
  poll: PostPollItem | null;
  tags: string[];
  project: {
    id: string;
    title: string;
    category: string;
    status: string;
  } | null;
  idea: {
    id: string;
    title: string;
    category: string;
    status: string;
  } | null;
  likeCount: number;
  commentCount: number;
  bookmarkCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  isFollowingAuthor: boolean;
}

export async function fetchPosts(query: Partial<ListPostsQuery> = {}): Promise<{
  posts: PostDetailItem[];
  nextCursor: string | null;
}> {
  const params = new URLSearchParams();
  if (query.stream) params.set("stream", query.stream);
  if (query.category) params.set("category", query.category);
  if (query.discipline) params.set("discipline", query.discipline);
  if (query.tag) params.set("tag", query.tag);
  if (query.type) params.set("type", query.type);
  if (query.creatorId) params.set("creatorId", query.creatorId);
  if (query.creatorUsername) params.set("creatorUsername", query.creatorUsername);
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.cursor) params.set("cursor", query.cursor);

  const res = await fetch(`/api/posts?${params.toString()}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to fetch posts");
  }
  return data.data;
}

export async function fetchPostById(id: string): Promise<PostDetailItem> {
  const res = await fetch(`/api/posts/${id}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to fetch post details");
  }
  return data.data;
}

export async function createPost(input: CreatePostInput): Promise<PostDetailItem> {
  const res = await fetch("/api/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to create post");
  }
  return data.data;
}

export async function updatePost(
  id: string,
  input: UpdatePostInput
): Promise<PostDetailItem> {
  const res = await fetch(`/api/posts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to update post");
  }
  return data.data;
}

export async function deletePost(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${id}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to delete post");
  }
}

export async function addPostVersion(
  id: string,
  input: CreatePostVersionInput
): Promise<PostVersionItem> {
  const res = await fetch(`/api/posts/${id}/versions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to add version");
  }
  return data.data;
}

export async function updatePostVersion(
  id: string,
  versionId: string,
  input: UpdatePostVersionInput
): Promise<PostVersionItem> {
  const res = await fetch(`/api/posts/${id}/versions/${versionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to update version");
  }
  return data.data;
}

export async function votePostPoll(
  id: string,
  optionId: string
): Promise<{ poll: PostPollItem }> {
  const res = await fetch(`/api/posts/${id}/poll/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ optionId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to vote in poll");
  }
  return data.data;
}

export async function togglePostLike(
  id: string
): Promise<{ liked: boolean; likeCount: number }> {
  const res = await fetch(`/api/posts/${id}/like`, {
    method: "POST",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to toggle like");
  }
  return data.data;
}

export async function togglePostBookmark(
  id: string
): Promise<{ bookmarked: boolean; bookmarkCount: number }> {
  const res = await fetch(`/api/posts/${id}/bookmark`, {
    method: "POST",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to toggle bookmark");
  }
  return data.data;
}

export async function fetchPostComments(
  id: string,
  versionId?: string
): Promise<{ comments: PostCommentItem[] }> {
  const params = versionId ? `?versionId=${versionId}` : "";
  const res = await fetch(`/api/posts/${id}/comments${params}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to fetch comments");
  }
  return data.data;
}

export async function createPostComment(
  id: string,
  input: CreatePostCommentInput
): Promise<PostCommentItem> {
  const res = await fetch(`/api/posts/${id}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to post comment");
  }
  return data.data;
}

export async function deletePostComment(
  id: string,
  commentId: string
): Promise<void> {
  const res = await fetch(`/api/posts/${id}/comments/${commentId}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to delete comment");
  }
}

export async function togglePostCommentLike(
  id: string,
  commentId: string
): Promise<{ liked: boolean; likeCount: number }> {
  const res = await fetch(`/api/posts/${id}/comments/${commentId}/like`, {
    method: "POST",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to like comment");
  }
  return data.data;
}

export async function convertPostToProject(
  id: string,
  input: ConvertPostToProjectInput
): Promise<{ action: string; projectId: string }> {
  const res = await fetch(`/api/posts/${id}/convert-to-project`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Failed to convert post to project");
  }
  return data.data;
}
