import "server-only";
import { TicketEmailPayload } from "./template";

/**
 * Development mock mailer:
 *  - Logs every ticket send to the server console (without dumping raw secrets).
 *  - Simulates bounces when the email matches MOCK_FAIL_EMAIL_PATTERNS
 *    (default: "fail,bounce,@invalid") so the demo script works reliably.
 */
export async function sendWithMockMailer(
  payload: TicketEmailPayload
): Promise<{ messageId: string }> {
  const patternsRaw =
    process.env.MOCK_FAIL_EMAIL_PATTERNS || "fail,bounce,@invalid";
  const patterns = patternsRaw
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const lowerTo = payload.to.toLowerCase();
  const matched = patterns.find((pattern) => lowerTo.includes(pattern));

  if (matched) {
    console.warn(
      `[MOCK MAILER] SIMULATED FAILURE -> ${payload.to} (${payload.studentId}) matched pattern "${matched}"`
    );
    throw new Error(
      `Simulated mock failure: recipient ${payload.to} matched pattern "${matched}"`
    );
  }

  const messageId = `mock-${payload.studentId}-${Date.now()}`;
  console.log(
    `[MOCK MAILER] SENT -> to=${payload.to} | roll=${payload.studentId} | qrBytes=${payload.qrPngBuffer.length} | qrPrefix=${payload.qrId.slice(0, 8)}... | id=${messageId}`
  );
  return { messageId };
}
