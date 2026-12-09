import React from "react";
import { AdminContentClient } from "@/components/admin/AdminContentClient";

export const dynamic = "force-dynamic";

export default function AdminContentPage({
  searchParams,
}: {
  searchParams?: { tab?: string };
}) {
  return <AdminContentClient initialTab={searchParams?.tab} />;
}
