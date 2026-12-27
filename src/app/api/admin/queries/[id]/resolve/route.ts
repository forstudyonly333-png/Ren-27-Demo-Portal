import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const resolveSchema = z.object({
  resolution_note: z.string().trim().max(500).optional(),
});

/**
 * POST /api/admin/queries/[id]/resolve
 * Marks a query as RESOLVED and logs the resolution in audit_log.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = resolveSchema.safeParse(body);
  const note =
    (parsed.success && parsed.data.resolution_note) || "Resolved by super admin";

  const adminDb = createSupabaseAdminClient();
  const { data: existing } = await adminDb
    .from("queries")
    .select("id, status, student_id")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Query not found." }, { status: 404 });
  }
  if (existing.status === "RESOLVED") {
    return NextResponse.json({ ok: true, alreadyResolved: true });
  }

  const { error } = await adminDb
    .from("queries")
    .update({
      status: "RESOLVED",
      resolved_by: auth.session.staff.user_id,
      resolved_at: new Date().toISOString(),
      resolution_note: note,
    })
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "Could not resolve query." },
      { status: 500 }
    );
  }

  await adminDb.from("audit_log").insert({
    actor_id: auth.session.staff.user_id,
    actor_email: auth.session.staff.email,
    actor_role: auth.session.staff.role,
    action: "QUERY_RESOLVED",
    target_table: "queries",
    target_id: id,
    old_value: { status: "OPEN" },
    new_value: { status: "RESOLVED", student_id: existing.student_id },
    reason: note,
  });

  return NextResponse.json({ ok: true });
}
