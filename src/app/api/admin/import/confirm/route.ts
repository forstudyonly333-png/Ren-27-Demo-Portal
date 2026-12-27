import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { validateImportBatch } from "@/lib/validators";

const confirmSchema = z.object({
  rows: z
    .array(
      z.object({
        student_id: z.string(),
        name: z.string(),
        branch: z.string(),
        year: z.string(),
        phone: z.string(),
        email: z.string(),
      })
    )
    .min(1, "No valid rows provided."),
});

/**
 * POST /api/admin/import/confirm
 * Re-validates rows on the server (never trusts client preview blindly),
 * then calls `import_students_batch` RPC using ON CONFLICT DO NOTHING so
 * existing payment/ticket statuses are NEVER overwritten.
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

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid rows payload." },
      { status: 400 }
    );
  }

  // Re-run validator server-side so bad/duplicate rows can NEVER slip in
  const rechecked = validateImportBatch(
    parsed.data.rows.map((r, i) => ({ rowNumber: i + 1, ...r })),
    new Map()
  );
  const strictlyValid = rechecked
    .filter((r) => r.status === "VALID")
    .map((r) => ({
      student_id: r.student_id,
      name: r.name,
      branch: r.branch,
      year: r.year,
      phone: r.phone,
      email: r.email,
    }));

  if (strictlyValid.length === 0) {
    return NextResponse.json(
      { error: "Zero valid rows remained after server-side re-validation." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.session.supabase.rpc("import_students_batch", {
    p_rows: strictlyValid,
  });

  if (error) {
    return NextResponse.json(
      { error: "Database error during import." },
      { status: 500 }
    );
  }

  const res = data as { ok: boolean; message?: string; inserted?: number; skipped?: number };
  if (!res?.ok) {
    return NextResponse.json(
      { error: res?.message || "Import rejected." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    inserted: res.inserted ?? 0,
    skipped: res.skipped ?? 0,
  });
}
