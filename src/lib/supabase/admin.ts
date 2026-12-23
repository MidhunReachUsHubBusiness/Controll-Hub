import { createClient } from "@supabase/supabase-js";
import { getServerAdminEnv } from "@/lib/env";

/**
 * Server-only Supabase client with service-role privileges.
 * NEVER import this module in client components or expose it to the browser.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: createAdminClient cannot be executed in the browser.");
  }

  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = getServerAdminEnv();

  return createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
