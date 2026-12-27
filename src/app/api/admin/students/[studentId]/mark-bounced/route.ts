import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeStudentId } from "@/lib/validators";

const bouncedSchema = z.object({
  reason: z.string().trim().max(400).optional(),
});

/**
 * POST /api/admin/students/[studentId]/mark-bounced
 * Marks a SENT ticket as EMAIL_FAILED when a student reports "not received / bounced".
 * Remember: SENT only means the mail server accepted it, not inbox delivery.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { studentId: rawId } = await context.params;
  const studentId = normalizeStudentId(rawId);

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = bouncedSchema.safeParse(body);
  const reason =
    (parsed.success && parsed.data.reason) ||
    "Marked as not received / bounced by super admin.";

  const adminDb = createSupabaseAdminClient();
  const { data: existing } = await adminDb
    .from("students")
    .select("student_id, status")
    .eq("student_id", studentId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  if (existing.status !== "SENT") {
    return NextResponse.json(
      { error: `Only SENT tickets can be marked bounced (current: ${existing.status}).` },
      { status: 400 }
    );
  }

  const { error } = await adminDb
    .from("students")
    .update({ status: "EMAIL_FAILED", email_error: reason })
    .eq("student_id", studentId)
    .eq("status", "SENT");

  if (error) {
    return NextResponse.json(
      { error: "Could not mark ticket as bounced." },
      { status: 500 }
    );
  }

  await adminDb.from("audit_log").insert({
    actor_id: auth.session.staff.user_id,
    actor_email: auth.session.staff.email,
    actor_role: auth.session.staff.role,
    action: "MARK_BOUNCED",
    target_table: "students",
    target_id: studentId,
    old_value: { status: "SENT" },
    new_value: { status: "EMAIL_FAILED", email_error: reason },
    reason,
  });

  return NextResponse.json({ ok: true });
}
