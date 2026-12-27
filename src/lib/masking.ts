/**
 * Masking helpers for public Check My Ticket responses.
 * Never expose full personal details or qr_id on unauthenticated routes.
 */

/** "Aarav Sharma" -> "A*** S***" */
export function maskName(name: string): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "***";
  return parts
    .map((word) => (word.length <= 1 ? `${word}*` : `${word[0]}${"*".repeat(Math.min(3, word.length - 1))}`))
    .join(" ");
}

/** "aarav.sharma@jecrc.ac.in" -> "a***@jecrc.ac.in" */
export function maskEmail(email: string): string {
  const clean = String(email ?? "").trim().toLowerCase();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 0) return "***";
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  return `${local[0]}***@${domain}`;
}

/** "9876543210" -> "******3210" */
export function maskPhone(phone: string): string {
  const digits = String(phone ?? "").replace(/[^\d]/g, "");
  if (digits.length < 4) return "******";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}
