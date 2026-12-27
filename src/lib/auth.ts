import "server-only";

/**
 * Server-side authentication and role-checking helpers.
 * Enforces maker-checker rules on the SERVER, never just by hiding UI buttons.
 */

import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./config";
import { ROLE_HOME_PATHS, StaffRole, StaffRow } from "./constants";
import { createSupabaseServerClient } from "./supabase/server";

export interface AuthenticatedStaff {
  staff: StaffRow;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}

/**
 * Returns the currently logged-in active staff member, or null if not signed in
 * (or if the user has no active row in `public.staff`).
 */
export async function getCurrentStaff(): Promise<AuthenticatedStaff | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: staff, error: staffError } = await supabase
    .from("staff")
    .select("user_id, full_name, email, role, is_active, created_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (staffError || !staff) return null;

  return { staff: staff as StaffRow, supabase };
}

/**
 * Page-level guard for Server Components.
 * Redirects unauthenticated users to /login, and wrong-role users to their own home.
 */
export async function requirePageRole(
  allowedRoles: StaffRole[]
): Promise<AuthenticatedStaff> {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=missing");
  }

  const session = await getCurrentStaff();
  if (!session) {
    redirect("/login");
  }

  if (!allowedRoles.includes(session.staff.role)) {
    redirect(ROLE_HOME_PATHS[session.staff.role]);
  }

  return session;
}

/**
 * API-route guard. Returns either `{ ok: true, session }` or a ready-made
 * 401 / 403 NextResponse so callers cannot forget to block unauthorized access.
 */
export async function requireApiRole(
  allowedRoles: StaffRole[]
): Promise<
  | { ok: true; session: AuthenticatedStaff }
  | { ok: false; response: NextResponse }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Supabase is not configured yet (.env.local missing)." },
        { status: 503 }
      ),
    };
  }

  const session = await getCurrentStaff();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(session.staff.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden. Your account role cannot perform this action." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, session };
}
