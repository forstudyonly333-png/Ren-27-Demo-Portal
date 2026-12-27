"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquareWarning, RefreshCw } from "lucide-react";
import { ConfirmModal } from "@/components/ConfirmModal";

interface QueryRow {
  id: string;
  source: "STUDENT" | "TEACHER";
  student_id: string | null;
  reporter_name: string | null;
  reporter_branch: string | null;
  reporter_year: string | null;
  reporter_email: string | null;
  reporter_phone: string | null;
  message: string;
  status: "OPEN" | "RESOLVED";
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export default function AdminQueriesPage() {
  const [queries, setQueries] = useState<QueryRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "RESOLVED">("OPEN");
  const [loading, setLoading] = useState(true);
  const [resolveTarget, setResolveTarget] = useState<QueryRow | null>(null);
  const [resolving, setResolving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/queries?status=${statusFilter}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) setQueries(data.queries ?? []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleResolve(note: string) {
    if (!resolveTarget) return;
    setResolving(true);
    try {
      const res = await fetch(`/api/admin/queries/${resolveTarget.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolution_note: note }),
      });
      if (res.ok) {
        setToast("Query marked resolved and logged to audit log.");
        setResolveTarget(null);
        await load();
      }
    } finally {
      setResolving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <MessageSquareWarning className="h-6 w-6 text-amber-300" />
            Help Queries
          </h1>
          <p className="text-sm text-neutral-400">
            Issues submitted by students and flagged by teachers. Resolve after correcting records in All Students.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | "OPEN" | "RESOLVED")}
            className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
          >
            <option value="OPEN">Open Only</option>
            <option value="RESOLVED">Resolved</option>
            <option value="ALL">All Queries</option>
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
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}

      {queries.length === 0 ? (
        <div className="card-dark rounded-2xl p-8 text-center text-sm text-neutral-400">
          {loading ? "Loading queries..." : "No queries in this filter."}
        </div>
      ) : (
        <div className="space-y-3">
          {queries.map((q) => (
            <article key={q.id} className="card-dark rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        q.source === "TEACHER"
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {q.source}
                    </span>
                    <span className="font-mono text-xs font-bold text-white">
                      {q.student_id || "No Roll No."}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        q.status === "RESOLVED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <p className="text-sm text-neutral-100">{q.message}</p>
                  <p className="text-xs text-neutral-400">
                    From: {q.reporter_name || "Unknown"}
                    {q.reporter_branch ? ` (${q.reporter_branch} ${q.reporter_year || ""})` : ""}
                    {q.reporter_email ? ` · ${q.reporter_email}` : ""}
                    {q.reporter_phone ? ` · ${q.reporter_phone}` : ""}
                  </p>
                  {q.resolution_note && (
                    <p className="text-xs text-emerald-300">
                      Resolution: {q.resolution_note}
                    </p>
                  )}
                </div>

                <div className="text-right space-y-2">
                  <p className="text-[11px] text-neutral-500">
                    {new Date(q.created_at).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  {q.status === "OPEN" && (
                    <button
                      type="button"
                      onClick={() => setResolveTarget(q)}
                      className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(resolveTarget)}
        title="Mark Query Resolved"
        description="Add a short note explaining how this issue was resolved (e.g., corrected email and resent ticket)."
        confirmLabel="Mark Resolved"
        requireReason
        reasonLabel="Resolution Note"
        reasonPlaceholder="e.g. Updated student email via Edit & Resend"
        loading={resolving}
        onConfirm={handleResolve}
        onCancel={() => setResolveTarget(null)}
      />
    </div>
  );
}
