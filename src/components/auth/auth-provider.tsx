"use client";

import * as React from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/types/auth";

export interface AuthContextValue {
  user: AuthenticatedUser | null;
  loading: boolean;
  supabaseConfigured: boolean;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
  refreshSession: () => Promise<AuthenticatedUser | null>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  loading: false,
  supabaseConfigured: false,
  sessionExpiredNotice: null,
  clearSessionExpiredNotice: () => {},
  refreshSession: async () => null,
  signOut: async () => {},
});

export function useAuth(): AuthContextValue {
  return React.useContext(AuthContext);
}

interface AuthProviderProps {
  supabaseConfigured: boolean;
  children: React.ReactNode;
}

export function AuthProvider({
  supabaseConfigured,
  children,
}: AuthProviderProps) {
  const [user, setUser] = React.useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = React.useState<boolean>(supabaseConfigured);
  const [sessionExpiredNotice, setSessionExpiredNotice] = React.useState<
    string | null
  >(null);
  const previousUserIdRef = React.useRef<string | null>(null);

  const refreshSession = React.useCallback(async (): Promise<AuthenticatedUser | null> => {
    if (!supabaseConfigured) {
      return null;
    }

    try {
      const response = await fetch("/api/auth/session", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        setUser(null);
        return null;
      }
      const data = (await response.json()) as {
        user?: AuthenticatedUser | null;
      };
      const verifiedUser = data.user ?? null;
      if (previousUserIdRef.current && !verifiedUser) {
        setSessionExpiredNotice(
          "Your session has ended. Sign in again to access cloud conversations."
        );
      }
      previousUserIdRef.current = verifiedUser?.id ?? null;
      setUser(verifiedUser);
      return verifiedUser;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, [supabaseConfigured]);

  React.useEffect(() => {
    if (!supabaseConfigured) {
      return;
    }

    let cancelled = false;
    void (async () => {
      if (!cancelled) {
        await refreshSession();
      }
    })();

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => {
        cancelled = true;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        const hadUser = Boolean(previousUserIdRef.current);
        previousUserIdRef.current = null;
        setUser(null);
        setLoading(false);
        if (hadUser) {
          setSessionExpiredNotice(
            "You have been signed out. Guest local mode is active."
          );
        }
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY"
      ) {
        setSessionExpiredNotice(null);
        void refreshSession();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabaseConfigured, refreshSession]);

  const signOut = React.useCallback(async () => {
    setSessionExpiredNotice(null);
    previousUserIdRef.current = null;
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut({ scope: "local" });
      }
      await fetch("/api/auth/signout", {
        method: "POST",
        cache: "no-store",
      });
    } finally {
      setUser(null);
    }
  }, []);

  const clearSessionExpiredNotice = React.useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      supabaseConfigured,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      refreshSession,
      signOut,
    }),
    [
      user,
      loading,
      supabaseConfigured,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      refreshSession,
      signOut,
    ]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
