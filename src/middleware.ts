import { NextRequest, NextResponse } from "next/server";
import { createMiddlewareClient as createSupabaseMiddlewareClient } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const { supabase, response } = createSupabaseMiddlewareClient(request);

  // Verify and refresh active Supabase session cookies
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (!user) {
    const loginUrl = new URL("/login", request.url);
    const callbackTarget = search ? `${pathname}${search}` : pathname;
    loginUrl.searchParams.set("callbackUrl", callbackTarget);
    return NextResponse.redirect(loginUrl);
  }

  // Admin routes require authoritative ADMIN role in synced app_metadata
  if (pathname.startsWith("/admin")) {
    const role = user.app_metadata?.role;
    if (role !== "ADMIN") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
    "/settings/:path*",
    "/messages/:path*",
    "/feed/:path*",
    "/ideas/new",
    "/ideas/:path*/edit",
    "/projects/:path*/edit",
  ],
};
