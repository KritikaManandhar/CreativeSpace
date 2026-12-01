import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function POST(req: NextRequest) {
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

  await supabase.auth.signOut();

  const response = NextResponse.json({ success: true });
  cookieActions.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });

  return response;
}
