import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canViewPost } from "@/lib/post-auth";
import { fetchFullPostDetails } from "@/lib/post-service";
import { PostDetailClient } from "@/components/posts/PostDetailClient";

export const dynamic = "force-dynamic";

interface PostPageProps {
  params: {
    id: string;
  };
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const post = await prisma.post.findUnique({
    where: { id: params.id },
    select: { title: true, description: true, creator: { select: { displayName: true } } },
  });

  if (!post) {
    return { title: "Post Not Found | CreativeSpace" };
  }

  return {
    title: `${post.title} — by ${post.creator.displayName} | CreativeSpace`,
    description: post.description || "Creative post on CreativeSpace community.",
  };
}

export default async function PostPage({ params }: PostPageProps) {
  const user = await getCurrentUser();

  const post = await prisma.post.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      creatorId: true,
      status: true,
      visibility: true,
      projectId: true,
      ideaId: true,
    },
  });

  if (!post) {
    notFound();
  }

  const access = await canViewPost(user?.id ?? null, post);
  if (!access.allowed) {
    return (
      <div className="min-h-screen bg-[#F6F3EB] flex items-center justify-center p-6 text-center">
        <div className="max-w-md bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-3">
          <h2 className="font-serif text-2xl text-[#203B35]">Restricted Post</h2>
          <p className="text-sm text-stone-600">{access.reason || "You do not have permission to view this post."}</p>
        </div>
      </div>
    );
  }

  const postDetails = await fetchFullPostDetails(params.id, user?.id ?? null);
  if (!postDetails) {
    notFound();
  }

  return (
    <PostDetailClient
      initialPost={postDetails as any}
      currentUserId={user?.id ?? null}
    />
  );
}
