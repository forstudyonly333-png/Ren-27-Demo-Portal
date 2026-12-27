import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireApiRole } from "@/lib/auth";

/**
 * GET /api/admin/export
 * Downloads a multi-sheet Excel backup (.xlsx) for event-day safety.
 * Deliberately omits raw `qr_id` tokens so exported spreadsheets cannot be used
 * to forge entry passes if accidentally forwarded.
 */
export async function GET() {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { supabase } = auth.session;
  const [studentsRes, handoversRes, queriesRes, auditRes] = await Promise.all([
    supabase
      .from("students")
      .select(
        "student_id, name, branch, year, phone, email, status, marked_by, marked_at, approved_by, approved_at, scanned_at, scanned_by, email_error, email_sent_at, revoked_reason, updated_at"
      )
      .order("student_id", { ascending: true }),
    supabase
      .from("cash_handovers")
      .select("id, teacher_id, amount, received_by, note, received_at")
      .order("received_at", { ascending: false }),
    supabase
      .from("queries")
      .select("id, source, student_id, reporter_name, reporter_email, message, status, resolution_note, created_at, resolved_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_log")
      .select("id, actor_email, actor_role, action, target_table, target_id, reason, created_at")
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(studentsRes.data ?? []),
    "Students"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(handoversRes.data ?? []),
    "Cash_Handovers"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(queriesRes.data ?? []),
    "Queries"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(auditRes.data ?? []),
    "Audit_Log"
  );

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const dateStamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="renaissance27-backup-${dateStamp}.xlsx"`,
    },
  });
}
