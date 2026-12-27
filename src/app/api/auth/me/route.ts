import { NextResponse } from "next/server";
import { getCurrentStaff } from "@/lib/auth";
import { ROLE_HOME_PATHS } from "@/lib/constants";

/**
 * GET /api/auth/me
 * Returns the logged-in staff member's profile and target home route.
 */
export async function GET() {
  const session = await getCurrentStaff();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated as active staff." }, { status: 401 });
  }

  return NextResponse.json({
    user_id: session.staff.user_id,
    full_name: session.staff.full_name,
    email: session.staff.email,
    role: session.staff.role,
    homePath: ROLE_HOME_PATHS[session.staff.role],
  });
}
