import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { normalizeStudentId } from "@/lib/validators";

const flagQuerySchema = z.object({
  student_id: z.string().optional().nullable(),
  message: z
    .string()
    .trim()
    .min(3, "Please describe the issue (at least 3 characters).")
    .max(1000, "Message must be under 1000 characters."),
});

/**
 * POST /api/teacher/flag-query
 * Lets a teacher flag a discrepancy or missing student to the technical team.
 * Never edits the student record directly.
 */
export async function POST(request: NextRequest) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = flagQuerySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid query payload." },
      { status: 400 }
    );
  }

  const normalizedId = parsed.data.student_id
    ? normalizeStudentId(parsed.data.student_id)
    : null;

  const { data, error } = await auth.session.supabase.rpc("flag_teacher_query", {
    p_student_id: normalizedId,
    p_message: parsed.data.message,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error while submitting query." },
      { status: 500 }
    );
  }

  const result = data as {
    ok: boolean;
    code?: string;
    message?: string;
    query?: Record<string, unknown>;
  };

  if (!result?.ok) {
    const httpStatus = result?.code === "FORBIDDEN" ? 403 : 400;
    return NextResponse.json(
      { error: result?.message || "Could not submit query." },
      { status: httpStatus }
    );
  }

  return NextResponse.json({ ok: true, query: result.query }, { status: 201 });
}
