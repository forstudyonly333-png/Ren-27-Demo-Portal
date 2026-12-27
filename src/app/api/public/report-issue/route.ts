import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/config";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isValidEmailFormat,
  normalizeEmail,
  normalizePhone,
  normalizeStudentId,
} from "@/lib/validators";

const reportSchema = z.object({
  student_id: z.string().trim().optional().nullable(),
  name: z.string().trim().min(2, "Enter your name.").max(120),
  branch: z.string().trim().min(1, "Enter your branch.").max(60),
  year: z.string().trim().min(1, "Select your year.").max(30),
  email: z.string().trim().min(1, "Enter your email."),
  phone: z.string().trim().optional().nullable(),
  message: z
    .string()
    .trim()
    .min(5, "Please describe the issue (at least 5 characters).")
    .max(1000),
});

/**
 * POST /api/public/report-issue
 * Creates a STUDENT query for the tech team.
 * NEVER edits the `students` table directly!
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      {
        error:
          "Issue reporting is temporarily unavailable (SUPABASE_SERVICE_ROLE_KEY not configured yet).",
      },
      { status: 503 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`report-ip:${ip}`, 6, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Too many reports submitted. Wait ${rl.retryAfterSeconds} seconds.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please check the form fields." },
      { status: 400 }
    );
  }

  const email = normalizeEmail(parsed.data.email);
  if (!isValidEmailFormat(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const studentId = parsed.data.student_id
    ? normalizeStudentId(parsed.data.student_id)
    : null;
  const phone = parsed.data.phone ? normalizePhone(parsed.data.phone) : null;

  const adminDb = createSupabaseAdminClient();
  const { data: queryRow, error } = await adminDb
    .from("queries")
    .insert({
      source: "STUDENT",
      student_id: studentId,
      reporter_name: parsed.data.name,
      reporter_branch: parsed.data.branch,
      reporter_year: parsed.data.year,
      reporter_email: email,
      reporter_phone: phone,
      message: parsed.data.message,
      status: "OPEN",
    })
    .select("id, status, created_at")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not save your query. Please try again." },
      { status: 500 }
    );
  }

  await adminDb.from("audit_log").insert({
    actor_id: null,
    actor_email: email,
    actor_role: "student_public",
    action: "QUERY_CREATED",
    target_table: "queries",
    target_id: queryRow.id,
    old_value: null,
    new_value: { source: "STUDENT", student_id: studentId, branch: parsed.data.branch },
    reason: null,
  });

  return NextResponse.json(
    {
      ok: true,
      query_id: queryRow.id,
      message:
        "Your query was submitted to the technical team. No student record was modified directly.",
    },
    { status: 201 }
  );
}
