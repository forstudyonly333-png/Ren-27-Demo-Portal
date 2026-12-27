import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP_CONFIG.eventName} — Cash Verification & Ticket Control`,
  description: `${APP_CONFIG.collegeName} ${APP_CONFIG.eventName} pass verification, approval, and gate entry system.`,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-amber-400/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
