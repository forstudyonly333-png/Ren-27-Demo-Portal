import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { normalizeStudentId } from "@/lib/validators";

const markCashSchema = z.object({
  student_id: z.string().min(1, "Roll No. is required"),
});

/**
 * POST /api/teacher/mark-cash
 * Strictly role 'admin' (teacher). Calls the atomic Postgres RPC `mark_cash_received`
 * so two teachers clicking at the exact same moment cannot both mark one student.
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

  const parsed = markCashSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Roll No." },
      { status: 400 }
    );
  }

  const studentId = normalizeStudentId(parsed.data.student_id);
  const { data, error } = await auth.session.supabase.rpc("mark_cash_received", {
    p_student_id: studentId,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error while marking cash received." },
      { status: 500 }
    );
  }

  const result = data as {
    ok: boolean;
    code?: string;
    message?: string;
    current_status?: string;
    student?: Record<string, unknown>;
  };

  if (!result?.ok) {
    const statusMap: Record<string, number> = {
      FORBIDDEN: 403,
      NOT_FOUND: 404,
      ALREADY_MARKED: 409,
      INVALID_INPUT: 400,
    };
    const httpStatus = (result?.code && statusMap[result.code]) || 400;
    return NextResponse.json(
      {
        error: result?.message || "Could not mark cash received.",
        code: result?.code,
        current_status: result?.current_status,
      },
      { status: httpStatus }
    );
  }

  // Strip qr_id just in case (it is null at PENDING_REVIEW anyway)
  const safeStudent = { ...(result.student ?? {}) };
  delete safeStudent.qr_id;

  return NextResponse.json({ ok: true, student: safeStudent });
}
