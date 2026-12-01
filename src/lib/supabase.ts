import { createClient as createBrowserClientHelper, supabase as browserSupabase } from "@/lib/supabase/client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "placeholder-anon-key";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Admin Supabase client with service-role privileges (server-side only)
const isBrowser = typeof window !== "undefined";
export const supabaseAdmin: SupabaseClient = createClient(
  supabaseUrl,
  !isBrowser && supabaseServiceKey ? supabaseServiceKey : supabaseAnonKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

export const supabase: SupabaseClient = browserSupabase;
export const createSupabaseBrowserClient = createBrowserClientHelper;
export default supabase;
