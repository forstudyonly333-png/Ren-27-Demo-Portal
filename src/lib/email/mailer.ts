import "server-only";
import { sendWithMockMailer } from "./mock-mailer";
import { sendWithSmtpMailer } from "./smtp-mailer";
import { TicketEmailPayload } from "./template";

export function getEmailMode(): "mock" | "smtp" {
  return process.env.EMAIL_MODE === "smtp" ? "smtp" : "mock";
}

/**
 * Single entry point for sending ticket emails.
 * Automatically uses mock mailer in development unless EMAIL_MODE=smtp.
 */
export async function sendTicketEmail(
  payload: TicketEmailPayload
): Promise<{ messageId: string; mode: "mock" | "smtp" }> {
  const mode = getEmailMode();
  const res =
    mode === "smtp"
      ? await sendWithSmtpMailer(payload)
      : await sendWithMockMailer(payload);
  return { ...res, mode };
}
