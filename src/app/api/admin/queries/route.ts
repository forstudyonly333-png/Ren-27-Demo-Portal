import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";

/**
 * GET /api/admin/queries?status=OPEN|RESOLVED|ALL
 * Lists student and teacher queries for Super Admin resolution.
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const status = (request.nextUrl.searchParams.get("status") ?? "ALL").toUpperCase();
  let query = auth.session.supabase
    .from("queries")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (status === "OPEN" || status === "RESOLVED") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load queries." },
      { status: 500 }
    );
  }

  return NextResponse.json({ queries: data ?? [] });
}
