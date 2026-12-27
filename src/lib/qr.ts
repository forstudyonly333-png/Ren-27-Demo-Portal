import "server-only";
import QRCode from "qrcode";

/**
 * Generates a PNG image Buffer containing ONLY the random `qr_id` token.
 * Security rule: NEVER encode name, Roll No., phone, or email inside the QR code.
 */
export async function generateTicketQrPng(qrId: string): Promise<Buffer> {
  const token = String(qrId ?? "").trim();
  if (!token) {
    throw new Error("Cannot generate QR image without a qr_id token.");
  }

  return QRCode.toBuffer(token, {
    type: "png",
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#111116",
      light: "#FFFFFF",
    },
  });
}
