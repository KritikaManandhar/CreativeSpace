import { createBrowserClient } from "@supabase/ssr";
import { SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const publicAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

export const hasPublicSupabaseAnonKey =
  Boolean(publicAnonKey) && publicAnonKey !== "placeholder-anon-key";

const supabaseAnonKey = hasPublicSupabaseAnonKey
  ? publicAnonKey
  : "placeholder-anon-key";

let browserClientInstance: SupabaseClient | null = null;

export function createClient(): SupabaseClient {
  const clientOptions = hasPublicSupabaseAnonKey
    ? undefined
    : {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      };

  if (typeof window === "undefined") {
    return createBrowserClient(supabaseUrl, supabaseAnonKey, clientOptions);
  }
  if (!browserClientInstance) {
    browserClientInstance = createBrowserClient(
      supabaseUrl,
      supabaseAnonKey,
      clientOptions
    );
  }
  return browserClientInstance;
}

export const supabase = createClient();
