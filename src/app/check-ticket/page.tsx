import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import { CheckTicketClient } from "@/components/CheckTicketClient";
import { HelpFab } from "@/components/HelpFab";

export default function CheckTicketPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(212,175,55,0.12),_transparent_50%)] px-4 pb-24 pt-10">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-amber-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {APP_CONFIG.eventName}
        </Link>
        <CheckTicketClient />
      </div>
      <HelpFab />
    </main>
  );
}
