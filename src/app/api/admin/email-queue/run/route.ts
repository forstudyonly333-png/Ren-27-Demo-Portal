import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { processEmailQueueBatch } from "@/lib/email/queue";

/**
 * POST /api/admin/email-queue/run
 * Processes ONE small rate-limited batch of queued ticket emails.
 */
export async function POST() {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  try {
    const result = await processEmailQueueBatch({
      user_id: auth.session.staff.user_id,
      email: auth.session.staff.email,
      role: auth.session.staff.role,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Email queue failed." },
      { status: 500 }
    );
  }
}
