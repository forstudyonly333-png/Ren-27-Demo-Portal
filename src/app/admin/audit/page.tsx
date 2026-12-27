"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ScrollText } from "lucide-react";

interface AuditEntry {
  id: number;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_table: string;
  target_id: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [targetFilter, setTargetFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (actionFilter !== "ALL") params.set("action", actionFilter);
      if (targetFilter.trim()) params.set("target", targetFilter.trim());
      const res = await fetch(`/api/admin/audit?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) setLogs(data.logs ?? []);
    } finally {
      setLoading(false);
    }
  }, [actionFilter, targetFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ScrollText className="h-6 w-6 text-amber-300" />
            Append-Only Audit Log
          </h1>
          <p className="text-sm text-neutral-400">
            Every change records who, when, action, old value, and new value. Updates and deletes are blocked in Postgres.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="card-dark flex flex-wrap gap-3 rounded-2xl p-4">
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Actions</option>
          {[
            "MARK_CASH",
            "REVERT_PAYMENT",
            "RECORD_HANDOVER",
            "APPROVE_STUDENT",
            "EMAIL_SENT",
            "EMAIL_FAILED",
            "EDIT_AND_RESEND",
            "MARK_BOUNCED",
            "REVOKE_TICKET",
            "SCAN_ALLOW",
            "SCAN_DUPLICATE",
            "SCAN_INVALID",
            "IMPORT_STUDENTS",
            "QUERY_CREATED",
            "QUERY_RESOLVED",
          ].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value)}
          placeholder="Filter by Roll No. / Target ID..."
          className="flex-1 min-w-[200px] rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder-neutral-500"
        />
      </div>

      <div className="card-dark overflow-x-auto rounded-2xl p-4">
        <table className="w-full min-w-[800px] text-left text-xs">
          <thead className="border-b border-white/10 uppercase tracking-wider text-neutral-400">
            <tr>
              <th className="py-2 pr-3">Time</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2 pr-3">Old → New</th>
              <th className="py-2">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-neutral-400">
                  {loading ? "Loading audit logs..." : "No audit entries yet."}
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="py-2.5 pr-3 whitespace-nowrap text-neutral-400">
                    {new Date(l.created_at).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </td>
                  <td className="py-2.5 pr-3">
                    <p className="text-neutral-200">{l.actor_email || "public"}</p>
                    <p className="text-[10px] text-neutral-500">{l.actor_role || "anon"}</p>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-amber-300">
                    {l.action}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-neutral-200">
                    {l.target_id}
                  </td>
                  <td className="py-2.5 pr-3 max-w-xs font-mono text-[10px] text-neutral-400 break-all">
                    <div>old: {l.old_value ? JSON.stringify(l.old_value) : "null"}</div>
                    <div className="text-neutral-200">
                      new: {l.new_value ? JSON.stringify(l.new_value) : "null"}
                    </div>
                  </td>
                  <td className="py-2.5 text-neutral-300">{l.reason || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
