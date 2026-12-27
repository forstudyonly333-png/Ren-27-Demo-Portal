"use client";

import { useEffect, useState } from "react";

interface CountdownProps {
  targetIso: string;
}

function getTimeLeft(targetMs: number) {
  const diff = Math.max(0, targetMs - Date.now());
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    done: diff === 0,
  };
}

export function Countdown({ targetIso }: CountdownProps) {
  const targetMs = new Date(targetIso).getTime();
  const [left, setLeft] = useState<ReturnType<typeof getTimeLeft> | null>(null);

  useEffect(() => {
    setLeft(getTimeLeft(targetMs));
    const id = window.setInterval(() => setLeft(getTimeLeft(targetMs)), 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  const boxes = [
    { label: "Days", value: left?.days ?? "--" },
    { label: "Hours", value: left?.hours ?? "--" },
    { label: "Mins", value: left?.minutes ?? "--" },
    { label: "Secs", value: left?.seconds ?? "--" },
  ];

  return (
    <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
      {boxes.map((b) => (
        <div
          key={b.label}
          className="rounded-2xl border border-amber-400/30 bg-black/50 px-3 py-3 text-center backdrop-blur"
        >
          <p className="font-mono text-2xl font-extrabold text-amber-300 sm:text-3xl">
            {String(b.value).padStart(2, "0")}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-neutral-400">
            {b.label}
          </p>
        </div>
      ))}
    </div>
  );
}
