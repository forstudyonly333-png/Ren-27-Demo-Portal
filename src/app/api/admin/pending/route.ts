import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";

/**
 * GET /api/admin/pending
 * Returns:
 *  - All students currently in PENDING_REVIEW
 *  - Teacher-wise cash tally (marked count, approved count, handed over, balance)
 *  - Recent cash handovers
 */
export async function GET() {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  const { supabase } = auth.session;
  const ticketPrice = APP_CONFIG.ticketPrice;

  const [teachersRes, markedStudentsRes, handoversRes] = await Promise.all([
    supabase
      .from("staff")
      .select("user_id, full_name, email")
      .eq("role", "admin")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    supabase
      .from("students")
      .select(
        "student_id, name, branch, year, phone, email, status, marked_by, marked_at"
      )
      .in("status", [
        "PENDING_REVIEW",
        "APPROVED",
        "SENT",
        "EMAIL_FAILED",
        "REVOKED",
      ])
      .order("marked_at", { ascending: true }),
    supabase
      .from("cash_handovers")
      .select("id, teacher_id, amount, received_by, note, received_at")
      .order("received_at", { ascending: false })
      .limit(50),
  ]);

  if (teachersRes.error || markedStudentsRes.error || handoversRes.error) {
    return NextResponse.json(
      { error: "Failed to load pending review data." },
      { status: 500 }
    );
  }

  const teachers = teachersRes.data ?? [];
  const markedStudents = markedStudentsRes.data ?? [];
  const handovers = handoversRes.data ?? [];

  const teacherMap = new Map(teachers.map((t) => [t.user_id, t]));

  const teacherTallies = teachers.map((t) => {
    const mine = markedStudents.filter((s) => s.marked_by === t.user_id);
    const pendingCount = mine.filter((s) => s.status === "PENDING_REVIEW").length;
    const approvedCount = mine.filter((s) => s.status !== "PENDING_REVIEW").length;
    const handedOver = handovers
      .filter((h) => h.teacher_id === t.user_id)
      .reduce((sum, h) => sum + Number(h.amount || 0), 0);
    const totalMarkedCash = mine.length * ticketPrice;
    const approvedCash = approvedCount * ticketPrice;

    return {
      teacher_id: t.user_id,
      teacher_name: t.full_name,
      teacher_email: t.email,
      pendingCount,
      approvedCount,
      totalMarkedCount: mine.length,
      totalMarkedCash,
      approvedCash,
      handedOver,
      balanceDue: totalMarkedCash - handedOver,
      availableForApproval: handedOver - approvedCash,
    };
  });

  const pendingStudents = markedStudents
    .filter((s) => s.status === "PENDING_REVIEW")
    .map((s) => ({
      ...s,
      teacher_name: (s.marked_by && teacherMap.get(s.marked_by)?.full_name) || "Unknown",
    }));

  const handoversWithNames = handovers.map((h) => ({
    ...h,
    teacher_name: teacherMap.get(h.teacher_id)?.full_name || "Unknown",
  }));

  return NextResponse.json({
    ticketPrice,
    pendingStudents,
    teacherTallies,
    handovers: handoversWithNames,
  });
}
