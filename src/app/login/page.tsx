import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, ShieldCheck } from "lucide-react";
import { getCurrentStaff } from "@/lib/auth";
import { APP_CONFIG, isSupabaseConfigured } from "@/lib/config";
import { ROLE_HOME_PATHS } from "@/lib/constants";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const supabaseReady = isSupabaseConfigured();

  // If already logged in with an active staff role, send straight to their dashboard
  if (supabaseReady) {
    const session = await getCurrentStaff();
    if (session) {
      redirect(ROLE_HOME_PATHS[session.staff.role]);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-amber-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {APP_CONFIG.eventName}
        </Link>

        <div className="card-dark rounded-2xl p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/15 text-amber-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Staff Sign In</h1>
              <p className="text-xs text-neutral-400">
                Teachers, Super Admins & Gate Volunteers
              </p>
            </div>
          </div>

          {!supabaseReady && (
            <div className="mb-5 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Supabase Setup Needed
              </div>
              <p className="leading-relaxed text-amber-100/85">
                Copy <code className="rounded bg-black/40 px-1">.env.example</code>{" "}
                to <code className="rounded bg-black/40 px-1">.env.local</code>,
                paste your Supabase URL and keys, run migrations{" "}
                <code className="rounded bg-black/40 px-1">001</code>,{" "}
                <code className="rounded bg-black/40 px-1">002</code>, and{" "}
                <code className="rounded bg-black/40 px-1">003</code> in the SQL
                Editor, then run{" "}
                <code className="rounded bg-black/40 px-1">npm.cmd run seed</code>.
              </p>
            </div>
          )}

          <LoginForm supabaseReady={supabaseReady} />

          <div className="mt-6 border-t border-white/10 pt-4 text-xs text-neutral-400">
            <p className="font-semibold text-neutral-300">One account = one role:</p>
            <ul className="mt-1.5 space-y-1">
              <li>• <span className="text-neutral-200">admin</span> → Teacher Portal (<code className="text-amber-300">/teacher</code>)</li>
              <li>• <span className="text-neutral-200">superadmin</span> → Admin Console (<code className="text-amber-300">/admin</code>)</li>
              <li>• <span className="text-neutral-200">appadmin</span> → Gate Scanner (<code className="text-amber-300">/gate</code>)</li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}
