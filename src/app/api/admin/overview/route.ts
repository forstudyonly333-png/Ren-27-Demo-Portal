import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { getEmailMode } from "@/lib/email/mailer";

/**
 * GET /api/admin/overview
 * Returns the 6 summary cards for the Super Admin dashboard plus queued job count.
 */
export async function GET() {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { supabase } = auth.session;

  const [
    totalRes,
    pendingRes,
    sentRes,
    failedRes,
    openQueriesRes,
    enteredGateRes,
    queuedJobsRes,
  ] = await Promise.all([
    supabase.from("students").select("student_id", { count: "exact", head: true }),
    supabase
      .from("students")
      .select("student_id", { count: "exact", head: true })
      .eq("status", "PENDING_REVIEW"),
    supabase
      .from("students")
      .select("student_id", { count: "exact", head: true })
      .eq("status", "SENT"),
    supabase
      .from("students")
      .select("student_id", { count: "exact", head: true })
      .eq("status", "EMAIL_FAILED"),
    supabase
      .from("queries")
      .select("id", { count: "exact", head: true })
      .eq("status", "OPEN"),
    supabase
      .from("students")
      .select("student_id", { count: "exact", head: true })
      .not("scanned_at", "is", null),
    supabase
      .from("email_jobs")
      .select("id", { count: "exact", head: true })
      .eq("status", "QUEUED"),
  ]);

  return NextResponse.json({
    totalStudents: totalRes.count ?? 0,
    pendingReview: pendingRes.count ?? 0,
    ticketsSent: sentRes.count ?? 0,
    emailFailed: failedRes.count ?? 0,
    openQueries: openQueriesRes.count ?? 0,
    enteredGate: enteredGateRes.count ?? 0,
    queuedEmails: queuedJobsRes.count ?? 0,
    ticketPrice: APP_CONFIG.ticketPrice,
    emailMode: getEmailMode(),
  });
}
