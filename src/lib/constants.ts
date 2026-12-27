/**
 * Shared constants, types, status labels, and color mappings.
 */

export type StaffRole = "admin" | "superadmin" | "appadmin";

export type TicketStatus =
  | "CASH_PENDING"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "SENT"
  | "EMAIL_FAILED"
  | "REVOKED";

export const TICKET_STATUSES: readonly TicketStatus[] = [
  "CASH_PENDING",
  "PENDING_REVIEW",
  "APPROVED",
  "SENT",
  "EMAIL_FAILED",
  "REVOKED",
] as const;

/** Statuses that the Gate Scanner accepts as valid paid tickets. */
export const GATE_VALID_STATUSES: readonly TicketStatus[] = [
  "APPROVED",
  "SENT",
  "EMAIL_FAILED",
] as const;

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Teacher (Cash Collector)",
  superadmin: "Super Admin (Tech Team)",
  appadmin: "Gate Volunteer (Scanner)",
};

export const ROLE_HOME_PATHS: Record<StaffRole, string> = {
  admin: "/teacher",
  superadmin: "/admin",
  appadmin: "/gate",
};

export interface StatusMeta {
  label: string;
  studentColor: "yellow" | "blue" | "green" | "red";
  studentMessage: string;
  badgeClass: string;
}

/**
 * Student-facing colors from the spec:
 * - yellow = CASH_PENDING
 * - blue   = PENDING_REVIEW or APPROVED (sending)
 * - green  = SENT (with "check spam" reminder)
 * - red    = EMAIL_FAILED (and REVOKED)
 */
export const STATUS_META: Record<TicketStatus, StatusMeta> = {
  CASH_PENDING: {
    label: "Cash Pending",
    studentColor: "yellow",
    studentMessage:
      "Your cash payment has not been marked yet. Please pay at the assigned faculty desk with your Roll No.",
    badgeClass:
      "bg-amber-500/20 text-amber-300 border border-amber-400/40",
  },
  PENDING_REVIEW: {
    label: "Pending Review",
    studentColor: "blue",
    studentMessage:
      "Your cash payment was marked by a teacher and is waiting for final verification by the technical team.",
    badgeClass:
      "bg-sky-500/20 text-sky-300 border border-sky-400/40",
  },
  APPROVED: {
    label: "Approved (Sending Ticket)",
    studentColor: "blue",
    studentMessage:
      "Your payment is approved! Your QR ticket is queued and will be emailed shortly.",
    badgeClass:
      "bg-blue-500/20 text-blue-300 border border-blue-400/40",
  },
  SENT: {
    label: "Ticket Sent",
    studentColor: "green",
    studentMessage:
      "Your QR ticket email was accepted by the mail server. Please check your Spam / Junk folder too!",
    badgeClass:
      "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40",
  },
  EMAIL_FAILED: {
    label: "Email Failed",
    studentColor: "red",
    studentMessage:
      "We approved your pass, but the email bounced or failed to deliver. Please report an issue so the team can resend it.",
    badgeClass:
      "bg-rose-500/20 text-rose-300 border border-rose-400/40",
  },
  REVOKED: {
    label: "Revoked",
    studentColor: "red",
    studentMessage:
      "This pass has been revoked and cannot be used at the gate. Please contact the helpdesk immediately.",
    badgeClass:
      "bg-red-600/25 text-red-300 border border-red-500/50",
  },
};

/** Common email domain typos caught during Excel import preview. */
export const EMAIL_DOMAIN_TYPOS: Record<string, string> = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gnail.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "jecrc.ac.om": "jecrc.ac.in",
  "jecrc.ac.i": "jecrc.ac.in",
  "jecrc.edu.om": "jecrc.edu.in",
  "jecrcu.edu.om": "jecrcu.edu.in",
};

/** Generic error shown for ANY failed public lookup (prevents Roll No. enumeration). */
export const GENERIC_LOOKUP_ERROR =
  "No matching record found. Please double-check your details or report an issue.";

/** Shared TypeScript interface matching `public.students` rows. */
export interface StudentRow {
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  status: TicketStatus;
  qr_id: string | null;
  marked_by: string | null;
  marked_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  scanned_at: string | null;
  scanned_by: string | null;
  email_error: string | null;
  email_sent_at: string | null;
  revoked_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffRow {
  user_id: string;
  full_name: string;
  email: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
}
