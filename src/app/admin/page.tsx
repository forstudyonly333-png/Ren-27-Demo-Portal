"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Download,
  MailCheck,
  MessageSquareWarning,
  RefreshCw,
  ScanLine,
  Users,
} from "lucide-react";
import { formatINR } from "@/lib/config";

interface OverviewData {
  totalStudents: number;
  pendingReview: number;
  ticketsSent: number;
  emailFailed: number;
  openQueries: number;
  enteredGate: number;
  queuedEmails: number;
  ticketPrice: number;
  emailMode: "mock" | "smtp";
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not load overview.");
        return;
      }
      setData(json as OverviewData);
    } catch {
      setError("Network error while loading overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cards = [
    {
      label: "Total Students",
      value: data?.totalStudents ?? 0,
      icon: Users,
      href: "/admin/students",
      color: "text-white",
    },
    {
      label: "Pending Review",
      value: data?.pendingReview ?? 0,
      icon: Clock,
      href: "/admin/pending",
      color: "text-sky-300",
    },
    {
      label: "Tickets Sent",
      value: data?.ticketsSent ?? 0,
      icon: MailCheck,
      href: "/admin/students?status=SENT",
      color: "text-emerald-300",
    },
    {
      label: "Email Failed",
      value: data?.emailFailed ?? 0,
      icon: AlertCircle,
      href: "/admin/students?status=EMAIL_FAILED",
      color: "text-rose-300",
    },
    {
      label: "Open Queries",
      value: data?.openQueries ?? 0,
      icon: MessageSquareWarning,
      href: "/admin/queries",
      color: "text-amber-300",
    },
    {
      label: "Entered Gate",
      value: data?.enteredGate ?? 0,
      icon: ScanLine,
      href: "/admin/students?entered=ENTERED",
      color: "text-emerald-300",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Super Admin Overview</h1>
          <p className="text-sm text-neutral-400">
            Pass price: {formatINR(data?.ticketPrice ?? 500)} · Email mode:{" "}
            <span className="font-semibold uppercase text-amber-300">
              {data?.emailMode ?? "mock"}
            </span>
            {data && data.queuedEmails > 0
              ? ` · ${data.queuedEmails} email(s) queued`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/admin/export"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
          >
            <Download className="h-3.5 w-3.5" />
            Backup Export (.xlsx)
          </a>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              className="card-dark group rounded-2xl p-5 transition hover:border-amber-400/40"
            >
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>{c.label}</span>
                <Icon className={`h-4 w-4 ${c.color}`} />
              </div>
              <p className={`mt-3 text-4xl font-extrabold ${c.color}`}>
                {loading && !data ? "—" : c.value}
              </p>
              <div className="mt-3 inline-flex items-center gap-1 text-xs text-neutral-400 group-hover:text-amber-300">
                Open <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link
          href="/admin/pending"
          className="card-dark rounded-2xl p-5 transition hover:border-amber-400/40"
        >
          <p className="font-semibold text-amber-300">Review & Approve</p>
          <p className="mt-1 text-xs text-neutral-400">
            Check teacher-wise cash tally, record cash handovers, and approve tickets.
          </p>
        </Link>
        <Link
          href="/admin/students"
          className="card-dark rounded-2xl p-5 transition hover:border-amber-400/40"
        >
          <p className="font-semibold text-amber-300">Edit & Resend Queue</p>
          <p className="mt-1 text-xs text-neutral-400">
            Fix failed emails (keeping the same QR token), retry failed, or revoke passes.
          </p>
        </Link>
        <Link
          href="/admin/import"
          className="card-dark rounded-2xl p-5 transition hover:border-amber-400/40"
        >
          <p className="font-semibold text-amber-300">Excel Import</p>
          <p className="mt-1 text-xs text-neutral-400">
            Preview duplicates and typos before saving valid new students.
          </p>
        </Link>
      </div>
    </div>
  );
}
