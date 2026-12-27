"use client";

import Link from "next/link";
import { HelpCircle } from "lucide-react";

/** Floating "? Ticket Help / Query" button on public student pages. */
export function HelpFab() {
  return (
    <Link
      href="/check-ticket#report-issue"
      className="btn-gold fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-3 text-xs shadow-2xl sm:text-sm"
    >
      <HelpCircle className="h-4 w-4" />
      ? Ticket Help / Query
    </Link>
  );
}
