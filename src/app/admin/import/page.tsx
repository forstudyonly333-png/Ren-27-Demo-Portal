"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";

interface PreviewRow {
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
}

interface PreviewResponse {
  fileName: string;
  counts: {
    total: number;
    valid: number;
    invalid: number;
    duplicateInFile: number;
    duplicateInDb: number;
  };
  rows: PreviewRow[];
}

export default function AdminImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function downloadSampleBadExcel() {
    const sampleRows = [
      // Valid new student
      {
        student_id: "25EJCCS101",
        name: "Demo Valid One",
        branch: "CSE",
        year: "2nd Year",
        phone: "9876500101",
        email: "demo.valid101@jecrc-demo.test",
      },
      // Duplicate inside file
      {
        student_id: "25EJCCS101",
        name: "Demo Dup In File",
        branch: "CSE",
        year: "2nd Year",
        phone: "9876500102",
        email: "demo.dup101@jecrc-demo.test",
      },
      // Email typo (@gamil.com)
      {
        student_id: "25EJCCS102",
        name: "Demo Typo Mail",
        branch: "IT",
        year: "1st Year",
        phone: "9876500103",
        email: "student@gamil.com",
      },
      // Missing phone
      {
        student_id: "25EJCCS103",
        name: "Demo Missing Phone",
        branch: "ECE",
        year: "3rd Year",
        phone: "",
        email: "demo.nophone@jecrc-demo.test",
      },
      // Invalid email
      {
        student_id: "25EJCCS104",
        name: "Demo Bad Email",
        branch: "ME",
        year: "4th Year",
        phone: "9876500104",
        email: "not-an-email",
      },
      // Duplicate already in DB (matches seed student #1)
      {
        student_id: "25EJCCS001",
        name: "Existing Seed Student",
        branch: "CSE",
        year: "1st Year",
        phone: "9000010001",
        email: "overwrite.attempt@jecrc-demo.test",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "sample-bad-import-demo.xlsx");
  }

  async function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setLoadingPreview(true);
    setMessage(null);
    setPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/import/preview", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Preview failed." });
        return;
      }
      setPreview(data as PreviewResponse);
    } catch {
      setMessage({ type: "error", text: "Network error uploading file." });
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleConfirmImport() {
    if (!preview) return;
    const validRows = preview.rows.filter((r) => r.status === "VALID");
    if (validRows.length === 0) return;

    setImporting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/import/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: validRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Import failed." });
        return;
      }
      setMessage({
        type: "success",
        text: `Imported ${data.inserted} new student(s). Skipped ${data.skipped} existing record(s). Bad rows were NOT imported.`,
      });
      setPreview(null);
      setFile(null);
    } catch {
      setMessage({ type: "error", text: "Network error confirming import." });
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <FileSpreadsheet className="h-6 w-6 text-amber-300" />
            Excel Import (Preview First)
          </h1>
          <p className="text-sm text-neutral-400">
            Nothing is saved until you confirm. Bad rows, typos, and duplicates are skipped automatically.
            Existing payment/ticket statuses are NEVER overwritten.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadSampleBadExcel}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
        >
          <Download className="h-3.5 w-3.5" />
          Download Sample Bad Excel
        </button>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : "border-rose-400/40 bg-rose-500/15 text-rose-200"
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handlePreview} className="card-dark rounded-2xl p-6 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-neutral-200">
            Upload .xlsx, .xls, or .csv
          </label>
          <p className="mb-2 text-xs text-neutral-400">
            Required columns: <code>student_id</code>, <code>name</code>,{" "}
            <code>branch</code>, <code>year</code>, <code>phone</code>, <code>email</code>
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
            }}
            className="block w-full rounded-xl border border-white/15 bg-black/40 p-2.5 text-sm text-neutral-200 file:mr-4 file:rounded-lg file:border-0 file:bg-amber-400 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-black"
          />
        </div>
        <button
          type="submit"
          disabled={!file || loadingPreview}
          className="btn-gold inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
        >
          {loadingPreview ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          Preview & Validate File
        </button>
      </form>

      {preview && (
        <section className="card-dark rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">
                Validation Preview: {preview.fileName}
              </h2>
              <p className="mt-1 text-xs text-neutral-300">
                Total: <strong>{preview.counts.total}</strong> ·{" "}
                <span className="text-emerald-300">
                  Valid: <strong>{preview.counts.valid}</strong>
                </span>{" "}
                ·{" "}
                <span className="text-rose-300">
                  Invalid: <strong>{preview.counts.invalid}</strong>
                </span>{" "}
                ·{" "}
                <span className="text-amber-300">
                  Dup in file: <strong>{preview.counts.duplicateInFile}</strong>
                </span>{" "}
                ·{" "}
                <span className="text-sky-300">
                  Already in DB: <strong>{preview.counts.duplicateInDb}</strong>
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={preview.counts.valid === 0 || importing}
              onClick={handleConfirmImport}
              className="btn-gold inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Import ({preview.counts.valid} Valid Row{preview.counts.valid === 1 ? "" : "s"})
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-white/10 uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="py-2 pr-3">Row</th>
                  <th className="py-2 pr-3">Roll No.</th>
                  <th className="py-2 pr-3">Name / Email / Phone</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {preview.rows.map((r) => (
                  <tr key={`${r.rowNumber}-${r.student_id}`}>
                    <td className="py-2.5 pr-3 text-neutral-500">#{r.rowNumber}</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-300">
                      {r.student_id || "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="text-neutral-100">{r.name || "—"}</p>
                      <p className="text-neutral-400">
                        {r.email || "—"} · {r.phone || "—"}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === "VALID"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : r.status === "DUPLICATE_IN_DB"
                              ? "bg-sky-500/20 text-sky-300"
                              : r.status === "DUPLICATE_IN_FILE"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-rose-200">
                      {r.errors.length === 0 ? (
                        <span className="text-emerald-300">Ready to import</span>
                      ) : (
                        r.errors.join(" · ")
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
