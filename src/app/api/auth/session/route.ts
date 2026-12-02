import { NextResponse } from "next/server";
import { getVerifiedServerAuth } from "@/lib/supabase/auth";
import { isSupabasePublicConfigured } from "@/lib/supabase/config";

/**
 * Returns the current verified authenticated user summary without leaking secrets or cookies.
 */
export async function GET(): Promise<Response> {
  const configured = isSupabasePublicConfigured();
  if (!configured) {
    return NextResponse.json(
      { configured: false, authenticated: false, user: null },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const auth = await getVerifiedServerAuth();
  return NextResponse.json(
    {
      configured: true,
      authenticated: Boolean(auth),
      user: auth?.user ?? null,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
