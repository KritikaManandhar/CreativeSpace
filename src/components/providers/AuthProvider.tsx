"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { hasPublicSupabaseAnonKey } from "@/lib/supabase/client";
import type { AuthenticatedSessionUser } from "@/lib/auth";

export interface SessionUser extends AuthenticatedSessionUser {
  name?: string;
}

export interface ClientSession {
  user: SessionUser;
  expires?: string;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  session: ClientSession | null;
  status: AuthStatus;
  user: SessionUser | null;
  refreshSession: () => Promise<ClientSession | null>;
  signOut: (options?: { callbackUrl?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<ClientSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const fetchSessionProfile = useCallback(async (): Promise<ClientSession | null> => {
    try {
      const res = await fetch("/api/auth/session", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) {
        setSession(null);
        setStatus("unauthenticated");
        return null;
      }
      const data = await res.json();
      if (data?.user) {
        const enrichedUser: SessionUser = {
          ...data.user,
          name: data.user.displayName || data.user.username,
        };
        const newSession: ClientSession = {
          user: enrichedUser,
          expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        };
        setSession(newSession);
        setStatus("authenticated");
        return newSession;
      } else {
        setSession(null);
        setStatus("unauthenticated");
        return null;
      }
    } catch {
      setSession(null);
      setStatus("unauthenticated");
      return null;
    }
  }, []);

  useEffect(() => {
    fetchSessionProfile();

    if (!hasPublicSupabaseAnonKey) {
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        await fetchSessionProfile();
      } else if (event === "SIGNED_OUT") {
        setSession(null);
        setStatus("unauthenticated");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchSessionProfile, supabase]);

  const signOut = useCallback(
    async (options?: { callbackUrl?: string }) => {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.error("Supabase client signOut error:", err);
      }
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        // Ignore network errors on logout
      }
      setSession(null);
      setStatus("unauthenticated");
      const target = options?.callbackUrl || "/";
      router.push(target);
      router.refresh();
    },
    [router, supabase]
  );

  const contextValue = useMemo(
    () => ({
      session,
      status,
      user: session?.user ?? null,
      refreshSession: fetchSessionProfile,
      signOut,
    }),
    [session, status, fetchSessionProfile, signOut]
  );

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/**
 * Active Supabase session hook.
 */
export function useSession() {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      data: null,
      status: "unauthenticated" as AuthStatus,
      update: async () => null,
    };
  }
  return {
    data: context.session,
    status: context.status,
    update: context.refreshSession,
  };
}

/**
 * Sign out of active Supabase session.
 */
export async function signOut(options?: { callbackUrl?: string }) {
  const supabase = createSupabaseBrowserClient();
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.error("SignOut error:", err);
  }
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Ignore network errors
  }
  if (typeof window !== "undefined") {
    window.location.href = options?.callbackUrl || "/";
  }
}

/**
 * Fetch active Supabase session.
 */
export async function getSession(): Promise<ClientSession | null> {
  try {
    const res = await fetch("/api/auth/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.user) return null;
    return {
      user: {
        ...data.user,
        name: data.user.displayName || data.user.username,
      },
      expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}
