"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  IndianRupee,
  Loader2,
  RefreshCw,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { APP_CONFIG, formatINR } from "@/lib/config";
import { TicketStatus } from "@/lib/constants";
import { StatusBadge } from "./StatusBadge";
import { ConfirmModal } from "./ConfirmModal";

interface StudentSearchResult {
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  status: TicketStatus;
  marked_at: string | null;
  approved_at: string | null;
  email_sent_at: string | null;
  markedByMe: boolean;
  markedBySomeoneElse: boolean;
}

interface MarkedStudentItem {
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  status: TicketStatus;
  marked_at: string | null;
}

interface HandoverItem {
  id: string;
  amount: number;
  note: string | null;
  received_at: string;
}

interface QueryItem {
  id: string;
  student_id: string | null;
  message: string;
  status: "OPEN" | "RESOLVED";
  resolution_note: string | null;
  created_at: string;
}

interface SummaryData {
  ticketPrice: number;
  verifiedCount: number;
  pendingReviewCount: number;
  approvedOrSentCount: number;
  totalCashToSubmit: number;
  alreadyHandedOver: number;
  balance: number;
  recentMarked: MarkedStudentItem[];
  handovers: HandoverItem[];
  queries: QueryItem[];
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TeacherDashboard() {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Search state
  const [queryText, setQueryText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<StudentSearchResult[]>([]);

  // Feedback banner
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Confirm cash modal state
  const [studentToMark, setStudentToMark] =
    useState<StudentSearchResult | null>(null);
  const [marking, setMarking] = useState(false);

  // Flag query modal state
  const [flagModalOpen, setFlagModalOpen] = useState(false);
  const [flagStudentId, setFlagStudentId] = useState("");
  const [flagMessage, setFlagMessage] = useState("");
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const res = await fetch("/api/teacher/summary", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setSummaryError(data.error || "Could not load summary.");
        return;
      }
      setSummary(data as SummaryData);
    } catch {
      setSummaryError("Network error while loading summary.");
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  async function runSearch(raw: string) {
    const cleaned = raw.trim().toUpperCase();
    if (cleaned.length < 2) {
      setSearchError("Enter at least 2 characters of the Roll No.");
      return;
    }

    setSearching(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const res = await fetch(
        `/api/teacher/students?q=${encodeURIComponent(cleaned)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || "Search failed.");
        setResults([]);
        return;
      }
      setResults((data.results ?? []) as StudentSearchResult[]);
    } catch {
      setSearchError("Network error while searching. Please try again.");
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);
    runSearch(queryText);
  }

  async function handleConfirmMarkCash() {
    if (!studentToMark) return;
    setMarking(true);
    setToast(null);
    try {
      const res = await fetch("/api/teacher/mark-cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentToMark.student_id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: "error",
          text: data.error || "Could not mark cash received.",
        });
      } else {
        setToast({
          type: "success",
          text: `Cash received marked for ${studentToMark.student_id} (${studentToMark.name}). Status is now Pending Review.`,
        });
      }
      setStudentToMark(null);
      await Promise.all([
        loadSummary(),
        hasSearched ? runSearch(queryText) : Promise.resolve(),
      ]);
    } catch {
      setToast({
        type: "error",
        text: "Network error — please refresh before retrying.",
      });
    } finally {
      setMarking(false);
    }
  }

  function openFlagModal(studentId = "") {
    setFlagStudentId(studentId);
    setFlagMessage("");
    setFlagError(null);
    setFlagModalOpen(true);
  }

  async function handleFlagSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (flagMessage.trim().length < 3) {
      setFlagError("Please describe the issue (at least 3 characters).");
      return;
    }

    setSubmittingFlag(true);
    setFlagError(null);
    try {
      const res = await fetch("/api/teacher/flag-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: flagStudentId.trim().toUpperCase() || null,
          message: flagMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFlagError(data.error || "Could not submit query.");
        return;
      }
      setFlagModalOpen(false);
      setToast({
        type: "success",
        text: "Issue flagged to the technical team.",
      });
      await loadSummary();
    } catch {
      setFlagError("Network error while sending query.");
    } finally {
      setSubmittingFlag(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header row with quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Teacher Cash Desk</h1>
          <p className="text-sm text-neutral-400">
            Search by Roll No. and mark cash received. Super admins review and
            send tickets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={APP_CONFIG.googleFormAuditUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Google Form Audit
          </a>
          <button
            type="button"
            onClick={() => openFlagModal("")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10"
          >
            <Flag className="h-3.5 w-3.5" />
            Flag / Query Tech Team
          </button>
          <button
            type="button"
            onClick={() => loadSummary()}
            disabled={loadingSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingSummary ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Toast alert */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            toast.type === "success"
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : "border-rose-400/40 bg-rose-500/15 text-rose-200"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Cards */}
      {summaryError ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          {summaryError}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-dark rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Students I Verified</span>
              <Users className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-white">
              {loadingSummary && !summary ? "—" : summary?.verifiedCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {summary
                ? `${summary.pendingReviewCount} pending review · ${summary.approvedOrSentCount} approved/sent`
                : "Loading breakdown..."}
            </p>
          </div>

          <div className="card-dark rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Total Cash to Submit</span>
              <IndianRupee className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-amber-300">
              {loadingSummary && !summary
                ? "—"
                : formatINR(summary?.totalCashToSubmit ?? 0)}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {formatINR(summary?.ticketPrice ?? APP_CONFIG.ticketPrice)} per pass
            </p>
          </div>

          <div className="card-dark rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Already Handed Over</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-3xl font-extrabold text-emerald-300">
              {loadingSummary && !summary
                ? "—"
                : formatINR(summary?.alreadyHandedOver ?? 0)}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {summary?.handovers.length ?? 0} recorded handover(s)
            </p>
          </div>

          <div className="card-dark rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Balance</span>
              <Wallet className="h-4 w-4 text-sky-300" />
            </div>
            <p
              className={`mt-2 text-3xl font-extrabold ${
                (summary?.balance ?? 0) > 0
                  ? "text-amber-300"
                  : (summary?.balance ?? 0) < 0
                    ? "text-sky-300"
                    : "text-emerald-300"
              }`}
            >
              {loadingSummary && !summary
                ? "—"
                : formatINR(summary?.balance ?? 0)}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {(summary?.balance ?? 0) > 0
                ? "Cash still to hand over"
                : (summary?.balance ?? 0) < 0
                  ? "Credit / advance handed over"
                  : "All settled"}
            </p>
          </div>
        </div>
      )}

      {/* Search by Roll No. */}
      <section className="card-dark rounded-2xl p-5">
        <h2 className="text-base font-bold text-white">
          Search Student by Roll No.
        </h2>
        <p className="mt-0.5 text-xs text-neutral-400">
          Matching is strictly by Roll No. (trimmed, uppercase). Never by name.
        </p>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value.toUpperCase())}
              placeholder="e.g. 25EJCCS001"
              autoCapitalize="characters"
              className="w-full rounded-xl border border-white/15 bg-black/40 py-2.5 pl-10 pr-3.5 text-sm font-mono uppercase tracking-wider text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="btn-gold inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm"
          >
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              "Search"
            )}
          </button>
        </form>

        {searchError && (
          <p className="mt-3 text-sm text-rose-300">{searchError}</p>
        )}

        {hasSearched && !searching && !searchError && results.length === 0 && (
          <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4 text-sm text-neutral-300">
            No student found matching{" "}
            <code className="text-amber-300">{queryText.trim().toUpperCase()}</code>.{" "}
            <button
              type="button"
              onClick={() => openFlagModal(queryText.trim().toUpperCase())}
              className="font-semibold text-amber-300 underline hover:text-amber-200"
            >
              Flag this Roll No. to Tech Team
            </button>
            .
          </div>
        )}

        {results.length > 0 && (
          <div className="mt-4 space-y-3">
            {results.map((student) => (
              <div
                key={student.student_id}
                className="flex flex-col gap-4 rounded-xl border border-white/10 bg-black/30 p-4 md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold tracking-wide text-amber-300">
                      {student.student_id}
                    </span>
                    <StatusBadge status={student.status} />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {student.name}
                  </p>
                  <p className="text-xs text-neutral-300">
                    {student.branch} · {student.year} ·{" "}
                    <span className="font-mono">{student.phone}</span> ·{" "}
                    {student.email}
                  </p>
                  {student.marked_at && (
                    <p className="text-[11px] text-neutral-400">
                      {student.markedByMe
                        ? "Marked by you"
                        : student.markedBySomeoneElse
                          ? "Marked by another teacher"
                          : "Marked"}{" "}
                      on {formatTime(student.marked_at)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {student.status === "CASH_PENDING" ? (
                    <button
                      type="button"
                      onClick={() => setStudentToMark(student)}
                      className="btn-gold rounded-xl px-4 py-2 text-sm"
                    >
                      Mark Cash Received (
                      {formatINR(summary?.ticketPrice ?? APP_CONFIG.ticketPrice)})
                    </button>
                  ) : (
                    <span className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-neutral-300">
                      {student.markedByMe
                        ? "Verified by you"
                        : "Already marked"}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openFlagModal(student.student_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Flag Issue
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent marked students (live status badges) */}
      <section className="card-dark rounded-2xl p-5">
        <h2 className="text-base font-bold text-white">
          Students I Marked (Live Status)
        </h2>
        <p className="mt-0.5 text-xs text-neutral-400">
          Read-only view showing whether the technical team has approved or sent
          each ticket.
        </p>

        {!summary || summary.recentMarked.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-400">
            You have not marked any student payments yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="py-2 pr-3">Roll No.</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Branch / Year</th>
                  <th className="py-2 pr-3">Marked At</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {summary.recentMarked.map((s) => (
                  <tr key={s.student_id}>
                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-amber-300">
                      {s.student_id}
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-100">{s.name}</td>
                    <td className="py-2.5 pr-3 text-xs text-neutral-300">
                      {s.branch} · {s.year}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-neutral-400">
                      {formatTime(s.marked_at)}
                    </td>
                    <td className="py-2.5">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bottom 2-column grid: Handovers + Flagged Queries */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card-dark rounded-2xl p-5">
          <h2 className="text-base font-bold text-white">Cash Handover History</h2>
          {!summary || summary.handovers.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-400">
              No cash handovers recorded by the technical team yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {summary.handovers.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-emerald-300">
                      {formatINR(h.amount)}
                    </p>
                    {h.note && (
                      <p className="text-xs text-neutral-400">{h.note}</p>
                    )}
                  </div>
                  <span className="text-xs text-neutral-400">
                    {formatTime(h.received_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-dark rounded-2xl p-5">
          <h2 className="text-base font-bold text-white">My Flagged Queries</h2>
          {!summary || summary.queries.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-400">
              No issues flagged to the technical team yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {summary.queries.map((q) => (
                <li
                  key={q.id}
                  className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-amber-300">
                      {q.student_id || "General"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        q.status === "RESOLVED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-200">{q.message}</p>
                  {q.resolution_note && (
                    <p className="mt-1 text-xs text-emerald-300/90">
                      Resolution: {q.resolution_note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Confirmation modal for Mark Cash Received */}
      <ConfirmModal
        open={Boolean(studentToMark)}
        title="Confirm Cash Received"
        description="Double-check the physical cash and student Roll No. before confirming. Only a super admin can revert a mistake."
        confirmLabel="Yes, Mark Cash Received"
        loading={marking}
        onConfirm={handleConfirmMarkCash}
        onCancel={() => setStudentToMark(null)}
      >
        {studentToMark && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-sm">
            <p className="font-mono font-bold text-amber-300">
              {studentToMark.student_id}
            </p>
            <p className="font-semibold text-white">{studentToMark.name}</p>
            <p className="text-xs text-neutral-300">
              {studentToMark.branch} · {studentToMark.year}
            </p>
            <p className="mt-2 text-xs font-semibold text-amber-200">
              Amount received:{" "}
              {formatINR(summary?.ticketPrice ?? APP_CONFIG.ticketPrice)}
            </p>
          </div>
        )}
      </ConfirmModal>

      {/* Flag / Query modal */}
      {flagModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="card-dark w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-white">
              Flag / Query to Tech Team
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              Report wrong details, missing Roll No., or cash discrepancies.
              This creates a query and never edits the student record directly.
            </p>

            <form onSubmit={handleFlagSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-200">
                  Roll No. (optional)
                </label>
                <input
                  type="text"
                  value={flagStudentId}
                  onChange={(e) =>
                    setFlagStudentId(e.target.value.toUpperCase())
                  }
                  placeholder="e.g. 25EJCCS001"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-200">
                  Describe the issue *
                </label>
                <textarea
                  rows={4}
                  required
                  value={flagMessage}
                  onChange={(e) => setFlagMessage(e.target.value)}
                  placeholder="e.g. Student email spelling is wrong; student paid ₹500 cash."
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
                />
              </div>

              {flagError && (
                <p className="text-xs text-rose-300">{flagError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFlagModalOpen(false)}
                  disabled={submittingFlag}
                  className="rounded-xl border border-white/15 px-4 py-2 text-sm text-neutral-200 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFlag}
                  className="btn-gold rounded-xl px-4 py-2 text-sm"
                >
                  {submittingFlag ? "Sending..." : "Send Query"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
