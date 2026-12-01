import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";
import { resolvePostLoginDestination } from "@/lib/login-utils";

async function deriveUniqueUsername(
  fullName: string | null | undefined,
  email: string
): Promise<string> {
  const cleanName = (fullName || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const cleanEmail = email
    .split("@")[0]
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const base =
    cleanName.length >= 3 ? cleanName : cleanEmail.length >= 3 ? cleanEmail : "creator";
  const trimmedBase = base.slice(0, 24).replace(/_+$/g, "") || "creator";

  let candidate = trimmedBase;
  let exists = await prisma.user.findUnique({ where: { username: candidate } });
  let counter = 1;

  while (exists) {
    const suffix = `_${counter}`;
    candidate = `${trimmedBase.slice(0, 30 - suffix.length)}${suffix}`;
    exists = await prisma.user.findUnique({ where: { username: candidate } });
    counter++;
  }

  return candidate;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const rawNext =
    requestUrl.searchParams.get("next") ||
    requestUrl.searchParams.get("callbackUrl") ||
    "/dashboard";

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=InvalidAuthCode", request.url)
    );
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "placeholder-anon-key";

  const cookieStore: { name: string; value: string; options?: any }[] = [];

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.push({ name, value, options });
        });
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data?.user) {
    console.error("Supabase OAuth code exchange error:", error);
    return NextResponse.redirect(
      new URL("/login?error=OAuthCallbackError", request.url)
    );
  }

  const authUser = data.user;
  const email = authUser.email?.toLowerCase().trim();

  if (!email) {
    return NextResponse.redirect(
      new URL("/login?error=MissingEmailFromProvider", request.url)
    );
  }

  try {
    // 1. Check if user already exists in CreativeSpace Prisma database
    let dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ id: authUser.id }, { email }],
      },
    });

    if (dbUser) {
      // Retain existing profile, database relationships, and USER/ADMIN roles
      const updateData: any = {};
      const providerAvatar =
        authUser.user_metadata?.avatar_url ||
        authUser.user_metadata?.picture ||
        null;
      if (!dbUser.avatarUrl && providerAvatar) {
        updateData.avatarUrl = providerAvatar;
      }

      if (Object.keys(updateData).length > 0) {
        dbUser = await prisma.user.update({
          where: { id: dbUser.id },
          data: updateData,
        });
      }

      // Sync role into Supabase app_metadata for fast middleware token access
      try {
        await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
          app_metadata: { role: dbUser.role },
        });
      } catch (metaErr) {
        console.warn("Unable to sync app_metadata role:", metaErr);
      }
    } else {
      // 2. New Google user: create CreativeSpace profile with default USER role
      const fullName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.user_metadata?.given_name ||
        null;
      const username = await deriveUniqueUsername(fullName, email);
      const displayName = fullName || username;
      const avatarUrl =
        authUser.user_metadata?.avatar_url ||
        authUser.user_metadata?.picture ||
        null;

      dbUser = await prisma.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            id: authUser.id,
            email,
            username,
            displayName,
            avatarUrl,
            role: UserRole.USER,
            isAdmin: false,
            passwordHash: `oauth:google:${authUser.id}`,
            disciplines: [],
          },
        });

        await tx.portfolio.create({
          data: {
            userId: newUser.id,
            customSlug: newUser.username,
          },
        });

        return newUser;
      });

      try {
        await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
          app_metadata: { role: UserRole.USER },
        });
      } catch (metaErr) {
        console.warn("Unable to sync app_metadata role:", metaErr);
      }
    }

    // Determine safe post-login destination respecting user role
    const destination = resolvePostLoginDestination({
      rawCallbackUrl: rawNext,
      currentOrigin: requestUrl.origin,
      userRole: dbUser.role,
    });

    const redirectResponse = NextResponse.redirect(
      new URL(destination, request.url)
    );

    // Apply any session cookies set by exchangeCodeForSession
    cookieStore.forEach(({ name, value, options }) => {
      redirectResponse.cookies.set(name, value, options);
    });

    return redirectResponse;
  } catch (syncError) {
    console.error("Error creating or syncing CreativeSpace profile:", syncError);
    return NextResponse.redirect(
      new URL("/login?error=ProfileSyncError", request.url)
    );
  }
}
