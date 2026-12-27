import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/admin/email-queue/retry-failed
 * Re-queues every student currently in EMAIL_FAILED status (keeping their same qr_id).
 */
export async function POST() {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const adminDb = createSupabaseAdminClient();
  const { data: failedStudents, error: fetchErr } = await adminDb
    .from("students")
    .select("student_id, email, qr_id")
    .eq("status", "EMAIL_FAILED")
    .not("qr_id", "is", null);

  if (fetchErr) {
    return NextResponse.json(
      { error: "Could not load failed students." },
      { status: 500 }
    );
  }

  let queued = 0;
  for (const s of failedStudents ?? []) {
    await adminDb
      .from("students")
      .update({ status: "APPROVED", email_error: null })
      .eq("student_id", s.student_id)
      .eq("status", "EMAIL_FAILED");

    const { error: jobErr } = await adminDb.from("email_jobs").insert({
      student_id: s.student_id,
      to_email: s.email,
      status: "QUEUED",
      attempts: 0,
      next_retry_at: new Date().toISOString(),
    });
    if (!jobErr) queued++;
  }

  await adminDb.from("audit_log").insert({
    actor_id: auth.session.staff.user_id,
    actor_email: auth.session.staff.email,
    actor_role: auth.session.staff.role,
    action: "RETRY_ALL_FAILED",
    target_table: "email_jobs",
    target_id: "BATCH",
    old_value: null,
    new_value: { queued_count: queued },
    reason: "Super admin triggered Retry All Failed",
  });

  return NextResponse.json({ ok: true, queued });
}
