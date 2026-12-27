"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  WifiOff,
  XCircle,
} from "lucide-react";
import { QrScannerView } from "./QrScannerView";

interface ScanResult {
  result: "ALLOW" | "ALREADY_SCANNED" | "INVALID" | "UNPAID" | "REVOKED" | "NOT_VERIFIED";
  color: "GREEN" | "RED" | "ORANGE" | "OFFLINE";
  message: string;
  scanned_at?: string | null;
  student?: {
    student_id: string;
    name: string;
    branch?: string;
    year?: string;
    phone?: string;
    status?: string;
    scanned_at?: string | null;
    revoked_reason?: string | null;
  };
}

function playFeedbackTone(color: ScanResult["color"]) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    osc.type = color === "GREEN" ? "sine" : "sawtooth";
    osc.frequency.value = color === "GREEN" ? 880 : color === "RED" ? 220 : 330;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (color === "GREEN" ? 0.14 : 0.28));
  } catch {
    // Audio unavailable — ignore
  }
  try {
    if (navigator.vibrate) {
      navigator.vibrate(color === "GREEN" ? 80 : [150, 80, 150]);
    }
  } catch {
    // Vibration unavailable — ignore
  }
}

export function GateScannerClient() {
  const [online, setOnline] = useState(true);
  const [checking, setChecking] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [manualRoll, setManualRoll] = useState("");
  const [cameraEnabled, setCameraEnabled] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const verifyTicket = useCallback(
    async (payload: { qr_id?: string; student_id?: string }) => {
      // NEVER show green when offline or unreachable!
      if (!navigator.onLine) {
        const offlineRes: ScanResult = {
          result: "NOT_VERIFIED",
          color: "OFFLINE",
          message: "Not verified — No internet connection. Do NOT allow entry on offline screen.",
        };
        setScanResult(offlineRes);
        playFeedbackTone("OFFLINE");
        return;
      }

      setChecking(true);
      try {
        const res = await fetch("/api/gate/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok) {
          const errRes: ScanResult = {
            result: "NOT_VERIFIED",
            color: "OFFLINE",
            message: data.error || "Not verified — server could not confirm this ticket.",
          };
          setScanResult(errRes);
          playFeedbackTone("OFFLINE");
          return;
        }

        const typed = data as ScanResult;
        setScanResult(typed);
        playFeedbackTone(typed.color);
      } catch {
        const netRes: ScanResult = {
          result: "NOT_VERIFIED",
          color: "OFFLINE",
          message: "Not verified — network request failed. Never assume valid without server check.",
        };
        setScanResult(netRes);
        playFeedbackTone("OFFLINE");
      } finally {
        setChecking(false);
      }
    },
    []
  );

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = manualRoll.trim().toUpperCase();
    if (!cleaned) return;
    verifyTicket({ student_id: cleaned });
  }

  function resetForNextScan() {
    setScanResult(null);
    setManualRoll("");
  }

  const cardStyles =
    scanResult?.color === "GREEN"
      ? "border-emerald-400 bg-emerald-600/25 text-emerald-50"
      : scanResult?.color === "RED"
        ? "border-rose-400 bg-rose-600/30 text-rose-50"
        : scanResult?.color === "ORANGE"
          ? "border-orange-400 bg-orange-600/25 text-orange-50"
          : "border-neutral-400 bg-neutral-700/40 text-neutral-100";

  return (
    <div className="space-y-4">
      {!online && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-500/20 px-4 py-3 text-sm font-semibold text-rose-100">
          <WifiOff className="h-5 w-5 shrink-0" />
          Offline — Not verified. Connect to mobile data/Wi-Fi before admitting students.
        </div>
      )}

      {/* Full-visibility result card */}
      {scanResult ? (
        <div className={`rounded-3xl border-2 p-6 text-center shadow-2xl ${cardStyles}`}>
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-black/30">
            {scanResult.color === "GREEN" ? (
              <CheckCircle2 className="h-10 w-10 text-emerald-300" />
            ) : scanResult.color === "RED" ? (
              <XCircle className="h-10 w-10 text-rose-300" />
            ) : scanResult.color === "ORANGE" ? (
              <AlertTriangle className="h-10 w-10 text-orange-300" />
            ) : (
              <WifiOff className="h-10 w-10 text-neutral-200" />
            )}
          </div>

          <h2 className="text-3xl font-black uppercase tracking-wide">
            {scanResult.color === "GREEN"
              ? "Allow Entry"
              : scanResult.color === "RED"
                ? "Already Scanned"
                : scanResult.color === "ORANGE"
                  ? scanResult.result === "REVOKED"
                    ? "Revoked"
                    : scanResult.result === "UNPAID"
                      ? "Unpaid"
                      : "Invalid"
                  : "Not Verified"}
          </h2>

          <p className="mt-1.5 text-sm font-medium opacity-90">
            {scanResult.message}
          </p>

          {scanResult.student && (
            <div className="mt-5 space-y-1.5 rounded-2xl bg-black/40 p-4 text-left">
              <p className="font-mono text-3xl font-extrabold tracking-wider text-amber-300">
                {scanResult.student.student_id}
              </p>
              <p className="text-xl font-bold text-white">
                {scanResult.student.name}
              </p>
              {(scanResult.student.branch || scanResult.student.year) && (
                <p className="text-sm text-neutral-200">
                  {scanResult.student.branch} · {scanResult.student.year}
                </p>
              )}
              {scanResult.student.phone && (
                <p className="font-mono text-sm text-neutral-300">
                  Phone: {scanResult.student.phone}
                </p>
              )}
              {scanResult.color === "GREEN" && (
                <p className="pt-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Check physical JECRC ID card before letting in!
                </p>
              )}
              {scanResult.color === "RED" && (scanResult.scanned_at || scanResult.student.scanned_at) && (
                <p className="pt-2 text-sm font-bold text-rose-200">
                  First scanned:{" "}
                  {new Date(
                    (scanResult.scanned_at || scanResult.student.scanned_at) as string
                  ).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </p>
              )}
              {scanResult.student.status === "EMAIL_FAILED" && scanResult.color === "GREEN" && (
                <p className="pt-1 text-xs text-amber-200">
                  Note: Payment valid & approved (email delivery had failed).
                </p>
              )}
              {scanResult.student.revoked_reason && (
                <p className="pt-1 text-xs text-orange-200">
                  Reason: {scanResult.student.revoked_reason}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={resetForNextScan}
            className="btn-gold mt-6 w-full rounded-2xl py-3.5 text-base"
          >
            Scan Next Student
          </button>
        </div>
      ) : (
        <div className="card-dark space-y-4 rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-white">Gate QR Scanner</h1>
            <button
              type="button"
              onClick={() => setCameraEnabled((v) => !v)}
              className="rounded-xl border border-white/15 px-3 py-1 text-xs font-semibold text-neutral-200"
            >
              {cameraEnabled ? "Pause Camera" : "Start Camera"}
            </button>
          </div>

          <QrScannerView
            active={cameraEnabled && !checking && !scanResult}
            onScan={(token) => verifyTicket({ qr_id: token })}
          />

          {checking && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-400/15 py-2.5 text-sm font-semibold text-amber-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking server atomically...
            </div>
          )}
        </div>
      )}

      {/* Manual Roll No. fallback (uses the exact same atomic check!) */}
      <section className="card-dark rounded-3xl p-4">
        <h2 className="text-sm font-bold text-white">
          Dead Phone / Unreadable QR Fallback
        </h2>
        <p className="mt-0.5 text-xs text-neutral-400">
          Enter Roll No. to run the exact same atomic one-time entry check.
        </p>
        <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={manualRoll}
              onChange={(e) => setManualRoll(e.target.value.toUpperCase())}
              placeholder="e.g. 25EJCCS001"
              autoCapitalize="characters"
              className="w-full rounded-xl border border-white/15 bg-black/40 py-2.5 pl-9 pr-3 font-mono text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={checking || !manualRoll.trim()}
            className="btn-gold rounded-xl px-4 py-2.5 text-sm"
          >
            Check
          </button>
        </form>
      </section>
    </div>
  );
}
