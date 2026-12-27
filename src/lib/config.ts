/**
 * Central configuration for Renaissance '27.
 * All event details, ticket price, WhatsApp number, and audit form link come from
 * environment variables with safe defaults for local development.
 */

export const APP_CONFIG = {
  eventName: process.env.NEXT_PUBLIC_EVENT_NAME || "Renaissance '27",
  collegeName: process.env.NEXT_PUBLIC_EVENT_COLLEGE || "JECRC",
  eventDateIso:
    process.env.NEXT_PUBLIC_EVENT_DATE || "2027-03-19T10:00:00+05:30",
  venue:
    process.env.NEXT_PUBLIC_EVENT_VENUE || "JECRC Main Campus, Jaipur",
  passTitle:
    process.env.NEXT_PUBLIC_EVENT_PASS_TITLE || "Main Fest Pass",
  passDetails:
    process.env.NEXT_PUBLIC_EVENT_PASS_DETAILS ||
    "Full access to pro nights, cultural events, and DJ evening. Carry your physical JECRC ID card.",
  ticketPrice: Math.max(
    1,
    Number.parseInt(process.env.NEXT_PUBLIC_TICKET_PRICE || "500", 10) || 500
  ),
  whatsappNumber: (
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919876543210"
  ).replace(/[^\d]/g, ""),
  googleFormAuditUrl:
    process.env.NEXT_PUBLIC_GOOGLE_FORM_AUDIT_URL ||
    "https://forms.google.com/your-audit-form-link",
} as const;

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anon &&
      !url.includes("YOUR_PROJECT_REF") &&
      !anon.includes("your-anon-key")
  );
}

export function isServiceRoleConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(key && !key.includes("your-service-role-key"));
}

/**
 * Formats an integer rupee amount like 1500 -> "₹1,500".
 */
export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}
