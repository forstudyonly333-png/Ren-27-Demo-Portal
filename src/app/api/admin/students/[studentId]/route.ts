import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isValidEmailFormat,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  normalizeStudentId,
} from "@/lib/validators";

const editSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  branch: z.string().trim().min(1, "Branch is required.").max(60),
  year: z.string().trim().min(1, "Year is required.").max(30),
  phone: z.string().min(1, "Phone is required."),
  email: z.string().min(1, "Email is required."),
  resend: z.boolean().optional().default(true),
  reason: z.string().trim().max(500).optional().nullable(),
});

/**
 * PATCH /api/admin/students/[studentId]
 * Edit & Resend:
 *  - Updates student details (name, branch, year, phone, email).
 *  - STRICTLY keeps the EXACT same qr_id (also enforced by DB trigger!).
 *  - If resend=true and the student already has a qr_id (and is not REVOKED),
 *    queues a resend email without creating a second ticket.
 */
export async function PATCH(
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

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const phone = normalizePhone(parsed.data.phone);
  const email = normalizeEmail(parsed.data.email);
  if (!isValidPhone(phone)) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit Indian mobile number." },
      { status: 400 }
    );
  }
  if (!isValidEmailFormat(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 }
    );
  }

  const adminDb = createSupabaseAdminClient();
  const { data: existing, error: readErr } = await adminDb
    .from("students")
    .select("student_id, name, branch, year, phone, email, status, qr_id")
    .eq("student_id", studentId)
    .maybeSingle();

  if (readErr || !existing) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const canResend =
    parsed.data.resend &&
    Boolean(existing.qr_id) &&
    existing.status !== "REVOKED";

  // Notice: `qr_id` is NEVER included in the update payload — it stays untouched!
  const updatePayload: Record<string, unknown> = {
    name: parsed.data.name,
    branch: parsed.data.branch,
    year: parsed.data.year,
    phone,
    email,
  };

  if (canResend) {
    updatePayload.status = "APPROVED";
    updatePayload.email_error = null;
  }

  const { data: updated, error: updateErr } = await adminDb
    .from("students")
    .update(updatePayload)
    .eq("student_id", studentId)
    .select(
      "student_id, name, branch, year, phone, email, status, qr_id, email_error, email_sent_at"
    )
    .single();

  if (updateErr) {
    return NextResponse.json(
      { error: "Could not update student record." },
      { status: 500 }
    );
  }

  // Sanity guard: confirm qr_id stayed identical
  const qrUnchanged = existing.qr_id === updated.qr_id;

  if (canResend) {
    // Queue one resend job (partial unique index avoids duplicate active jobs)
    await adminDb
      .from("email_jobs")
      .upsert(
        {
          student_id: studentId,
          to_email: email,
          status: "QUEUED",
          attempts: 0,
          last_error: null,
          next_retry_at: new Date().toISOString(),
        },
        { onConflict: "student_id", ignoreDuplicates: true }
      );
  }

  await adminDb.from("audit_log").insert({
    actor_id: auth.session.staff.user_id,
    actor_email: auth.session.staff.email,
    actor_role: auth.session.staff.role,
    action: canResend ? "EDIT_AND_RESEND" : "EDIT_STUDENT",
    target_table: "students",
    target_id: studentId,
    old_value: {
      name: existing.name,
      branch: existing.branch,
      year: existing.year,
      phone: existing.phone,
      email: existing.email,
      status: existing.status,
    },
    new_value: {
      name: updated.name,
      branch: updated.branch,
      year: updated.year,
      phone: updated.phone,
      email: updated.email,
      status: updated.status,
      resend_queued: canResend,
      qr_id_unchanged: qrUnchanged,
    },
    reason: parsed.data.reason || (canResend ? "Edit & Resend (same QR token)" : "Record correction"),
  });

  return NextResponse.json({
    ok: true,
    resendQueued: canResend,
    qrUnchanged,
    student: {
      student_id: updated.student_id,
      name: updated.name,
      branch: updated.branch,
      year: updated.year,
      phone: updated.phone,
      email: updated.email,
      status: updated.status,
      has_qr: Boolean(updated.qr_id),
      email_error: updated.email_error,
      email_sent_at: updated.email_sent_at,
    },
  });
}
