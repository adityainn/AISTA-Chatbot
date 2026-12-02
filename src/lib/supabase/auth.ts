import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { assertServerContext } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { sanitizeRedirectPath } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AuthenticatedUser } from "@/types/auth";

assertServerContext("Supabase server auth DAL");

export interface VerifiedServerAuthContext {
  user: AuthenticatedUser;
  rawUser: User;
}

export function mapSupabaseUser(user: User, displayNameOverride?: string | null): AuthenticatedUser {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metaName =
    typeof metadata.display_name === "string"
      ? metadata.display_name
      : typeof metadata.full_name === "string"
        ? metadata.full_name
        : typeof metadata.name === "string"
          ? metadata.name
          : null;
  const metaAvatar =
    typeof metadata.avatar_url === "string" ? metadata.avatar_url : null;
  const emailName = user.email ? user.email.split("@")[0] ?? "User" : "User";

  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at),
    displayName:
      displayNameOverride?.trim() || metaName?.trim() || emailName,
    avatarUrl: metaAvatar,
    createdAt: user.created_at ?? null,
  };
}

/**
 * Verifies the caller's session against Supabase Auth via getUser().
 * Never relies solely on unverified cookies or client-supplied user IDs.
 */
export async function getVerifiedServerAuth(): Promise<VerifiedServerAuthContext | null> {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return null;
    }

    let profileDisplayName: string | null = null;
    let profileAvatarUrl: string | null = null;
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profile) {
        if (typeof profile.display_name === "string") {
          profileDisplayName = profile.display_name;
        }
        if (typeof profile.avatar_url === "string") {
          profileAvatarUrl = profile.avatar_url;
        }
      }
    } catch {
      // Schema migrations may not be applied yet; keep user auth usable.
    }

    const mapped = mapSupabaseUser(data.user, profileDisplayName);
    if (profileAvatarUrl) {
      mapped.avatarUrl = profileAvatarUrl;
    }

    return {
      user: mapped,
      rawUser: data.user,
    };
  } catch {
    return null;
  }
}

/**
 * Server Component / Page route guard: redirects unauthenticated visitors to /login.
 */
export async function requireAuthenticatedPageUser(
  nextPath = "/settings"
): Promise<VerifiedServerAuthContext> {
  const auth = await getVerifiedServerAuth();
  if (!auth) {
    const safeNext = sanitizeRedirectPath(nextPath, "/");
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  return auth;
}

/**
 * API Route Handler authorization check: fails closed with HTTP 401 when unauthenticated.
 */
export async function requireApiAuthenticatedUser(): Promise<VerifiedServerAuthContext> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new ProviderError({
      code: "MISSING_CREDENTIALS",
      statusCode: 503,
      message:
        "Authentication backend is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      retryable: false,
    });
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new ProviderError({
      code: "INVALID_CREDENTIALS",
      statusCode: 401,
      message: "Authentication required. Please sign in to continue.",
      retryable: false,
    });
  }

  return {
    user: mapSupabaseUser(data.user),
    rawUser: data.user,
  };
}

/**
 * Ensures initial profiles & user_preferences rows exist for a newly verified user
 * when the database schema has been applied. Fails gracefully otherwise.
 */
export async function ensureUserProfileBootstrap(user: User): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return;
  }

  const mapped = mapSupabaseUser(user);
  try {
    await supabase.from("profiles").upsert(
      {
        id: user.id,
        display_name: mapped.displayName,
        avatar_url: mapped.avatarUrl,
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    await supabase.from("user_preferences").upsert(
      {
        user_id: user.id,
        theme: "dark",
      },
      { onConflict: "user_id", ignoreDuplicates: true }
    );
  } catch {
    // Migration may not be applied yet; defer cleanly without breaking sign-in.
  }
}
