import React from "react";
import { AdminUsersClient } from "@/components/admin/AdminUsersClient";

export const dynamic = "force-dynamic";

export default function AdminUsersPage({
  searchParams,
}: {
  searchParams?: { status?: string; userId?: string };
}) {
  return (
    <AdminUsersClient
      initialStatus={searchParams?.status}
      initialUserId={searchParams?.userId}
    />
  );
}
