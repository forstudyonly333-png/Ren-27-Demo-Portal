import { APP_CONFIG } from "@/lib/config";

export interface TicketEmailPayload {
  to: string;
  studentId: string;
  studentName: string;
  branch: string;
  year: string;
  qrPngBuffer: Buffer;
  qrId: string;
}

export function buildTicketEmailHtml(payload: TicketEmailPayload): string {
  const eventDate = new Date(APP_CONFIG.eventDateIso).toLocaleString("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  // Escape basic HTML characters to keep template safe
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  return `
  <!DOCTYPE html>
  <html lang="en">
    <body style="margin:0;padding:24px;background:#0b0b0f;color:#f5f3ee;font-family:Arial,sans-serif;">
      <div style="max-width:520px;margin:0 auto;background:#14141b;border:1px solid #d4af37;border-radius:16px;overflow:hidden;">
        <div style="padding:20px 24px;background:linear-gradient(135deg,#241f0c,#14141b);border-bottom:1px solid rgba(212,175,55,0.35);">
          <p style="margin:0;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#f2cf66;">${esc(APP_CONFIG.collegeName)} Official Entry Pass</p>
          <h1 style="margin:6px 0 0;font-size:24px;color:#ffffff;">${esc(APP_CONFIG.eventName)}</h1>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 12px;font-size:15px;">Hi <strong>${esc(payload.studentName)}</strong>,</p>
          <p style="margin:0 0 18px;font-size:14px;color:#cfccd8;line-height:1.5;">
            Your cash payment for the <strong>${esc(APP_CONFIG.passTitle)}</strong> is verified. Show this QR code along with your <strong>physical JECRC ID card</strong> at the entry gate.
          </p>

          <div style="text-align:center;background:#ffffff;border-radius:12px;padding:16px;margin:16px auto;max-width:260px;">
            <img src="cid:ticket-qr" alt="Entry QR Code" width="220" height="220" style="display:block;margin:0 auto;" />
          </div>

          <div style="background:#0b0b0f;border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.7;">
            <div><span style="color:#a6a4b0;">Roll No.:</span> <strong style="color:#f2cf66;">${esc(payload.studentId)}</strong></div>
            <div><span style="color:#a6a4b0;">Branch / Year:</span> ${esc(payload.branch)} · ${esc(payload.year)}</div>
            <div><span style="color:#a6a4b0;">Event Date:</span> ${esc(eventDate)} IST</div>
            <div><span style="color:#a6a4b0;">Venue:</span> ${esc(APP_CONFIG.venue)}</div>
          </div>

          <p style="margin:18px 0 0;font-size:12px;color:#a6a4b0;line-height:1.5;">
            Important: This QR code grants <strong>one-time entry</strong> only. Do not share or forward it.
            If you did not receive this email properly, keep your Roll No. ready and contact the helpdesk.
          </p>
        </div>
      </div>
    </body>
  </html>`;
}

export function buildTicketEmailText(payload: TicketEmailPayload): string {
  return [
    `${APP_CONFIG.eventName} — ${APP_CONFIG.collegeName} Official Entry Pass`,
    ``,
    `Hi ${payload.studentName},`,
    `Your cash payment is verified for ${APP_CONFIG.passTitle}.`,
    `Roll No.: ${payload.studentId}`,
    `Branch / Year: ${payload.branch} / ${payload.year}`,
    `Venue: ${APP_CONFIG.venue}`,
    ``,
    `Show the attached QR code image and your physical JECRC ID card at the gate.`,
    `Do not share this QR code — it allows one-time entry only.`,
  ].join("\n");
}
