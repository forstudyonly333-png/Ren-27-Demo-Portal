"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Download,
  Loader2,
  MailWarning,
  Pencil,
  Play,
  RefreshCw,
  RotateCw,
  Search,
} from "lucide-react";
import { TICKET_STATUSES, TicketStatus } from "@/lib/constants";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmModal } from "@/components/ConfirmModal";

interface AdminStudent {
  student_id: string;
  name: string;
  branch: string;
  year: string;
  phone: string;
  email: string;
  status: TicketStatus;
  has_qr: boolean;
  marked_by_name: string | null;
  scanned_at: string | null;
  email_error: string | null;
  email_sent_at: string | null;
  revoked_reason: string | null;
}

function AdminStudentsInner() {
  const searchParams = useSearchParams();
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [queuedEmails, setQueuedEmails] = useState(0);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "ALL");
  const [enteredFilter, setEnteredFilter] = useState(searchParams.get("entered") || "ALL");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [runningQueue, setRunningQueue] = useState(false);

  // Edit & Resend modal
  const [editTarget, setEditTarget] = useState<AdminStudent | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    branch: "",
    year: "",
    phone: "",
    email: "",
    resend: true,
    reason: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Mark bounced & Revoke modals
  const [bounceTarget, setBounceTarget] = useState<AdminStudent | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminStudent | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (enteredFilter !== "ALL") params.set("entered", enteredFilter);
      const res = await fetch(`/api/admin/students?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not load students." });
        return;
      }
      setStudents(data.students ?? []);
      setQueuedEmails(data.queuedEmails ?? 0);
    } catch {
      setToast({ type: "error", text: "Network error loading students." });
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, enteredFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function processQueue() {
    setRunningQueue(true);
    setToast(null);
    let totalSent = 0;
    let totalFailed = 0;
    try {
      for (let round = 0; round < 20; round++) {
        const res = await fetch("/api/admin/email-queue/run", { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          setToast({ type: "error", text: data.error || "Queue error." });
          return;
        }
        totalSent += data.sent ?? 0;
        totalFailed += data.failed ?? 0;
        if ((data.remaining ?? 0) === 0 || (data.processed ?? 0) === 0) break;
      }
      setToast({
        type: totalFailed > 0 ? "error" : "success",
        text: `Queue processed: ${totalSent} sent, ${totalFailed} failed.`,
      });
      await load();
    } catch {
      setToast({ type: "error", text: "Network error running email queue." });
    } finally {
      setRunningQueue(false);
    }
  }

  async function handleRetryAllFailed() {
    setRunningQueue(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/email-queue/retry-failed", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not queue retries." });
        return;
      }
      setToast({
        type: "success",
        text: `Re-queued ${data.queued ?? 0} failed ticket(s). Running queue now...`,
      });
      if ((data.queued ?? 0) > 0) {
        await processQueue();
      } else {
        await load();
      }
    } catch {
      setToast({ type: "error", text: "Network error retrying failed emails." });
    } finally {
      setRunningQueue(false);
    }
  }

  function openEdit(s: AdminStudent) {
    setEditTarget(s);
    setEditForm({
      name: s.name,
      branch: s.branch,
      year: s.year,
      phone: s.phone,
      email: s.email,
      resend: s.has_qr && s.status !== "REVOKED",
      reason: "",
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    setToast(null);
    try {
      const res = await fetch(
        `/api/admin/students/${encodeURIComponent(editTarget.student_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editForm),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Update failed." });
        return;
      }
      setEditTarget(null);
      if (data.resendQueued) {
        setToast({
          type: "success",
          text: `Saved ${editTarget.student_id} (QR token kept identical). Sending email now...`,
        });
        await processQueue();
      } else {
        setToast({ type: "success", text: `Updated ${editTarget.student_id}.` });
        await load();
      }
    } catch {
      setToast({ type: "error", text: "Network error updating student." });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleMarkBounced(reason: string) {
    if (!bounceTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/admin/students/${encodeURIComponent(bounceTarget.student_id)}/mark-bounced`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason || undefined }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not mark bounced." });
        return;
      }
      setBounceTarget(null);
      setToast({ type: "success", text: `Marked ${bounceTarget.student_id} as EMAIL_FAILED.` });
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRevoke(reason: string) {
    if (!revokeTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/admin/students/${encodeURIComponent(revokeTarget.student_id)}/revoke`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: data.error || "Could not revoke ticket." });
        return;
      }
      setRevokeTarget(null);
      setToast({ type: "success", text: `Revoked ${revokeTarget.student_id}. Gate will reject entry.` });
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">All Students</h1>
          <p className="text-sm text-neutral-400">
            No delete allowed. Edit & Resend keeps the exact same QR token.
            {queuedEmails > 0 ? ` · ${queuedEmails} email(s) waiting in queue.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRetryAllFailed}
            disabled={runningQueue}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Retry All Failed
          </button>
          <button
            type="button"
            onClick={processQueue}
            disabled={runningQueue}
            className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            {runningQueue ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Process Queue ({queuedEmails})
          </button>
          <a
            href="/api/admin/export"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </a>
        </div>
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

      {/* Search & filters */}
      <div className="card-dark flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Roll No., email, or phone..."
            className="w-full rounded-xl border border-white/15 bg-black/40 py-2 pl-9 pr-3 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
        >
          <option value="ALL">All Statuses</option>
          {TICKET_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          value={enteredFilter}
          onChange={(e) => setEnteredFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
        >
          <option value="ALL">All Gate States</option>
          <option value="ENTERED">Entered Gate</option>
          <option value="NOT_ENTERED">Not Entered</option>
        </select>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-2 text-xs text-neutral-200 hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Table */}
      <div className="card-dark overflow-x-auto rounded-2xl p-4">
        <table className="w-full min-w-[880px] text-left text-xs">
          <thead className="border-b border-white/10 uppercase tracking-wider text-neutral-400">
            <tr>
              <th className="py-2 pr-3">Roll No.</th>
              <th className="py-2 pr-3">Student</th>
              <th className="py-2 pr-3">Contact</th>
              <th className="py-2 pr-3">Status & Error</th>
              <th className="py-2 pr-3">Gate Entry</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-sm">
            {students.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-neutral-400">
                  {loading ? "Loading students..." : "No matching students found."}
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr key={s.student_id}>
                  <td className="py-3 pr-3 align-top">
                    <p className="font-mono text-xs font-bold text-amber-300">{s.student_id}</p>
                    {s.has_qr && (
                      <p className="text-[10px] text-emerald-400">QR assigned</p>
                    )}
                  </td>
                  <td className="py-3 pr-3 align-top">
                    <p className="font-medium text-white">{s.name}</p>
                    <p className="text-xs text-neutral-400">
                      {s.branch} · {s.year}
                    </p>
                  </td>
                  <td className="py-3 pr-3 align-top text-xs">
                    <p className="text-neutral-200">{s.email}</p>
                    <p className="font-mono text-neutral-400">{s.phone}</p>
                  </td>
                  <td className="py-3 pr-3 align-top">
                    <StatusBadge status={s.status} />
                    {s.email_error && (
                      <p className="mt-1 max-w-xs text-[11px] text-rose-300">
                        {s.email_error}
                      </p>
                    )}
                    {s.revoked_reason && (
                      <p className="mt-1 max-w-xs text-[11px] text-red-300">
                        Revoked: {s.revoked_reason}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-3 align-top text-xs">
                    {s.scanned_at ? (
                      <span className="text-emerald-300">
                        Entered{" "}
                        {new Date(s.scanned_at).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    ) : (
                      <span className="text-neutral-500">Not scanned</span>
                    )}
                  </td>
                  <td className="py-3 align-top text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-neutral-200 hover:bg-white/10"
                      >
                        <Pencil className="h-3 w-3" />
                        {s.has_qr && s.status !== "REVOKED" ? "Edit & Resend" : "Edit"}
                      </button>
                      {s.status === "SENT" && (
                        <button
                          type="button"
                          onClick={() => setBounceTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-400/15"
                        >
                          <MailWarning className="h-3 w-3" />
                          Mark Bounced
                        </button>
                      )}
                      {["APPROVED", "SENT", "EMAIL_FAILED"].includes(s.status) && (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/15"
                        >
                          <Ban className="h-3 w-3" />
                          Revoke
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit & Resend modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="card-dark w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-white">
              Edit {editTarget.student_id}
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              {editTarget.has_qr
                ? "The existing QR token stays identical — no second ticket is created."
                : "Correct student details below."}
            </p>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder="Name"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={editForm.branch}
                  onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                  placeholder="Branch"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="text"
                  required
                  value={editForm.year}
                  onChange={(e) => setEditForm({ ...editForm, year: e.target.value })}
                  placeholder="Year"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <input
                type="text"
                required
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                placeholder="10-digit Phone"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm font-mono text-white"
              />
              <input
                type="email"
                required
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder="Email"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={editForm.reason}
                onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                placeholder="Note for audit log (optional)"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
              {editTarget.has_qr && editTarget.status !== "REVOKED" && (
                <label className="flex items-center gap-2 text-xs text-neutral-200">
                  <input
                    type="checkbox"
                    checked={editForm.resend}
                    onChange={(e) =>
                      setEditForm({ ...editForm, resend: e.target.checked })
                    }
                    className="h-4 w-4 accent-amber-400"
                  />
                  Resend ticket email using the SAME QR token
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-sm text-neutral-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-gold rounded-xl px-4 py-2 text-sm"
                >
                  {savingEdit ? "Saving..." : editForm.resend && editTarget.has_qr ? "Save & Resend" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(bounceTarget)}
        title="Mark Ticket as Not Received / Bounced?"
        description={`SENT only means the mail server accepted it. This marks ${bounceTarget?.student_id} as EMAIL_FAILED so you can edit the email and resend.`}
        confirmLabel="Mark Email Failed"
        variant="danger"
        loading={actionBusy}
        onConfirm={handleMarkBounced}
        onCancel={() => setBounceTarget(null)}
      />

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Ticket?"
        description={`Revoking ${revokeTarget?.student_id} causes the gate scanner to reject entry immediately (ORANGE). A reason is required for the audit log.`}
        confirmLabel="Revoke Ticket"
        variant="danger"
        requireReason
        reasonLabel="Mandatory Revoke Reason"
        loading={actionBusy}
        onConfirm={handleRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}

export default function AdminStudentsPage() {
  return (
    <Suspense
      fallback={
        <div className="card-dark rounded-2xl p-6 text-sm text-neutral-400">
          Loading students...
        </div>
      }
    >
      <AdminStudentsInner />
    </Suspense>
  );
}
