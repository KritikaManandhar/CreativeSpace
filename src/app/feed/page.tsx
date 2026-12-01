import React from "react";
import { redirect } from "next/navigation";
import { evaluateProtectedPageAccess } from "@/lib/page-auth";
import { CommunityFeed } from "@/components/feed/CommunityFeed";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const access = await evaluateProtectedPageAccess("/feed");
  if (!access.allowed) {
    redirect(access.redirectTo);
  }

  return <CommunityFeed />;
}
