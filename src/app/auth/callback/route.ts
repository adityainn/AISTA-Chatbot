import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ensureUserProfileBootstrap } from "@/lib/supabase/auth";
import { sanitizeRedirectPath } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Handles Supabase Auth PKCE code exchange and email verification / password recovery OTP callbacks.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const errorDescription =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  const nextPath = sanitizeRedirectPath(url.searchParams.get("next"), "/");

  if (errorDescription) {
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent(errorDescription)}`,
        url.origin
      )
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      new URL("/login?error=auth_not_configured", url.origin)
    );
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error.message)}`, url.origin)
      );
    }
    if (data.user) {
      await ensureUserProfileBootstrap(data.user);
    }
    return NextResponse.redirect(new URL(nextPath, url.origin));
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (error) {
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error.message)}`, url.origin)
      );
    }
    if (data.user) {
      await ensureUserProfileBootstrap(data.user);
    }
    const target = type === "recovery" ? "/reset-password" : nextPath;
    return NextResponse.redirect(new URL(target, url.origin));
  }

  return NextResponse.redirect(new URL(nextPath, url.origin));
}
