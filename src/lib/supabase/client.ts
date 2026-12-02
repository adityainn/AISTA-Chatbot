"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

let cachedBrowserClient: SupabaseClient | null = null;

/**
 * Returns the browser Supabase client backed by HTTP cookies via @supabase/ssr.
 * Returns null if Supabase public configuration is absent.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (cachedBrowserClient) {
    return cachedBrowserClient;
  }
  const config = getSupabasePublicConfig();
  if (!config) {
    return null;
  }

  cachedBrowserClient = createBrowserClient(config.url, config.publishableKey);
  return cachedBrowserClient;
}

export function resetSupabaseBrowserClientCache(): void {
  cachedBrowserClient = null;
}
