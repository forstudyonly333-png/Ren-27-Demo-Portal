"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, Shield } from "lucide-react";
import { ROLE_LABELS, StaffRole } from "@/lib/constants";
import { APP_CONFIG } from "@/lib/config";

interface NavItem {
  href: string;
  label: string;
}

interface RoleNavProps {
  fullName: string;
  email: string;
  role: StaffRole;
  links?: NavItem[];
}

export function RoleNav({ fullName, email, role, links = [] }: RoleNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0b0f]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 border border-amber-400/30">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-amber-300">
              {APP_CONFIG.eventName}
            </p>
            <p className="text-xs text-neutral-400">{ROLE_LABELS[role]}</p>
          </div>
        </div>

        {links.length > 0 && (
          <nav className="flex flex-wrap items-center gap-1">
            {links.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                      : "text-neutral-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-xs font-medium text-neutral-100">{fullName}</p>
            <p className="text-[11px] text-neutral-400">{email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    </header>
  );
}
