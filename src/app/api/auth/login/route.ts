import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createServerClient } from "@supabase/ssr";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";
import { validateAccountEligibility, toSafeSessionUser } from "@/lib/auth";
import { resolvePostLoginDestination } from "@/lib/login-utils";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { LoginSchema } from "@/lib/validations/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse({
      email: typeof body?.email === "string" ? body.email.toLowerCase().trim() : "",
      password: typeof body?.password === "string" ? body.password : "",
    });

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Email and password are required",
        400
      );
    }

    const { email, password } = parsed.data;

    // 1. Authoritative lookup in CreativeSpace Prisma DB
    const dbUser = await prisma.user.findUnique({
      where: { email },
    });

    if (!dbUser || !dbUser.passwordHash) {
      return apiError("UNAUTHORIZED", "Invalid email or password", 401);
    }

    // 2. Validate password against Prisma passwordHash
    const isPasswordValid = await bcrypt.compare(password, dbUser.passwordHash);
    if (!isPasswordValid) {
      return apiError("UNAUTHORIZED", "Invalid email or password", 401);
    }

    // 3. Validate account status (suspension, soft deletion, email verification)
    const eligibility = validateAccountEligibility(dbUser);
    if (!eligibility.eligible) {
      return apiError("FORBIDDEN", eligibility.message, 403);
    }

    // 4. Ensure user exists in Supabase Auth and stays synced with authoritative Prisma profile
    let existingAuthUser: any = null;
    try {
      const { data: byIdData } = await supabaseAdmin.auth.admin.getUserById(dbUser.id);
      if (byIdData?.user) {
        existingAuthUser = byIdData.user;
      }
    } catch {
      // Fall through to email scan if dbUser.id differs from Supabase Auth ID
    }

    if (!existingAuthUser) {
      let page = 1;
      const perPage = 200;
      while (!existingAuthUser) {
        const { data: userList, error: listError } =
          await supabaseAdmin.auth.admin.listUsers({ page, perPage });
        if (listError || !userList?.users?.length) break;
        existingAuthUser =
          userList.users.find((u) => u.email?.toLowerCase() === email) || null;
        if (userList.users.length < perPage) break;
        page += 1;
      }
    }

    if (!existingAuthUser) {
      const { data: newAuthData, error: createError } =
        await supabaseAdmin.auth.admin.createUser({
          id: dbUser.id,
          email,
          password,
          email_confirm: true,
          user_metadata: {
            displayName: dbUser.displayName,
            username: dbUser.username,
          },
          app_metadata: {
            role: dbUser.role,
          },
        });

      if (createError || !newAuthData?.user) {
        console.error("Failed to sync user to Supabase Auth:", createError);
        return apiError(
          "SERVICE_UNAVAILABLE",
          "Authentication service temporarily unavailable. Please try again shortly.",
          503
        );
      }
    } else {
      await supabaseAdmin.auth.admin.updateUserById(existingAuthUser.id, {
        password,
        email_confirm: true,
        user_metadata: {
          displayName: dbUser.displayName,
          username: dbUser.username,
        },
        app_metadata: {
          role: dbUser.role,
        },
      });
    }

    // 5. Establish Supabase session cookies using SSR client
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "placeholder-anon-key";

    const cookieActions: { name: string; value: string; options?: any }[] = [];

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieActions.push({ name, value, options });
          });
        },
      },
    });

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      console.error("Supabase SSR signInWithPassword error:", signInError);
      return apiError("UNAUTHORIZED", "Invalid email or password", 401);
    }

    // Track true login activity timestamp
    try {
      if (typeof (prisma.user as { update?: unknown })?.update === "function") {
        await prisma.user.update({
          where: { id: dbUser.id },
          data: { lastActiveAt: new Date() },
        });
      }
    } catch {
      // Non-blocking activity touch
    }

    const safeUser = toSafeSessionUser(dbUser);
    const destination = resolvePostLoginDestination({
      rawCallbackUrl: body?.callbackUrl,
      currentOrigin: req.nextUrl.origin,
      userRole: dbUser.role,
    });

    const response = NextResponse.json({
      success: true,
      user: safeUser,
      destination,
    });

    // Apply the SSR session cookies
    cookieActions.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
