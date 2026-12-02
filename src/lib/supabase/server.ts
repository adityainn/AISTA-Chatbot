import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { assertServerContext, getServerEnv } from "@/lib/ai/config";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

assertServerContext("Supabase server client");

/**
 * Creates a request-scoped Supabase server client using Next.js async cookies().
 * Uses getAll/setAll cookie handlers per @supabase/ssr guidelines.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const config = getSupabasePublicConfig();
  if (!config) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate response cookies directly;
          // src/proxy.ts handles session cookie writes during page navigation.
        }
      },
    },
  });
}

/**
 * Optional privileged server-only admin client (only initialized when
 * SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY is configured in .env.local).
 * Never import in client modules or trust unverified callers with this client.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  const env = getServerEnv();
  const config = getSupabasePublicConfig();
  const secretKey = env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;

  if (!config || !secretKey) {
    return null;
  }

  return createClient(config.url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
