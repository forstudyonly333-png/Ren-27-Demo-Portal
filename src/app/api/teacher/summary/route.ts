import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";

/**
 * GET /api/teacher/summary
 * Returns ONLY the logged-in teacher's own cash verification tally, handovers,
 * recently marked students (for live status badges), and flagged queries.
 */
export async function GET() {
  const auth = await requireApiRole(["admin"]);
  if (!auth.ok) return auth.response;

  const { staff, supabase } = auth.session;

  // Fetch students marked by this teacher (explicitly omit qr_id)
  const [markedRes, handoversRes, queriesRes] = await Promise.all([
    supabase
      .from("students")
      .select(
        "student_id, name, branch, year, phone, email, status, marked_at, approved_at, email_sent_at"
      )
      .eq("marked_by", staff.user_id)
      .in("status", [
        "PENDING_REVIEW",
        "APPROVED",
        "SENT",
        "EMAIL_FAILED",
        "REVOKED",
      ])
      .order("marked_at", { ascending: false }),
    supabase
      .from("cash_handovers")
      .select("id, amount, note, received_at")
      .eq("teacher_id", staff.user_id)
      .order("received_at", { ascending: false }),
    supabase
      .from("queries")
      .select("id, student_id, message, status, resolution_note, created_at, resolved_at")
      .eq("created_by", staff.user_id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (markedRes.error) {
    return NextResponse.json(
      { error: "Could not load your verified students." },
      { status: 500 }
    );
  }
  if (handoversRes.error) {
    return NextResponse.json(
      { error: "Could not load your cash handovers." },
      { status: 500 }
    );
  }
  if (queriesRes.error) {
    return NextResponse.json(
      { error: "Could not load your flagged queries." },
      { status: 500 }
    );
  }

  const markedStudents = markedRes.data ?? [];
  const handovers = handoversRes.data ?? [];
  const queries = queriesRes.data ?? [];

  const verifiedCount = markedStudents.length;
  const pendingReviewCount = markedStudents.filter(
    (s) => s.status === "PENDING_REVIEW"
  ).length;
  const approvedOrSentCount = markedStudents.filter(
    (s) => s.status === "APPROVED" || s.status === "SENT" || s.status === "EMAIL_FAILED"
  ).length;

  const ticketPrice = APP_CONFIG.ticketPrice;
  const totalCashToSubmit = verifiedCount * ticketPrice;
  const alreadyHandedOver = handovers.reduce(
    (sum, h) => sum + Number(h.amount || 0),
    0
  );
  const balance = totalCashToSubmit - alreadyHandedOver;

  return NextResponse.json({
    ticketPrice,
    verifiedCount,
    pendingReviewCount,
    approvedOrSentCount,
    totalCashToSubmit,
    alreadyHandedOver,
    balance,
    recentMarked: markedStudents.slice(0, 30),
    handovers,
    queries,
  });
}
