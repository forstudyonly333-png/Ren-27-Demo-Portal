import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeStudentId } from "@/lib/validators";

const revokeSchema = z.object({
  reason: z.string().trim().min(3, "A reason is required to revoke a ticket.").max(500),
});

/**
 * POST /api/admin/students/[studentId]/revoke
 * Revokes an approved/sent/failed ticket with a mandatory reason.
 * The gate scanner always rejects REVOKED tickets (ORANGE).
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { studentId: rawId } = await context.params;
  const studentId = normalizeStudentId(rawId);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Reason is required." },
      { status: 400 }
    );
  }

  const adminDb = createSupabaseAdminClient();
  const { data: existing } = await adminDb
    .from("students")
    .select("student_id, status")
    .eq("student_id", studentId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  if (!["APPROVED", "SENT", "EMAIL_FAILED"].includes(existing.status)) {
    return NextResponse.json(
      { error: `Only approved, sent, or email-failed tickets can be revoked (current: ${existing.status}).` },
      { status: 400 }
    );
  }

  const { error } = await adminDb
    .from("students")
    .update({ status: "REVOKED", revoked_reason: parsed.data.reason })
    .eq("student_id", studentId);

  if (error) {
    return NextResponse.json({ error: "Could not revoke ticket." }, { status: 500 });
  }

  await adminDb.from("audit_log").insert({
    actor_id: auth.session.staff.user_id,
    actor_email: auth.session.staff.email,
    actor_role: auth.session.staff.role,
    action: "REVOKE_TICKET",
    target_table: "students",
    target_id: studentId,
    old_value: { status: existing.status },
    new_value: { status: "REVOKED", revoked_reason: parsed.data.reason },
    reason: parsed.data.reason,
  });

  return NextResponse.json({ ok: true });
}
