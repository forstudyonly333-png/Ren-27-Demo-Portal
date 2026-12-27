import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireApiRole } from "@/lib/auth";
import {
  normalizeStudentId,
  RawStudentImportRow,
  validateImportBatch,
} from "@/lib/validators";

/**
 * Helper to pick a column value flexibly across common header spellings.
 */
function pickCol(row: Record<string, unknown>, keys: string[]): string {
  const lowerEntries = Object.entries(row).map(([k, v]) => [
    k.trim().toLowerCase().replace(/[\s_.-]+/g, ""),
    v,
  ] as const);

  for (const candidate of keys) {
    const cleanKey = candidate.toLowerCase().replace(/[\s_.-]+/g, "");
    const match = lowerEntries.find(([k]) => k === cleanKey);
    if (match && match[1] !== undefined && match[1] !== null) {
      return String(match[1]);
    }
  }
  return "";
}

/**
 * POST /api/admin/import/preview
 * Parses an uploaded Excel (.xlsx/.xls) or CSV file and validates EVERY row
 * against formatting rules, intra-file duplicates, email domain typos, and the
 * live database. NOTHING is saved to the database during preview!
 */
export async function POST(request: NextRequest) {
  const auth = await requireApiRole(["superadmin"]);
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Please attach an Excel or CSV file." }, { status: 400 });
  }

  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large (max 5 MB)." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "buffer" });
  } catch {
    return NextResponse.json(
      { error: "Could not read file. Upload a valid .xlsx, .xls, or .csv file." },
      { status: 400 }
    );
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return NextResponse.json({ error: "Workbook has no sheets." }, { status: 400 });
  }

  const rawSheetRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    workbook.Sheets[sheetName],
    { defval: "" }
  );

  if (rawSheetRows.length === 0) {
    return NextResponse.json({ error: "The uploaded file contains no data rows." }, { status: 400 });
  }

  if (rawSheetRows.length > 2000) {
    return NextResponse.json(
      { error: "Max 2000 rows per upload. Split larger files into batches." },
      { status: 400 }
    );
  }

  const rawRows: RawStudentImportRow[] = rawSheetRows.map((row, idx) => ({
    rowNumber: idx + 2, // Row 1 is the header row
    student_id: pickCol(row, ["student_id", "rollno", "rollnumber", "roll", "id"]),
    name: pickCol(row, ["name", "studentname", "fullname"]),
    branch: pickCol(row, ["branch", "dept", "department"]),
    year: pickCol(row, ["year", "sem", "semester"]),
    phone: pickCol(row, ["phone", "mobile", "phonenumber", "contact"]),
    email: pickCol(row, ["email", "collegeemail", "emailid"]),
  }));

  // Fetch existing statuses for any Roll No. appearing in the file
  const uniqueRollNos = Array.from(
    new Set(rawRows.map((r) => normalizeStudentId(r.student_id)).filter(Boolean))
  );

  const existingMap = new Map<string, string>();
  if (uniqueRollNos.length > 0) {
    const { data: existingRows, error } = await auth.session.supabase
      .from("students")
      .select("student_id, status")
      .in("student_id", uniqueRollNos);

    if (error) {
      return NextResponse.json(
        { error: "Could not check existing database records." },
        { status: 500 }
      );
    }
    for (const e of existingRows ?? []) {
      existingMap.set(e.student_id, e.status);
    }
  }

  const validated = validateImportBatch(rawRows, existingMap);

  const counts = {
    total: validated.length,
    valid: validated.filter((r) => r.status === "VALID").length,
    invalid: validated.filter((r) => r.status === "INVALID").length,
    duplicateInFile: validated.filter((r) => r.status === "DUPLICATE_IN_FILE").length,
    duplicateInDb: validated.filter((r) => r.status === "DUPLICATE_IN_DB").length,
  };

  return NextResponse.json({
    fileName: file.name,
    counts,
    rows: validated,
  });
}
