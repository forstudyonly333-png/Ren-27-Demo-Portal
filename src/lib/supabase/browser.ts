"use client";

/**
 * Browser Supabase client using ONLY the public ANON key.
 * Safe for client components (login form, sign-out button).
 * Because RLS blocks anon from reading tables, this client cannot expose student data.
 */

import { createBrowserClient } from "@supabase/ssr";

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and add your keys."
    );
  }

  return createBrowserClient(url, anonKey);
}
