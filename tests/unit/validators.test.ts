import { describe, expect, it } from "vitest";
import {
  detectEmailTypo,
  isValidPhone,
  isValidStudentId,
  normalizePhone,
  normalizeStudentId,
  validateImportBatch,
} from "@/lib/validators";

describe("validators", () => {
  it("normalizes Roll No. to trimmed uppercase", () => {
    expect(normalizeStudentId("  25ejccs001  ")).toBe("25EJCCS001");
    expect(isValidStudentId("25ejccs001")).toBe(true);
    expect(isValidStudentId("25-bad!")).toBe(false);
  });

  it("normalizes Indian mobile numbers cleanly", () => {
    expect(normalizePhone("+91 98765-43210")).toBe("9876543210");
    expect(normalizePhone("09876543210")).toBe("9876543210");
    expect(isValidPhone("+91 9876543210")).toBe(true);
    expect(isValidPhone("12345")).toBe(false);
  });

  it("detects common email domain typos", () => {
    expect(detectEmailTypo("student@gamil.com")).toBe("student@gmail.com");
    expect(detectEmailTypo("student@gmial.com")).toBe("student@gmail.com");
    expect(detectEmailTypo("student@jecrc.ac.om")).toBe("student@jecrc.ac.in");
    expect(detectEmailTypo("student@gmail.com")).toBeNull();
  });

  it("catches duplicates (in file and DB), missing phone, invalid email, and typos during import", () => {
    const existingDb = new Map([["25EJCCS001", "SENT"]]);
    const rows = [
      {
        rowNumber: 2,
        student_id: " 25ejccs101 ",
        name: "Valid Student",
        branch: "CSE",
        year: "2nd Year",
        phone: "9876543210",
        email: "valid@jecrc.ac.in",
      },
      {
        rowNumber: 3,
        student_id: "25EJCCS101",
        name: "Duplicate In File",
        branch: "CSE",
        year: "2nd Year",
        phone: "9876543211",
        email: "dup@jecrc.ac.in",
      },
      {
        rowNumber: 4,
        student_id: "25EJCCS001",
        name: "Existing DB Row",
        branch: "CSE",
        year: "1st Year",
        phone: "9876543212",
        email: "overwrite@jecrc.ac.in",
      },
      {
        rowNumber: 5,
        student_id: "25EJCCS102",
        name: "Typo Email",
        branch: "IT",
        year: "1st Year",
        phone: "9876543213",
        email: "alice@gamil.com",
      },
      {
        rowNumber: 6,
        student_id: "25EJCCS103",
        name: "Missing Phone",
        branch: "ECE",
        year: "3rd Year",
        phone: "",
        email: "bob@jecrc.ac.in",
      },
      {
        rowNumber: 7,
        student_id: "25EJCCS104",
        name: "Bad Email",
        branch: "ME",
        year: "4th Year",
        phone: "9876543214",
        email: "not-an-email",
      },
    ];

    const result = validateImportBatch(rows, existingDb);

    expect(result[0].status).toBe("VALID");
    expect(result[0].student_id).toBe("25EJCCS101");

    expect(result[1].status).toBe("DUPLICATE_IN_FILE");
    expect(result[2].status).toBe("DUPLICATE_IN_DB");
    expect(result[2].existingStatus).toBe("SENT");

    expect(result[3].status).toBe("INVALID");
    expect(result[3].suggestedEmail).toBe("alice@gmail.com");

    expect(result[4].status).toBe("INVALID");
    expect(result[4].errors.some((e) => e.includes("Missing phone"))).toBe(true);

    expect(result[5].status).toBe("INVALID");
    expect(result[5].errors.some((e) => e.includes("Invalid email"))).toBe(true);
  });
});
