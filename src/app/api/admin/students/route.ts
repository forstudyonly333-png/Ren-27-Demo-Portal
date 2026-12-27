import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { TICKET_STATUSES, TicketStatus } from "@/lib/constants";

/**
 * GET /api/admin/students?q=...&status=...&entered=...
 * Returns filtered student records for Super Admin management.
 * Note: exposes `has_qr` boolean instead of raw qr_id token so tokens stay private!
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { supabase } = auth.session;
  const sp = request.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().replace(/[%_\\]/g, "");
  const status = sp.get("status") ?? "ALL";
  const entered = sp.get("entered") ?? "ALL";

  let query = supabase
    .from("students")
    .select(
      "student_id, name, branch, year, phone, email, status, qr_id, marked_by, marked_at, approved_by, approved_at, scanned_at, scanned_by, email_error, email_sent_at, revoked_reason, updated_at"
    )
    .order("student_id", { ascending: true })
    .limit(500);

  if (status !== "ALL" && TICKET_STATUSES.includes(status as TicketStatus)) {
    query = query.eq("status", status);
  }

  if (entered === "ENTERED") {
    query = query.not("scanned_at", "is", null);
  } else if (entered === "NOT_ENTERED") {
    query = query.is("scanned_at", null);
  }

  if (q.length > 0) {
    // Super admin search supports Roll No., email, or phone
    const qUpper = q.toUpperCase();
    const qLower = q.toLowerCase();
    query = query.or(
      `student_id.like.%${qUpper}%,email.like.%${qLower}%,phone.like.%${q}%`
    );
  }

  const [studentsRes, staffRes, queuedRes] = await Promise.all([
    query,
    supabase.from("staff").select("user_id, full_name"),
    supabase
      .from("email_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "QUEUED"),
  ]);

  if (studentsRes.error) {
    return NextResponse.json(
      { error: "Failed to load students." },
      { status: 500 }
    );
  }

  const staffMap = new Map(
    (staffRes.data ?? []).map((st) => [st.user_id, st.full_name])
  );

  const students = (studentsRes.data ?? []).map((s) => ({
    student_id: s.student_id,
    name: s.name,
    branch: s.branch,
    year: s.year,
    phone: s.phone,
    email: s.email,
    status: s.status,
    has_qr: Boolean(s.qr_id),
    marked_by_name: (s.marked_by && staffMap.get(s.marked_by)) || null,
    marked_at: s.marked_at,
    approved_by_name: (s.approved_by && staffMap.get(s.approved_by)) || null,
    approved_at: s.approved_at,
    scanned_at: s.scanned_at,
    scanned_by_name: (s.scanned_by && staffMap.get(s.scanned_by)) || null,
    email_error: s.email_error,
    email_sent_at: s.email_sent_at,
    revoked_reason: s.revoked_reason,
    updated_at: s.updated_at,
  }));

  return NextResponse.json({
    students,
    queuedEmails: queuedRes.count ?? 0,
  });
}
