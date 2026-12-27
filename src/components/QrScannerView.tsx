"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

interface QrScannerViewProps {
  active: boolean;
  onScan: (decodedText: string) => void;
  onError?: (message: string) => void;
}

/**
 * Thin mobile-first wrapper around `html5-qrcode`.
 * Dynamically imported inside useEffect so it never runs during SSR.
 */
export function QrScannerView({ active, onScan, onError }: QrScannerViewProps) {
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (!active) return;
      setCameraError(null);
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;

        const instance = new Html5Qrcode("renaissance-qr-reader");
        scannerRef.current = instance;

        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText: string) => {
            const now = Date.now();
            // Debounce identical frames for 2.5 seconds so one scan fires once
            if (
              decodedText === lastScanRef.current.text &&
              now - lastScanRef.current.at < 2500
            ) {
              return;
            }
            lastScanRef.current = { text: decodedText, at: now };
            onScanRef.current(decodedText);
          },
          () => {
            // Frame decode misses are normal while pointing the camera — ignore silently
          }
        );

        if (!cancelled) setCameraRunning(true);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Camera access denied or unavailable. HTTPS is required on phones.";
        if (!cancelled) {
          setCameraError(msg);
          setCameraRunning(false);
          onError?.(msg);
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        inst
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              inst.clear();
            } catch {
              // ignore cleanup errors
            }
          });
      }
      setCameraRunning(false);
    };
  }, [active, onError]);

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-2xl border border-amber-400/30 bg-black min-h-[260px]">
        <div id="renaissance-qr-reader" className="w-full" />
        {!cameraRunning && !cameraError && active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-neutral-400">
            <Camera className="h-6 w-6 text-amber-300" />
            Starting rear camera...
          </div>
        )}
        {!active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-xs text-neutral-400">
            <CameraOff className="h-6 w-6 text-neutral-500" />
            Camera paused while showing result
          </div>
        )}
      </div>
      {cameraError && (
        <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Camera unavailable: {cameraError} Use Roll No. fallback below.
        </p>
      )}
    </div>
  );
}
