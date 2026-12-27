import "server-only";
import nodemailer from "nodemailer";
import { APP_CONFIG } from "@/lib/config";
import {
  buildTicketEmailHtml,
  buildTicketEmailText,
  TicketEmailPayload,
} from "./template";

/**
 * Real SMTP mailer powered by Nodemailer.
 * Uses SMTP_* credentials strictly from environment variables.
 */
export async function sendWithSmtpMailer(
  payload: TicketEmailPayload
): Promise<{ messageId: string }> {
  const host = process.env.SMTP_HOST;
  const port = Number.parseInt(process.env.SMTP_PORT || "465", 10);
  const secure = process.env.SMTP_SECURE !== "false";
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass || !from) {
    throw new Error(
      "SMTP is not fully configured. Check SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env.local."
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from,
    to: payload.to,
    subject: `Your ${APP_CONFIG.eventName} Entry Pass — ${payload.studentId}`,
    text: buildTicketEmailText(payload),
    html: buildTicketEmailHtml(payload),
    attachments: [
      {
        filename: `${payload.studentId}-ticket-qr.png`,
        content: payload.qrPngBuffer,
        contentType: "image/png",
        cid: "ticket-qr",
      },
    ],
  });

  return { messageId: info.messageId };
}
