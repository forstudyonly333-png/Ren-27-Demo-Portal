import "server-only";

/**
 * Privileged Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * The `import "server-only"` line causes Next.js to FAIL the build if any
 * client component ever tries to import this file — preventing secret leaks.
 *
 * Use ONLY for:
 *  - Public student lookup (returns masked fields only)
 *  - Public Report Issue insert
 *  - Email queue worker updating job & email delivery status
 *  - Super admin server-verified operations that cannot run under anon
 */

import { createClient } from "@supabase/supabase-js";

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing in .env.local."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
