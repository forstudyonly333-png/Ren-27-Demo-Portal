import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";

/**
 * GET /api/admin/audit?action=...&target=...
 * Read-only view of the append-only audit_log table.
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { supabase } = auth.session;
  const sp = request.nextUrl.searchParams;
  const action = (sp.get("action") ?? "").trim().toUpperCase();
  const target = (sp.get("target") ?? "").trim().toUpperCase().replace(/[%_\\]/g, "");

  let query = supabase
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (action && action !== "ALL") {
    query = query.eq("action", action);
  }
  if (target) {
    query = query.ilike("target_id", `%${target}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load audit log." },
      { status: 500 }
    );
  }

  return NextResponse.json({ logs: data ?? [] });
}
