import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";

const handoverSchema = z.object({
  teacher_id: z.string().uuid("Select a valid teacher."),
  amount: z
    .number()
    .int("Amount must be a whole rupee number.")
    .positive("Amount must be greater than zero."),
  note: z.string().max(300).optional().nullable(),
});

/**
 * POST /api/admin/handovers
 * Records physical cash handed over by a teacher to a super admin.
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

  const parsed = handoverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid handover input." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.session.supabase.rpc("record_cash_handover", {
    p_teacher_id: parsed.data.teacher_id,
    p_amount: parsed.data.amount,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error while recording cash handover." },
      { status: 500 }
    );
  }

  const res = data as { ok: boolean; message?: string; handover?: unknown };
  if (!res?.ok) {
    return NextResponse.json(
      { error: res?.message || "Could not record cash handover." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, handover: res.handover }, { status: 201 });
}
