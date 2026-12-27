import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { normalizeStudentId } from "@/lib/validators";

/**
 * GET /api/teacher/students?q=25EJCCS001
 * Searches STRICTLY by Roll No. (student_id, trimmed uppercase). Never by name.
 * Omits qr_id so teachers cannot view or share QR tokens.
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const { staff, supabase } = auth.session;
  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  // Strip SQL LIKE wildcards so input behaves literally
  const safeQuery = normalizeStudentId(rawQuery).replace(/[%_\\]/g, "");

  if (safeQuery.length < 2) {
    return NextResponse.json(
      { error: "Enter at least 2 characters of the Roll No." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("students")
    .select(
      "student_id, name, branch, year, phone, email, status, marked_by, marked_at, approved_at, email_sent_at"
    )
    .like("student_id", `%${safeQuery}%`)
    .order("student_id", { ascending: true })
    .limit(20);

  if (error) {
    return NextResponse.json(
      { error: "Failed to search students." },
      { status: 500 }
    );
  }

  const results = (data ?? []).map((row) => ({
    student_id: row.student_id,
    name: row.name,
    branch: row.branch,
    year: row.year,
    phone: row.phone,
    email: row.email,
    status: row.status,
    marked_at: row.marked_at,
    approved_at: row.approved_at,
    email_sent_at: row.email_sent_at,
    markedByMe: row.marked_by === staff.user_id,
    markedBySomeoneElse:
      Boolean(row.marked_by) && row.marked_by !== staff.user_id,
  }));

  return NextResponse.json({ results });
}
