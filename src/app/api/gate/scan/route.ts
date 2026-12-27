import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { normalizeStudentId } from "@/lib/validators";

const scanSchema = z
  .object({
    qr_id: z.string().trim().optional().nullable(),
    student_id: z.string().trim().optional().nullable(),
  })
  .refine((d) => Boolean(d.qr_id || d.student_id), {
    message: "Provide a scanned QR token or a Roll No.",
  });

/**
 * POST /api/gate/scan
 * Strictly role 'appadmin' (gate volunteer).
 * Calls the single atomic Postgres RPC `scan_ticket` which verifies validity
 * AND sets scanned_at in one transaction so two phones cannot admit the same ticket.
 */
export async function POST(request: NextRequest) {
  const auth = await requireApiRole(["appadmin"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid scan input." },
      { status: 400 }
    );
  }

  const qrId = parsed.data.qr_id ? parsed.data.qr_id.trim() : null;
  const studentId = parsed.data.student_id
    ? normalizeStudentId(parsed.data.student_id)
    : null;

  const { data, error } = await auth.session.supabase.rpc("scan_ticket", {
    p_qr_id: qrId,
    p_student_id: studentId,
  });

  if (error) {
    return NextResponse.json(
      { error: "Not verified — database check failed. Retry when online." },
      { status: 500 }
    );
  }

  const res = data as { ok: boolean; code?: string; message?: string };
  if (!res?.ok) {
    return NextResponse.json(
      { error: res?.message || "Forbidden." },
      { status: res?.code === "FORBIDDEN" ? 403 : 400 }
    );
  }

  return NextResponse.json(data);
}
