"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  MailWarning,
  MessageCircle,
  Search,
  Send,
} from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

interface TicketLookupResult {
  student_id: string;
  masked_name: string;
  branch: string;
  year: string;
  masked_email: string;
  masked_phone: string;
  status: string;
  status_label: string;
  color: "yellow" | "blue" | "green" | "red";
  message: string;
  check_spam_hint: boolean;
  entered_gate: boolean;
}

const COLOR_STYLES: Record<TicketLookupResult["color"], string> = {
  yellow: "border-amber-400/50 bg-amber-500/15 text-amber-100",
  blue: "border-sky-400/50 bg-sky-500/15 text-sky-100",
  green: "border-emerald-400/50 bg-emerald-500/15 text-emerald-100",
  red: "border-rose-400/50 bg-rose-500/15 text-rose-100",
};

export function CheckTicketClient() {
  const [mode, setMode] = useState<"email" | "phone">("email");
  const [rollNo, setRollNo] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TicketLookupResult | null>(null);

  // Report Issue form state
  const [issueForm, setIssueForm] = useState({
    student_id: "",
    name: "",
    branch: "CSE",
    year: "2nd Year",
    email: "",
    phone: "",
    message: "",
  });
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [issueStatus, setIssueStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/public/check-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: rollNo.trim().toUpperCase(),
          mode,
          email: mode === "email" ? email.trim() : undefined,
          phone: mode === "phone" ? phone.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not verify details.");
        return;
      }
      setResult(data as TicketLookupResult);
      setIssueForm((prev) => ({
        ...prev,
        student_id: (data as TicketLookupResult).student_id,
      }));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReportIssue(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingIssue(true);
    setIssueStatus(null);
    try {
      const res = await fetch("/api/public/report-issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(issueForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setIssueStatus({ type: "error", text: data.error || "Could not submit report." });
        return;
      }
      setIssueStatus({
        type: "success",
        text: data.message || "Query submitted! The technical team will review it.",
      });
      setIssueForm((prev) => ({ ...prev, message: "" }));
    } catch {
      setIssueStatus({ type: "error", text: "Network error submitting report." });
    } finally {
      setSubmittingIssue(false);
    }
  }

  const whatsappText = encodeURIComponent(
    result
      ? `Hi ${APP_CONFIG.eventName} Team, Roll No: ${result.student_id}, Status: ${result.status_label}. I need help with my ticket.`
      : `Hi ${APP_CONFIG.eventName} Team, Roll No: ${rollNo.trim().toUpperCase() || "N/A"}. I need help checking my ticket.`
  );
  const whatsappUrl = `https://wa.me/${APP_CONFIG.whatsappNumber}?text=${whatsappText}`;

  return (
    <div className="space-y-8">
      {/* Lookup card */}
      <section className="card-dark rounded-3xl p-6 shadow-2xl">
        <h1 className="text-2xl font-bold text-white">Check My Ticket</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Enter your Roll No. and college email. Stored email wrong? Switch to
          phone verification so you can still check and report it.
        </p>

        <div className="mt-4 inline-flex rounded-xl border border-white/10 bg-black/40 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("email");
              setError(null);
            }}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              mode === "email"
                ? "bg-amber-400 text-black"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            Roll No. + Email
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("phone");
              setError(null);
            }}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              mode === "phone"
                ? "bg-amber-400 text-black"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            Roll No. + Phone (Fallback)
          </button>
        </div>

        <form onSubmit={handleLookup} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-200">
              Roll No.
            </label>
            <input
              type="text"
              required
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value.toUpperCase())}
              placeholder="e.g. 25EJCCS001"
              autoCapitalize="characters"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
          </div>

          {mode === "email" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-200">
                College Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@jecrc.ac.in"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-200">
                Registered Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-gold inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {loading ? "Checking..." : "Check Status"}
          </button>
        </form>

        {/* Masked Result Card */}
        {result && (
          <div className={`mt-5 rounded-2xl border p-5 ${COLOR_STYLES[result.color]}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-lg font-extrabold">
                {result.student_id}
              </span>
              <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                {result.status_label}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed">{result.message}</p>
            {result.check_spam_hint && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-black/30 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                <MailWarning className="h-3.5 w-3.5" />
                Tip: Check your Spam / Junk / Promotions folder!
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-3 text-xs">
              <div>
                <span className="opacity-70">Name:</span>{" "}
                <strong>{result.masked_name}</strong>
              </div>
              <div>
                <span className="opacity-70">Branch / Year:</span>{" "}
                <strong>
                  {result.branch} · {result.year}
                </strong>
              </div>
              <div>
                <span className="opacity-70">Email:</span>{" "}
                <strong className="font-mono">{result.masked_email}</strong>
              </div>
              <div>
                <span className="opacity-70">Phone:</span>{" "}
                <strong className="font-mono">{result.masked_phone}</strong>
              </div>
            </div>
          </div>
        )}

        {/* WhatsApp Help Button */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25"
        >
          <MessageCircle className="h-4 w-4" />
          Need Help? Message Team on WhatsApp
        </a>
      </section>

      {/* Report Issue Form */}
      <section id="report-issue" className="card-dark rounded-3xl p-6 shadow-2xl">
        <h2 className="text-xl font-bold text-white">Report an Issue</h2>
        <p className="mt-1 text-xs text-neutral-400">
          Wrong email spelling, missing ticket, or payment question? Submitting this
          creates a query for the technical team — it never edits your record directly.
        </p>

        <form onSubmit={handleReportIssue} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={issueForm.student_id}
              onChange={(e) =>
                setIssueForm({ ...issueForm, student_id: e.target.value.toUpperCase() })
              }
              placeholder="Roll No. (optional)"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
            <input
              type="text"
              required
              value={issueForm.name}
              onChange={(e) => setIssueForm({ ...issueForm, name: e.target.value })}
              placeholder="Full Name *"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
            <input
              type="text"
              required
              value={issueForm.branch}
              onChange={(e) => setIssueForm({ ...issueForm, branch: e.target.value })}
              placeholder="Branch (e.g. CSE) *"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
            <select
              value={issueForm.year}
              onChange={(e) => setIssueForm({ ...issueForm, year: e.target.value })}
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
            >
              <option value="1st Year">1st Year</option>
              <option value="2nd Year">2nd Year</option>
              <option value="3rd Year">3rd Year</option>
              <option value="4th Year">4th Year</option>
            </select>
            <input
              type="email"
              required
              value={issueForm.email}
              onChange={(e) => setIssueForm({ ...issueForm, email: e.target.value })}
              placeholder="Correct Email Address *"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
            <input
              type="tel"
              value={issueForm.phone}
              onChange={(e) => setIssueForm({ ...issueForm, phone: e.target.value })}
              placeholder="Phone (optional)"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
          </div>
          <textarea
            rows={3}
            required
            value={issueForm.message}
            onChange={(e) => setIssueForm({ ...issueForm, message: e.target.value })}
            placeholder="Describe your issue (e.g., my email was entered with a typo)..."
            className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-amber-400"
          />

          {issueStatus && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                issueStatus.type === "success"
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-200"
              }`}
            >
              {issueStatus.type === "success" && (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{issueStatus.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submittingIssue}
            className="btn-gold inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
          >
            <Send className="h-4 w-4" />
            {submittingIssue ? "Submitting..." : "Submit Issue Report"}
          </button>
        </form>
      </section>
    </div>
  );
}
