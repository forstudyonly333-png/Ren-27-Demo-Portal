# Renaissance '27 — Cash Verification & Ticket Control System

A security-first Next.js + Supabase web system for **JECRC Renaissance '27** covering student status lookup, faculty cash verification (maker-checker), technical admin approval & QR ticketing, mobile-first gate entry scanning, Excel import validation, and append-only auditing.

---

## Core Rules Enforced
1. **Single Identity:** `student_id` (Roll No.) is unique, trimmed, uppercase (`CHECK` constraint + DB trigger + server helper). Never matched by name.
2. **Maker-Checker (Strict 1 Account = 1 Role):**
   - `admin` (Teacher): marks cash received (`mark_cash_received`), views own tally, flags queries. **Cannot** approve, revert, send emails, or export.
   - `superadmin` (Tech Team): reviews, records cash handovers, approves & sends tickets, edits & resends (keeping same `qr_id`), revokes, imports Excel, resolves queries, views audit log, exports backup. **Cannot** mark cash or scan gate.
   - `appadmin` (Gate Volunteer): scans QR / manual Roll No. (`scan_ticket`). **Cannot** bulk-read students, mark cash, or approve.
3. **No Delete:** No delete buttons, no delete API routes, `REVOKE DELETE`, and Postgres `BEFORE DELETE` triggers on all operational tables.
4. **Append-Only Audit Log:** Every mutation records who, when, action, old value, new value, and reason. `BEFORE UPDATE OR DELETE OR TRUNCATE` trigger blocks tampering even on an empty table.
5. **Zero Personal Data in QR:** QR codes encode **only** the random 48-char hex `qr_id`.
6. **Public Privacy:** `anon` has **zero** access to every Supabase table. `/api/public/check-ticket` is rate-limited, returns only masked fields (never `qr_id`), and returns the exact same error message on any mismatch.

---

## Local Setup

1. **Install dependencies** (use `npm.cmd` on Windows PowerShell if `npm.ps1` is blocked):
   ```powershell
   cd D:\renaissance-27
   npm.cmd install
   ```

2. **Environment variables:**
   Copy `.env.example` to `.env.local` (never commit `.env.local`).
   Fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(secret, server-only — required for `seed.ts`, public student lookup, public Report Issue, and email queue)*

   > **Note for this workspace:** Supabase project `renaissance-27` (`rlxzvdocdwezktskwyyn`, `ap-south-1`) is already created, migrations `001`–`005` are applied, 40 fake students are seeded, and `.env.local` already has your URL and anon key. You only need to paste `SUPABASE_SERVICE_ROLE_KEY` from [Supabase API Keys](https://supabase.com/dashboard/project/rlxzvdocdwezktskwyyn/settings/api-keys).

3. **Run database migrations (for a fresh Supabase project):**
   Run in order in Supabase SQL Editor:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_rls.sql`
   - `supabase/migrations/003_rpcs.sql`
   - `supabase/migrations/004_fk_indexes.sql`
   - `supabase/migrations/005_audit_stmt_guard.sql` *(already appended into `001_schema.sql`)*

4. **Seed fake staff accounts & 40 fake students:**
   ```powershell
   npm.cmd run seed
   ```
   Default dev accounts created from `.env.example` / `.env.local`:
   - `admin@ren27.test` / `admin123` (`superadmin`)
   - `teacher1@ren27.test` / `teach123` (`admin`)
   - `teacher2@ren27.test` / `teach123` (`admin`)
   - `gate@ren27.test` / `gate123` (`appadmin`)

5. **Run dev server:**
   ```powershell
   npm.cmd run dev
   ```
   Open `http://localhost:3000`.

---

## Email Modes (`mock` vs `smtp`)
- **`EMAIL_MODE=mock` (default in dev):** Logs ticket sends in the server terminal without sending real emails. Any recipient email matching `MOCK_FAIL_EMAIL_PATTERNS` (`fail,bounce,@invalid`) triggers a simulated failure so you can demo **Edit & Resend** predictably. Seed students #5 and #18 contain `.fail.` for this exact purpose.
- **`EMAIL_MODE=smtp` (production):** Uses Nodemailer with `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` (use an App Password for Gmail), and `SMTP_FROM`.
- **Rate-limit safety:** `/api/admin/email-queue/run` sends in small batches (`EMAIL_BATCH_SIZE=5`, `EMAIL_DELAY_MS=1500`, `EMAIL_MAX_RETRIES=3`), safe for Vercel serverless timeouts.
- Remember: `SENT` means the mail server accepted the message, not guaranteed inbox delivery. Super admins can mark a bounced/unreceived ticket as `EMAIL_FAILED`.

---

## Running Tests & Verification
```powershell
npm.cmd test          # Vitest suite (validators, masking, error mapper, rate limit, RBAC, atomic invariants)
npm.cmd run typecheck # Strict TypeScript check
npm.cmd run build     # Production Next.js build
```

> **Note:** Unit tests cover route-level RBAC, Edit & Resend QR immutability, Excel duplicate/typo validation, masking, rate limiting, and plain-English SMTP error mapping. Live database RLS and no-delete checks were verified via Supabase SQL. For true multi-connection Postgres concurrency testing, run two simultaneous requests against live Supabase after pasting `SUPABASE_SERVICE_ROLE_KEY` and running `npm.cmd run seed`.

---

## Deploying to Vercel (Required for Phone Camera!)
1. Push `renaissance-27` to a **private** Git repository (confirm `.env.local` is ignored).
2. Import into Vercel.
3. Add **all** variables from `.env.example` in Vercel → Project Settings → Environment Variables.
4. Set `EMAIL_MODE=smtp` with real SMTP credentials when ready for live tickets.
5. Deploy — Vercel provides **HTTPS**, which mobile browsers require to open the rear camera for `html5-qrcode`.

---

## Demo Script Walkthrough
1. **Import a bad Excel file:** Log in as `superadmin` → `/admin/import` → click **Download Sample Bad Excel** → upload & preview → confirm it catches duplicate in file, duplicate in DB (`25EJCCS001`), `@gamil.com` typo, missing phone, and bad email → import valid rows only.
2. **Teacher marks cash:** Log in as `teacher1` → `/teacher` → search `25EJCCS001` and `25EJCCS005` (a `.fail.` email) → click **Mark Cash Received** + confirm.
3. **Super Admin checks tally & approves:** Log in as `superadmin` → `/admin/pending` → record ₹1,000 cash handover for `teacher1` → select both students → **Approve & Send**. Notice `25EJCCS001` becomes `SENT` and `25EJCCS005` becomes `EMAIL_FAILED` in mock mode!
4. **Fix failed email with Edit & Resend:** Go to `/admin/students` → click **Edit & Resend** on `25EJCCS005` → fix email (remove `.fail.`) → save & resend → status becomes `SENT` with the **same `qr_id`**.
5. **Student checks status:** Open `/check-ticket` (no login) → enter `25EJCCS001` + email → verify green card with "check spam" hint + masked details + WhatsApp button. Try wrong email → verify generic error. Try phone fallback!
6. **Gate scan twice:** Log in as `gate` → `/gate` → enter `25EJCCS001` in Roll No. fallback (or scan its QR) → **GREEN "Allow Entry"** → check again → **RED "Already Scanned"** showing the first scan timestamp!

---

## Event-Day Checklist
- [ ] Switch `EMAIL_MODE=smtp` and send 2 real test tickets (check Gmail Spam/Promotions too).
- [ ] Change all seeded staff passwords and delete/deactivate any test accounts.
- [ ] Confirm `NEXT_PUBLIC_EVENT_DATE`, `NEXT_PUBLIC_TICKET_PRICE`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, and `NEXT_PUBLIC_GOOGLE_FORM_AUDIT_URL`.
- [ ] Test gate phone camera over **HTTPS** on mobile data (campus Wi-Fi may drop).
- [ ] Remind gate volunteers: check **physical JECRC ID card** on every GREEN screen; **never** admit on offline/"Not verified".
- [ ] Download a **Backup Export (`.xlsx`)** from `/admin` every 2 hours during peak cash collection and before gates open. *(Raw `qr_id` tokens are intentionally omitted from exports to prevent accidental pass leaks; take a full encrypted DB backup from Supabase Dashboard if needed.)*
- [ ] For multi-instance high traffic on Vercel, swap the in-memory rate limiter in `src/lib/rate-limit.ts` for Upstash Redis or a Postgres counter table.

---

## What is Currently Mocked / Unfinished
- **Email delivery:** Defaults to `EMAIL_MODE=mock` (no live SMTP credentials configured yet).
- **Rate limiter storage:** In-memory sliding window (`src/lib/rate-limit.ts`) — sufficient for single-instance/demo, recommended to upgrade to Redis/DB table for large multi-instance traffic.
- **Staff Auth seeding:** Needs your `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` before running `npm.cmd run seed` to create the 4 login accounts in Supabase Auth.
