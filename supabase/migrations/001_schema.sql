-- ==============================================================================
-- Renaissance '27 — Migration 001: Database Schema & Integrity Triggers
-- Paste this into Supabase Dashboard -> SQL Editor (run 001, then 002, then 003)
-- ==============================================================================

-- Needed for gen_random_uuid() and gen_random_bytes() (secure QR tokens)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. staff — One account holds exactly ONE role.
-- Links 1:1 with Supabase Auth (auth.users).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id),
  full_name  TEXT NOT NULL CHECK (btrim(full_name) <> ''),
  email      TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
  role       TEXT NOT NULL CHECK (role IN ('admin', 'superadmin', 'appadmin')),
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.staff IS 'Staff accounts. Role meanings: admin = teacher, superadmin = technical admin, appadmin = gate volunteer.';

-- ------------------------------------------------------------------------------
-- 2. students — Single identity is student_id (trimmed, uppercase Roll No.).
-- Ticket status is kept strictly SEPARATE from gate entry (scanned_at/by).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
  student_id     TEXT PRIMARY KEY
                 CHECK (student_id = upper(btrim(student_id)) AND student_id <> ''),
  name           TEXT NOT NULL CHECK (btrim(name) <> ''),
  branch         TEXT NOT NULL CHECK (btrim(branch) <> ''),
  year           TEXT NOT NULL CHECK (btrim(year) <> ''),
  phone          TEXT NOT NULL CHECK (btrim(phone) <> ''),
  email          TEXT NOT NULL CHECK (email = lower(btrim(email)) AND email <> ''),

  -- Ticket lifecycle state (separate from gate entry)
  status         TEXT NOT NULL DEFAULT 'CASH_PENDING'
                 CHECK (status IN (
                   'CASH_PENDING',
                   'PENDING_REVIEW',
                   'APPROVED',
                   'SENT',
                   'EMAIL_FAILED',
                   'REVOKED'
                 )),

  -- Long random token generated once at approval. QR contains ONLY this value.
  qr_id          TEXT UNIQUE,

  -- Cash marking (by teacher / role: admin)
  marked_by      UUID REFERENCES public.staff(user_id),
  marked_at      TIMESTAMPTZ,

  -- Approval (by superadmin)
  approved_by    UUID REFERENCES public.staff(user_id),
  approved_at    TIMESTAMPTZ,

  -- Gate entry (by gate volunteer / role: appadmin) — SEPARATE from ticket status
  scanned_at     TIMESTAMPTZ,
  scanned_by     UUID REFERENCES public.staff(user_id),

  -- Email tracking & revoke info
  email_error    TEXT,
  email_sent_at  TIMESTAMPTZ,
  revoked_reason TEXT,

  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_students_status    ON public.students(status);
CREATE INDEX IF NOT EXISTS idx_students_marked_by ON public.students(marked_by);
CREATE INDEX IF NOT EXISTS idx_students_email     ON public.students(lower(email));

-- ------------------------------------------------------------------------------
-- 3. cash_handovers — Tracks physical cash teachers hand over to super admins.
-- Amount is stored in whole INR rupees (no floating-point rounding bugs).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cash_handovers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id  UUID NOT NULL REFERENCES public.staff(user_id),
  amount      INTEGER NOT NULL CHECK (amount > 0),
  received_by UUID NOT NULL REFERENCES public.staff(user_id),
  note        TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_handovers_teacher ON public.cash_handovers(teacher_id);

-- ------------------------------------------------------------------------------
-- 4. queries — Issues reported by students (public) or teachers (flagged).
-- Queries NEVER directly edit student records.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.queries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source          TEXT NOT NULL CHECK (source IN ('STUDENT', 'TEACHER')),
  student_id      TEXT CHECK (student_id IS NULL OR (student_id = upper(btrim(student_id)) AND student_id <> '')),
  reporter_name   TEXT,
  reporter_branch TEXT,
  reporter_year   TEXT,
  reporter_email  TEXT,
  reporter_phone  TEXT,
  created_by      UUID REFERENCES public.staff(user_id),
  message         TEXT NOT NULL CHECK (btrim(message) <> ''),
  status          TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')),
  resolved_by     UUID REFERENCES public.staff(user_id),
  resolved_at     TIMESTAMPTZ,
  resolution_note TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_queries_status_created ON public.queries(status, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. audit_log — Append-only record of every change (who, when, action, old, new).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
  id           BIGSERIAL PRIMARY KEY,
  actor_id     UUID,
  actor_email  TEXT,
  actor_role   TEXT,
  action       TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id    TEXT NOT NULL,
  old_value    JSONB,
  new_value    JSONB,
  reason       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_target  ON public.audit_log(target_table, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log(created_at DESC);

-- ------------------------------------------------------------------------------
-- 6. email_jobs — Small queue to respect SMTP limits & prevent duplicate sends.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    TEXT NOT NULL REFERENCES public.students(student_id),
  to_email      TEXT NOT NULL CHECK (to_email = lower(btrim(to_email)) AND to_email <> ''),
  status        TEXT NOT NULL DEFAULT 'QUEUED'
                CHECK (status IN ('QUEUED', 'PROCESSING', 'SENT', 'FAILED')),
  attempts      INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts  INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
  last_error    TEXT,
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Guarantees at most ONE active (QUEUED or PROCESSING) job per student at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_jobs_one_active_per_student
  ON public.email_jobs(student_id)
  WHERE status IN ('QUEUED', 'PROCESSING');

CREATE INDEX IF NOT EXISTS idx_email_jobs_pending
  ON public.email_jobs(status, next_retry_at);

-- ==============================================================================
-- Safety Triggers (No-Delete + Append-Only Audit + Immutable qr_id / student_id)
-- ==============================================================================

-- Block DELETE on all operational tables
CREATE OR REPLACE FUNCTION public.prevent_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'DELETE is forbidden on table %. Corrections must be edits or status changes.', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_no_delete_staff ON public.staff;
CREATE TRIGGER trg_no_delete_staff
  BEFORE DELETE ON public.staff
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete();

DROP TRIGGER IF EXISTS trg_no_delete_students ON public.students;
CREATE TRIGGER trg_no_delete_students
  BEFORE DELETE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete();

DROP TRIGGER IF EXISTS trg_no_delete_cash_handovers ON public.cash_handovers;
CREATE TRIGGER trg_no_delete_cash_handovers
  BEFORE DELETE ON public.cash_handovers
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete();

DROP TRIGGER IF EXISTS trg_no_delete_queries ON public.queries;
CREATE TRIGGER trg_no_delete_queries
  BEFORE DELETE ON public.queries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete();

DROP TRIGGER IF EXISTS trg_no_delete_email_jobs ON public.email_jobs;
CREATE TRIGGER trg_no_delete_email_jobs
  BEFORE DELETE ON public.email_jobs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete();

-- Block BOTH UPDATE and DELETE on audit_log (strictly append-only)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only. % operations are forbidden.', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_audit_log ON public.audit_log;
CREATE TRIGGER trg_immutable_audit_log
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_immutable_audit_log_stmt ON public.audit_log;
CREATE TRIGGER trg_immutable_audit_log_stmt
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Enforce student invariants even if written via service role
CREATE OR REPLACE FUNCTION public.enforce_student_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Always normalize Roll No. (uppercase, trimmed) and email (lowercase, trimmed)
  NEW.student_id := upper(btrim(NEW.student_id));
  NEW.email      := lower(btrim(NEW.email));
  NEW.name       := btrim(NEW.name);
  NEW.branch     := btrim(NEW.branch);
  NEW.year       := btrim(NEW.year);
  NEW.phone      := btrim(NEW.phone);

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();

    -- Primary identity can never change
    IF NEW.student_id IS DISTINCT FROM OLD.student_id THEN
      RAISE EXCEPTION 'student_id cannot be changed once created.';
    END IF;

    -- qr_id can never be changed or cleared once assigned (Edit & Resend keeps same qr_id)
    IF OLD.qr_id IS NOT NULL AND NEW.qr_id IS DISTINCT FROM OLD.qr_id THEN
      RAISE EXCEPTION 'qr_id is immutable once generated.';
    END IF;

    -- First gate scan timestamp cannot be overwritten
    IF OLD.scanned_at IS NOT NULL AND NEW.scanned_at IS DISTINCT FROM OLD.scanned_at THEN
      RAISE EXCEPTION 'scanned_at cannot be overwritten once recorded.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_student_invariants ON public.students;
CREATE TRIGGER trg_student_invariants
  BEFORE INSERT OR UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.enforce_student_invariants();

-- Normalize staff email on write
CREATE OR REPLACE FUNCTION public.normalize_staff_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.email := lower(btrim(NEW.email));
  NEW.full_name := btrim(NEW.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_staff_email ON public.staff;
CREATE TRIGGER trg_normalize_staff_email
  BEFORE INSERT OR UPDATE ON public.staff
  FOR EACH ROW EXECUTE FUNCTION public.normalize_staff_email();

-- Auto-update updated_at on email_jobs
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_email_jobs_updated_at ON public.email_jobs;
CREATE TRIGGER trg_email_jobs_updated_at
  BEFORE UPDATE ON public.email_jobs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
