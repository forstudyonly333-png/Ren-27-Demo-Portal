import Link from "next/link";
import { CalendarDays, MapPin, ShieldCheck, Sparkles, Ticket } from "lucide-react";
import { APP_CONFIG, formatINR } from "@/lib/config";
import { Countdown } from "@/components/Countdown";
import { HelpFab } from "@/components/HelpFab";

export default function HomePage() {
  const eventDateFormatted = new Date(APP_CONFIG.eventDateIso).toLocaleString(
    "en-IN",
    {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }
  );

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(212,175,55,0.16),_transparent_55%)] px-4 pb-24 pt-12">
      <div className="mx-auto max-w-4xl">
        {/* Top bar */}
        <header className="mb-12 flex items-center justify-between">
          <div className="text-sm font-bold tracking-widest uppercase text-amber-300">
            {APP_CONFIG.collegeName}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/check-ticket"
              className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
            >
              Check My Ticket
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:bg-white/10"
            >
              Staff Login
            </Link>
          </div>
        </header>

        {/* Hero */}
        <section className="text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Official Cash Verification & Entry Pass
          </div>

          <h1 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent sm:text-7xl">
            {APP_CONFIG.eventName}
          </h1>

          <p className="mx-auto mt-4 max-w-xl text-base text-neutral-300 sm:text-lg">
            {APP_CONFIG.passDetails}
          </p>

          <div className="mx-auto mt-8 max-w-lg">
            <Countdown targetIso={APP_CONFIG.eventDateIso} />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/check-ticket"
              className="btn-gold inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-sm shadow-lg"
            >
              <Ticket className="h-4 w-4" />
              Check My Ticket Status
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/15 px-6 py-3.5 text-sm font-semibold text-neutral-200 hover:bg-white/10"
            >
              <ShieldCheck className="h-4 w-4" />
              Faculty / Gate Login
            </Link>
          </div>
        </section>

        {/* Pass & event details */}
        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          <div className="card-dark rounded-2xl p-5">
            <Ticket className="h-5 w-5 text-amber-300" />
            <p className="mt-3 text-xs uppercase tracking-wider text-neutral-400">
              {APP_CONFIG.passTitle}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-300">
              {formatINR(APP_CONFIG.ticketPrice)}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Pay cash only at your assigned faculty desk.
            </p>
          </div>

          <div className="card-dark rounded-2xl p-5">
            <CalendarDays className="h-5 w-5 text-amber-300" />
            <p className="mt-3 text-xs uppercase tracking-wider text-neutral-400">
              Event Date
            </p>
            <p className="mt-1 text-base font-bold text-white">
              {eventDateFormatted}
            </p>
            <p className="mt-1 text-xs text-neutral-400">IST (local campus time)</p>
          </div>

          <div className="card-dark rounded-2xl p-5">
            <MapPin className="h-5 w-5 text-amber-300" />
            <p className="mt-3 text-xs uppercase tracking-wider text-neutral-400">
              Venue & ID Rule
            </p>
            <p className="mt-1 text-base font-bold text-white">{APP_CONFIG.venue}</p>
            <p className="mt-1 text-xs text-neutral-400">
              Physical JECRC ID card is mandatory at entry.
            </p>
          </div>
        </section>

        {/* Color key */}
        <section className="card-dark mt-6 rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            What Your Status Colour Means
          </p>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-amber-200">
              <strong>Yellow:</strong> Cash pending
            </div>
            <div className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-sky-200">
              <strong>Blue:</strong> Pending review / sending
            </div>
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-emerald-200">
              <strong>Green:</strong> Ticket sent (check spam!)
            </div>
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-rose-200">
              <strong>Red:</strong> Email failed — report issue
            </div>
          </div>
        </section>
      </div>

      <HelpFab />
    </main>
  );
}
