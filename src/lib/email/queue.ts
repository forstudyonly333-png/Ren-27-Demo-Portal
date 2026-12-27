import "server-only";
import { generateTicketQrPng } from "@/lib/qr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { toPlainEnglishEmailError } from "./errors";
import { getEmailMode, sendTicketEmail } from "./mailer";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface QueueBatchResult {
  mode: "mock" | "smtp";
  processed: number;
  sent: number;
  retrying: number;
  failed: number;
  remaining: number;
  details: Array<{
    student_id: string;
    to_email: string;
    outcome: "SENT" | "RETRYING" | "FAILED";
    error?: string;
  }>;
}

/**
 * Processes ONE small batch of queued email jobs.
 * Designed for Vercel serverless limits: runs synchronously with capped batch size,
 * delay between sends, and limited retries. The admin UI calls this repeatedly
 * until `remaining === 0` so progress updates live.
 */
export async function processEmailQueueBatch(actor: {
  user_id: string;
  email: string;
  role: string;
}): Promise<QueueBatchResult> {
  const supabase = createSupabaseAdminClient();
  const batchSize = Math.min(
    20,
    Math.max(1, Number.parseInt(process.env.EMAIL_BATCH_SIZE || "5", 10) || 5)
  );
  const delayMs = Math.min(
    5000,
    Math.max(0, Number.parseInt(process.env.EMAIL_DELAY_MS || "1500", 10) || 0)
  );
  const maxRetries = Math.max(
    1,
    Number.parseInt(process.env.EMAIL_MAX_RETRIES || "3", 10) || 3
  );

  // Pull oldest ready jobs
  const nowIso = new Date().toISOString();
  const { data: candidates, error: fetchErr } = await supabase
    .from("email_jobs")
    .select("*")
    .eq("status", "QUEUED")
    .lte("next_retry_at", nowIso)
    .order("created_at", { ascending: true })
    .limit(batchSize);

  if (fetchErr) {
    throw new Error(`Could not read email_jobs: ${fetchErr.message}`);
  }

  let sent = 0;
  let retrying = 0;
  let failed = 0;
  const details: QueueBatchResult["details"] = [];
  const jobs = candidates ?? [];

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];

    // Atomically claim the job so two clicks cannot send the same email twice
    const { data: claimed } = await supabase
      .from("email_jobs")
      .update({
        status: "PROCESSING",
        attempts: Number(job.attempts) + 1,
      })
      .eq("id", job.id)
      .eq("status", "QUEUED")
      .select("*")
      .maybeSingle();

    if (!claimed) continue;

    // Respect provider rate limit with a short delay between messages
    if (i > 0 && delayMs > 0) {
      await sleep(delayMs);
    }

    const { data: student } = await supabase
      .from("students")
      .select("student_id, name, branch, year, email, status, qr_id")
      .eq("student_id", claimed.student_id)
      .maybeSingle();

    if (!student || !student.qr_id || student.status === "REVOKED") {
      const reason = !student
        ? "Student record not found."
        : student.status === "REVOKED"
          ? "Ticket was revoked before email could be sent."
          : "Missing QR token on student record.";
      await supabase
        .from("email_jobs")
        .update({ status: "FAILED", last_error: reason })
        .eq("id", claimed.id);
      failed++;
      details.push({
        student_id: claimed.student_id,
        to_email: claimed.to_email,
        outcome: "FAILED",
        error: reason,
      });
      continue;
    }

    try {
      const qrPngBuffer = await generateTicketQrPng(student.qr_id);
      await sendTicketEmail({
        to: student.email,
        studentId: student.student_id,
        studentName: student.name,
        branch: student.branch,
        year: student.year,
        qrPngBuffer,
        qrId: student.qr_id,
      });

      const sentAt = new Date().toISOString();
      await Promise.all([
        supabase
          .from("email_jobs")
          .update({
            status: "SENT",
            sent_at: sentAt,
            last_error: null,
          })
          .eq("id", claimed.id),
        supabase
          .from("students")
          .update({
            status: "SENT",
            email_sent_at: sentAt,
            email_error: null,
          })
          .eq("student_id", student.student_id),
        supabase.from("audit_log").insert({
          actor_id: actor.user_id,
          actor_email: actor.email,
          actor_role: actor.role,
          action: "EMAIL_SENT",
          target_table: "students",
          target_id: student.student_id,
          old_value: { status: student.status },
          new_value: { status: "SENT", to: student.email, mode: getEmailMode() },
          reason: "Accepted by mail server",
        }),
      ]);

      sent++;
      details.push({
        student_id: student.student_id,
        to_email: student.email,
        outcome: "SENT",
      });
    } catch (err) {
      const plainError = toPlainEnglishEmailError(err);
      const attemptCount = Number(claimed.attempts);
      const limit = Math.min(maxRetries, Number(claimed.max_attempts) || maxRetries);

      if (attemptCount < limit) {
        // Retry with short delay in mock mode; small backoff in SMTP mode
        const backoffMs =
          getEmailMode() === "mock" ? 0 : Math.min(60_000, attemptCount * 5_000);
        await supabase
          .from("email_jobs")
          .update({
            status: "QUEUED",
            last_error: plainError,
            next_retry_at: new Date(Date.now() + backoffMs).toISOString(),
          })
          .eq("id", claimed.id);
        retrying++;
        details.push({
          student_id: student.student_id,
          to_email: student.email,
          outcome: "RETRYING",
          error: plainError,
        });
      } else {
        await Promise.all([
          supabase
            .from("email_jobs")
            .update({
              status: "FAILED",
              last_error: plainError,
            })
            .eq("id", claimed.id),
          supabase
            .from("students")
            .update({
              status: "EMAIL_FAILED",
              email_error: plainError,
            })
            .eq("student_id", student.student_id),
          supabase.from("audit_log").insert({
            actor_id: actor.user_id,
            actor_email: actor.email,
            actor_role: actor.role,
            action: "EMAIL_FAILED",
            target_table: "students",
            target_id: student.student_id,
            old_value: { status: student.status },
            new_value: { status: "EMAIL_FAILED", to: student.email, attempts: attemptCount },
            reason: plainError,
          }),
        ]);
        failed++;
        details.push({
          student_id: student.student_id,
          to_email: student.email,
          outcome: "FAILED",
          error: plainError,
        });
      }
    }
  }

  const { count: remaining } = await supabase
    .from("email_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "QUEUED");

  return {
    mode: getEmailMode(),
    processed: sent + retrying + failed,
    sent,
    retrying,
    failed,
    remaining: remaining ?? 0,
    details,
  };
}
