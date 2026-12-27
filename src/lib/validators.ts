/**
 * Input normalization and validation helpers.
 * Used across API routes, forms, and Excel import preview.
 */

import { EMAIL_DOMAIN_TYPOS } from "./constants";

/** Single identity rule: Roll No. is ALWAYS trimmed, uppercase text. */
export function normalizeStudentId(raw: string): string {
  return String(raw ?? "").trim().toUpperCase();
}

/** Accepts 4–20 alphanumeric characters (e.g., 25EJCCS001, 23EJCE042). */
export function isValidStudentId(raw: string): boolean {
  const normalized = normalizeStudentId(raw);
  return /^[A-Z0-9]{4,20}$/.test(normalized);
}

/** Always store emails trimmed and lowercase. */
export function normalizeEmail(raw: string): string {
  return String(raw ?? "").trim().toLowerCase();
}

export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
  // Simple, readable RFC-practical check (no whitespace, one @, dot in domain)
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Detects common domain typos like "@gamil.com" -> suggests "gmail.com".
 * Returns the suggested corrected email string, or null if no known typo.
 */
export function detectEmailTypo(raw: string): string | null {
  const email = normalizeEmail(raw);
  const atIndex = email.lastIndexOf("@");
  if (atIndex === -1) return null;
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const suggestedDomain = EMAIL_DOMAIN_TYPOS[domain];
  if (!suggestedDomain) return null;
  return `${local}@${suggestedDomain}`;
}

/** Strips spaces, dashes, and leading +91/0 to produce a clean 10-digit Indian phone. */
export function normalizePhone(raw: string): string {
  let digits = String(raw ?? "").replace(/[^\d]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return digits;
}

export function isValidPhone(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizePhone(raw));
}

export interface RawStudentImportRow {
  rowNumber: number;
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
}

export interface ValidatedImportRow {
  rowNumber: number;
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  status: "VALID" | "DUPLICATE_IN_FILE" | "DUPLICATE_IN_DB" | "INVALID";
  errors: string[];
  suggestedEmail?: string;
  existingStatus?: string;
}

/**
 * Validates a batch of Excel rows against formatting rules, intra-file duplicates,
 * email domain typos, and existing database Roll Nos.
 */
export function validateImportBatch(
  rows: RawStudentImportRow[],
  existingDbStatuses: Map<string, string>
): ValidatedImportRow[] {
  const seenInFile = new Set<string>();

  return rows.map((row) => {
    const student_id = normalizeStudentId(row.student_id);
    const name = String(row.name ?? "").trim();
    const branch = String(row.branch ?? "").trim();
    const year = String(row.year ?? "").trim();
    const phone = normalizePhone(row.phone);
    const email = normalizeEmail(row.email);
    const errors: string[] = [];

    if (!student_id) {
      errors.push("Missing Roll No. (student_id)");
    } else if (!isValidStudentId(student_id)) {
      errors.push("Roll No. must be 4–20 letters/digits only");
    }

    if (!name) errors.push("Missing name");
    if (!branch) errors.push("Missing branch");
    if (!year) errors.push("Missing year");

    if (!phone) {
      errors.push("Missing phone number");
    } else if (!isValidPhone(phone)) {
      errors.push("Invalid phone (expected 10-digit Indian mobile number)");
    }

    let suggestedEmail: string | undefined;
    if (!email) {
      errors.push("Missing email");
    } else if (!isValidEmailFormat(email)) {
      errors.push("Invalid email format");
    } else {
      const suggestion = detectEmailTypo(email);
      if (suggestion) {
        suggestedEmail = suggestion;
        errors.push(`Possible email typo (did you mean ${suggestion}?)`);
      }
    }

    // Check duplicates BEFORE marking valid (bad/duplicate rows are never imported)
    if (student_id && seenInFile.has(student_id)) {
      return {
        rowNumber: row.rowNumber,
        student_id,
        name,
        branch,
        year,
        phone,
        email,
        status: "DUPLICATE_IN_FILE",
        errors: [...errors, "Duplicate Roll No. inside this Excel file"],
        suggestedEmail,
      };
    }
    if (student_id) {
      seenInFile.add(student_id);
    }

    const existingStatus = student_id
      ? existingDbStatuses.get(student_id)
      : undefined;
    if (existingStatus) {
      return {
        rowNumber: row.rowNumber,
        student_id,
        name,
        branch,
        year,
        phone,
        email,
        status: "DUPLICATE_IN_DB",
        errors: [
          `Already in database (status: ${existingStatus}). Import never overwrites existing records.`,
        ],
        existingStatus,
      };
    }

    return {
      rowNumber: row.rowNumber,
      student_id,
      name,
      branch,
      year,
      phone,
      email,
      status: errors.length > 0 ? "INVALID" : "VALID",
      errors,
      suggestedEmail,
    };
  });
}
