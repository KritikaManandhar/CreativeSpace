import React from "react";
import { redirect } from "next/navigation";
import { evaluateAdminPageAccess } from "@/lib/page-auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await evaluateAdminPageAccess("/admin");

  if (!access.allowed) {
    if (access.status === 401 && access.redirectTo) {
      redirect(access.redirectTo);
    }
    return (
      <main className="min-h-screen bg-[#F6F3EB] text-[#282B2A] flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-md rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] p-8 shadow-[0_2px_8px_rgba(32,59,53,0.04)]">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#5D635F]">
            403 · Governance Guard
          </p>
          <h1 className="mt-2 font-serif text-2xl text-[#203B35]">Access Denied</h1>
          <p className="mt-2 text-sm text-[#282B2A]/75">{access.message}</p>
        </div>
      </main>
    );
  }

  return <AdminShell adminUser={access.user}>{children}</AdminShell>;
}
