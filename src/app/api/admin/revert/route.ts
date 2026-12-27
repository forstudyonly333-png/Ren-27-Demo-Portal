import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { normalizeStudentId } from "@/lib/validators";

const revertSchema = z.object({
  student_id: z.string().min(1),
  reason: z.string().trim().min(3, "A reason is required to revert a payment mark.").max(500),
});

/**
 * POST /api/admin/revert
 * Strictly role 'superadmin'. Reverts a wrongly marked PENDING_REVIEW payment
 * back to CASH_PENDING with a mandatory audit reason.
 */
export async function POST(request: NextRequest) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = revertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.session.supabase.rpc("revert_payment_mark", {
    p_student_id: normalizeStudentId(parsed.data.student_id),
    p_reason: parsed.data.reason,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error while reverting payment mark." },
      { status: 500 }
    );
  }

  const res = data as { ok: boolean; code?: string; message?: string; student?: unknown };
  if (!res?.ok) {
    const httpStatus = res?.code === "FORBIDDEN" ? 403 : res?.code === "NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: res?.message || "Could not revert payment." }, { status: httpStatus });
  }

  return NextResponse.json({ ok: true, student: res.student });
}
