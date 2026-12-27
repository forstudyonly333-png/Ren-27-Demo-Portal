"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckSquare,
  IndianRupee,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
} from "lucide-react";
import { formatINR } from "@/lib/config";
import { ConfirmModal } from "@/components/ConfirmModal";

interface PendingStudent {
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  marked_by: string | null;
  marked_at: string | null;
  teacher_name: string;
}

interface TeacherTally {
  teacher_id: string;
  teacher_name: string;
  teacher_email: string;
  pendingCount: number;
  approvedCount: number;
  totalMarkedCount: number;
  totalMarkedCash: number;
  approvedCash: number;
  handedOver: number;
  balanceDue: number;
  availableForApproval: number;
}

interface HandoverItem {
  id: string;
  teacher_name: string;
  amount: number;
  note: string | null;
  received_at: string;
}

interface Shortfall {
  teacher_id: string;
  teacher_name: string;
  handed_over: number;
  required_after_approval: number;
  shortfall: number;
}

export default function AdminPendingPage() {
  const [ticketPrice, setTicketPrice] = useState(500);
  const [pendingStudents, setPendingStudents] = useState<PendingStudent[]>([]);
  const [tallies, setTallies] = useState<TeacherTally[]>([]);
  const [handovers, setHandovers] = useState<HandoverItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Handover form state
  const [handoverTeacher, setHandoverTeacher] = useState("");
  const [handoverAmount, setHandoverAmount] = useState("");
  const [handoverNote, setHandoverNote] = useState("");
  const [savingHandover, setSavingHandover] = useState(false);

  // Approve & Queue progress state
  const [approving, setApproving] = useState(false);
  const [queueStatus, setQueueStatus] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<{
    ids: string[];
    shortfalls: Shortfall[];
  } | null>(null);

  // Revert modal
  const [revertTarget, setRevertTarget] = useState<PendingStudent | null>(null);
  const [reverting, setReverting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/pending", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not load pending queue." });
        return;
      }
      setTicketPrice(data.ticketPrice ?? 500);
      setPendingStudents(data.pendingStudents ?? []);
      setTallies(data.teacherTallies ?? []);
      setHandovers(data.handovers ?? []);
      setSelected(new Set());
      if (!handoverTeacher && data.teacherTallies?.length > 0) {
        setHandoverTeacher(data.teacherTallies[0].teacher_id);
      }
    } catch {
      setToast({ type: "error", text: "Network error loading pending queue." });
    } finally {
      setLoading(false);
    }
  }, [handoverTeacher]);

  useEffect(() => {
    load();
  }, [load]);

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === pendingStudents.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(pendingStudents.map((s) => s.student_id)));
    }
  }

  async function runQueueToCompletion() {
    let totalSent = 0;
    let totalFailed = 0;
    let rounds = 0;
    while (rounds < 20) {
      rounds++;
      setQueueStatus(`Sending email batch ${rounds}...`);
      const res = await fetch("/api/admin/email-queue/run", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setQueueStatus(null);
        setToast({ type: "error", text: data.error || "Email queue error." });
        return;
      }
      totalSent += data.sent ?? 0;
      totalFailed += data.failed ?? 0;
      if ((data.remaining ?? 0) === 0 || (data.processed ?? 0) === 0) {
        break;
      }
    }
    setQueueStatus(null);
    setToast({
      type: totalFailed > 0 ? "error" : "success",
      text: `Email queue finished: ${totalSent} sent, ${totalFailed} failed. Check All Students for details.`,
    });
  }

  async function submitApproval(ids: string[], overrideReason?: string) {
    if (ids.length === 0) return;
    setApproving(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_ids: ids,
          override_reason: overrideReason || null,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === "OVER_HANDOVER") {
        setOverrideTarget({ ids, shortfalls: data.shortfalls ?? [] });
        return;
      }
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Approval failed." });
        return;
      }
      setOverrideTarget(null);
      setToast({
        type: "success",
        text: `Approved ${data.approved_count} student(s). Generating QR & sending emails...`,
      });
      await runQueueToCompletion();
      await load();
    } catch {
      setToast({ type: "error", text: "Network error during approval." });
    } finally {
      setApproving(false);
    }
  }

  async function handleRecordHandover(e: React.FormEvent) {
    e.preventDefault();
    const amountNum = Number.parseInt(handoverAmount, 10);
    if (!handoverTeacher || !amountNum || amountNum <= 0) {
      setToast({ type: "error", text: "Choose a teacher and enter a positive amount." });
      return;
    }
    setSavingHandover(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/handovers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacher_id: handoverTeacher,
          amount: amountNum,
          note: handoverNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not record cash handover." });
        return;
      }
      setHandoverAmount("");
      setHandoverNote("");
      setToast({ type: "success", text: `Recorded cash handover of ${formatINR(amountNum)}.` });
      await load();
    } catch {
      setToast({ type: "error", text: "Network error recording handover." });
    } finally {
      setSavingHandover(false);
    }
  }

  async function handleRevert(reason: string) {
    if (!revertTarget) return;
    setReverting(true);
    try {
      const res = await fetch("/api/admin/revert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: revertTarget.student_id, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not revert payment." });
        return;
      }
      setToast({
        type: "success",
        text: `Reverted ${revertTarget.student_id} back to CASH_PENDING (reason logged).`,
      });
      setRevertTarget(null);
      await load();
    } catch {
      setToast({ type: "error", text: "Network error reverting payment." });
    } finally {
      setReverting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Pending Review & Cash Tally</h1>
          <p className="text-sm text-neutral-400">
            Reconcile teacher cash handovers before approving and sending QR tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            toast.type === "success"
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
              : "border-rose-400/40 bg-rose-500/15 text-rose-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {queueStatus && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-sm text-sky-200">
          <Loader2 className="h-4 w-4 animate-spin" />
          {queueStatus}
        </div>
      )}

      {/* Teacher-wise tally + Record cash received */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card-dark rounded-2xl p-5 lg:col-span-2">
          <h2 className="text-base font-bold text-white">Teacher-Wise Cash Tally</h2>
          <p className="text-xs text-neutral-400">
            Ticket price: {formatINR(ticketPrice)} per pass. Approving beyond handed-over cash requires a reason.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-white/10 uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="py-2 pr-3">Teacher</th>
                  <th className="py-2 pr-3">Marked</th>
                  <th className="py-2 pr-3">Pending</th>
                  <th className="py-2 pr-3">Handed Over</th>
                  <th className="py-2 pr-3">Balance Due</th>
                  <th className="py-2">Approval Headroom</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {tallies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-neutral-400">
                      No active teacher accounts found.
                    </td>
                  </tr>
                ) : (
                  tallies.map((t) => (
                    <tr key={t.teacher_id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-white">{t.teacher_name}</p>
                        <p className="text-[11px] text-neutral-400">{t.teacher_email}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-200">
                        {t.totalMarkedCount} ({formatINR(t.totalMarkedCash)})
                      </td>
                      <td className="py-2.5 pr-3 text-sky-300">{t.pendingCount}</td>
                      <td className="py-2.5 pr-3 text-emerald-300">
                        {formatINR(t.handedOver)}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-semibold ${
                          t.balanceDue > 0 ? "text-amber-300" : "text-emerald-300"
                        }`}
                      >
                        {formatINR(t.balanceDue)}
                      </td>
                      <td
                        className={`py-2.5 font-semibold ${
                          t.availableForApproval < 0 ? "text-rose-300" : "text-neutral-200"
                        }`}
                      >
                        {formatINR(t.availableForApproval)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card-dark rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <IndianRupee className="h-4 w-4 text-amber-300" />
            Record Cash Received
          </h2>
          <form onSubmit={handleRecordHandover} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-300">
                Teacher
              </label>
              <select
                value={handoverTeacher}
                onChange={(e) => setHandoverTeacher(e.target.value)}
                required
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
              >
                {tallies.map((t) => (
                  <option key={t.teacher_id} value={t.teacher_id}>
                    {t.teacher_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-300">
                Amount (INR)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={handoverAmount}
                onChange={(e) => setHandoverAmount(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-300">
                Note (optional)
              </label>
              <input
                type="text"
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder="e.g. Envelope #2 counted"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              disabled={savingHandover || tallies.length === 0}
              className="btn-gold w-full rounded-xl py-2.5 text-sm"
            >
              {savingHandover ? "Recording..." : "Save Handover"}
            </button>
          </form>
        </section>
      </div>

      {/* Pending students queue */}
      <section className="card-dark rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Pending Review Students ({pendingStudents.length})
            </h2>
            <p className="text-xs text-neutral-400">
              Select students to approve and send QR passes, or revert a wrongly marked cash entry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleAll}
              disabled={pendingStudents.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {selected.size === pendingStudents.length && pendingStudents.length > 0
                ? "Clear Selection"
                : "Select All"}
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || approving}
              onClick={() => submitApproval(Array.from(selected))}
              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Approve & Send Selected ({selected.size})
            </button>
          </div>
        </div>

        {pendingStudents.length === 0 ? (
          <p className="mt-5 text-sm text-neutral-400">
            No students waiting for review right now.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="py-2 pr-3 w-8"></th>
                  <th className="py-2 pr-3">Roll No.</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Marked By</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pendingStudents.map((s) => (
                  <tr key={s.student_id}>
                    <td className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={selected.has(s.student_id)}
                        onChange={() => toggleOne(s.student_id)}
                        className="h-4 w-4 accent-amber-400"
                      />
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs font-bold text-amber-300">
                      {s.student_id}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-white">{s.name}</p>
                      <p className="text-xs text-neutral-400">
                        {s.branch} · {s.year} · {s.phone}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-neutral-300">{s.email}</td>
                    <td className="py-2.5 pr-3 text-xs text-neutral-300">{s.teacher_name}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={approving}
                          onClick={() => submitApproval([s.student_id])}
                          className="btn-gold rounded-lg px-3 py-1.5 text-xs"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevertTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/15"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Revert
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent handovers */}
      {handovers.length > 0 && (
        <section className="card-dark rounded-2xl p-5">
          <h2 className="text-base font-bold text-white">Recent Cash Handovers</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {handovers.slice(0, 10).map((h) => (
              <li
                key={h.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{h.teacher_name}</p>
                  {h.note && <p className="text-neutral-400">{h.note}</p>}
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-300">{formatINR(h.amount)}</p>
                  <p className="text-[11px] text-neutral-500">
                    {new Date(h.received_at).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Override warning modal when approving beyond cash handed over */}
      <ConfirmModal
        open={Boolean(overrideTarget)}
        title="Warning: Exceeds Cash Handed Over"
        description="Approving these tickets exceeds the physical cash recorded as handed over by the teacher(s) below. You must record an override reason for the audit log to proceed."
        confirmLabel="Override & Approve"
        variant="danger"
        requireReason
        reasonLabel="Mandatory Override Reason"
        reasonPlaceholder="e.g. Teacher confirmed cash is in locked envelope #3, counting tonight."
        loading={approving}
        onConfirm={(reason) => {
          if (overrideTarget) return submitApproval(overrideTarget.ids, reason);
        }}
        onCancel={() => setOverrideTarget(null)}
      >
        {overrideTarget && (
          <div className="space-y-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100">
            {overrideTarget.shortfalls.map((sf) => (
              <div key={sf.teacher_id} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>
                  <strong>{sf.teacher_name}</strong>: Handed over{" "}
                  {formatINR(sf.handed_over)}, needed{" "}
                  {formatINR(sf.required_after_approval)} (shortfall{" "}
                  <strong>{formatINR(sf.shortfall)}</strong>)
                </span>
              </div>
            ))}
          </div>
        )}
      </ConfirmModal>

      {/* Revert payment modal */}
      <ConfirmModal
        open={Boolean(revertTarget)}
        title="Revert Payment Mark?"
        description={
          revertTarget
            ? `This moves ${revertTarget.student_id} (${revertTarget.name}) from PENDING_REVIEW back to CASH_PENDING and records your reason in the append-only audit log.`
            : ""
        }
        confirmLabel="Revert to Cash Pending"
        variant="danger"
        requireReason
        reasonLabel="Mandatory Reason"
        reasonPlaceholder="e.g. Wrong Roll No. selected by teacher"
        loading={reverting}
        onConfirm={handleRevert}
        onCancel={() => setRevertTarget(null)}
      />
    </div>
  );
}
