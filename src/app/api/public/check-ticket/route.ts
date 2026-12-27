import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/config";
import { GENERIC_LOOKUP_ERROR, STATUS_META, TicketStatus } from "@/lib/constants";
import { maskEmail, maskName, maskPhone } from "@/lib/masking";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  normalizeEmail,
  normalizePhone,
  normalizeStudentId,
} from "@/lib/validators";

const lookupSchema = z
  .object({
    student_id: z.string().min(1),
    mode: z.enum(["email", "phone"]).default("email"),
    email: z.string().optional(),
    phone: z.string().optional(),
  })
  .refine(
    (d) => (d.mode === "email" ? Boolean(d.email?.trim()) : Boolean(d.phone?.trim())),
    { message: "Please fill in all required fields." }
  );

/**
 * POST /api/public/check-ticket
 * Public student ticket status lookup:
 *  - Mode "email": Roll No. + college email
 *  - Mode "phone": Roll No. + registered phone (fallback when email is wrong!)
 *  - Rate-limited per IP and per Roll No.
 *  - Returns the SAME generic error for ANY mismatch (no Roll No. enumeration).
 *  - Returns ONLY masked details + student color. NEVER returns qr_id!
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      {
        error:
          "Ticket lookup is temporarily unavailable (SUPABASE_SERVICE_ROLE_KEY not configured yet).",
      },
      { status: 503 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const ipLimit = checkRateLimit(`lookup-ip:${ip}`, 15, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        error: `Too many requests. Please wait ${ipLimit.retryAfterSeconds} seconds and try again.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 400 });
  }

  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 400 });
  }

  const studentId = normalizeStudentId(parsed.data.student_id);
  const rollLimit = checkRateLimit(`lookup-roll:${studentId}`, 8, 60_000);
  if (!rollLimit.allowed) {
    return NextResponse.json(
      {
        error: `Too many attempts for this Roll No. Wait ${rollLimit.retryAfterSeconds} seconds.`,
      },
      { status: 429 }
    );
  }

  const adminDb = createSupabaseAdminClient();
  const { data: student, error } = await adminDb
    .from("students")
    .select("student_id, name, branch, year, phone, email, status, scanned_at")
    .eq("student_id", studentId)
    .maybeSingle();

  // Always return the EXACT same message for missing Roll No. or wrong email/phone
  if (error || !student) {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 404 });
  }

  const matched =
    parsed.data.mode === "email"
      ? normalizeEmail(parsed.data.email || "") === normalizeEmail(student.email)
      : normalizePhone(parsed.data.phone || "") === normalizePhone(student.phone);

  if (!matched) {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 404 });
  }

  const meta = STATUS_META[student.status as TicketStatus];

  return NextResponse.json({
    student_id: student.student_id,
    masked_name: maskName(student.name),
    branch: student.branch,
    year: student.year,
    masked_email: maskEmail(student.email),
    masked_phone: maskPhone(student.phone),
    status: student.status,
    status_label: meta.label,
    color: meta.studentColor,
    message: meta.studentMessage,
    check_spam_hint: student.status === "SENT",
    entered_gate: Boolean(student.scanned_at),
  });
}
