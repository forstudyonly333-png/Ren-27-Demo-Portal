import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { normalizeStudentId } from "@/lib/validators";

const approveSchema = z.object({
  student_ids: z.array(z.string().min(1)).min(1, "Select at least one student."),
  override_reason: z.string().max(500).optional().nullable(),
});

/**
 * POST /api/admin/approve
 * Strictly role 'superadmin'. Approves single or multiple PENDING_REVIEW students,
 * checks teacher cash handover balance (requires reason if exceeding cash handed over),
 * generates random qr_id tokens, and enqueues email jobs (without duplicates).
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

  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid approval payload." },
      { status: 400 }
    );
  }

  const normalizedIds = parsed.data.student_ids.map(normalizeStudentId);

  const { data, error } = await auth.session.supabase.rpc("approve_students", {
    p_student_ids: normalizedIds,
    p_ticket_price: APP_CONFIG.ticketPrice,
    p_override_reason: parsed.data.override_reason ?? null,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error while approving students." },
      { status: 500 }
    );
  }

  const res = data as {
    ok: boolean;
    code?: string;
    message?: string;
    shortfalls?: unknown[];
    approved_count?: number;
    approved_ids?: string[];
    skipped?: unknown[];
    override_used?: boolean;
  };

  if (!res?.ok) {
    const httpStatus =
      res?.code === "FORBIDDEN"
        ? 403
        : res?.code === "OVER_HANDOVER"
          ? 409
          : 400;
    return NextResponse.json(
      {
        error: res?.message || "Approval failed.",
        code: res?.code,
        shortfalls: res?.shortfalls ?? [],
      },
      { status: httpStatus }
    );
  }

  return NextResponse.json(res);
}
