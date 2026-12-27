-- ==============================================================================
-- Renaissance '27 — Migration 002: Row Level Security (RLS) & Permissions
-- Run AFTER 001_schema.sql
-- ==============================================================================

-- Enable RLS on EVERY table
ALTER TABLE public.staff          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queries        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_jobs     ENABLE ROW LEVEL SECURITY;

-- Helper: returns the logged-in staff member's active role (or NULL if none).
-- SECURITY DEFINER avoids infinite recursion when staff policies call it.
CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.staff
  WHERE user_id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_staff_role() TO authenticated;

-- ------------------------------------------------------------------------------
-- Strip ALL direct permissions from anon & authenticated.
-- Mutations happen ONLY through SECURITY DEFINER RPCs or guarded server routes.
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.staff          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.students       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.cash_handovers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.queries        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.audit_log      FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.email_jobs     FROM PUBLIC, anon, authenticated;

-- Grant READ-ONLY (SELECT) to authenticated; RLS policies filter rows per role.
-- Notice: `anon` gets ZERO table access. Public student lookup uses a rate-limited
-- server API route that returns ONLY masked fields and a uniform error message.
GRANT SELECT ON TABLE public.staff          TO authenticated;
GRANT SELECT ON TABLE public.students       TO authenticated;
GRANT SELECT ON TABLE public.cash_handovers TO authenticated;
GRANT SELECT ON TABLE public.queries        TO authenticated;
GRANT SELECT ON TABLE public.audit_log      TO authenticated;
GRANT SELECT ON TABLE public.email_jobs     TO authenticated;

-- ------------------------------------------------------------------------------
-- RLS Policies (clean drop-then-create so this file is safe to re-run)
-- ------------------------------------------------------------------------------

-- staff: each user reads their own row; superadmin reads all staff
DROP POLICY IF EXISTS staff_select_policy ON public.staff;
CREATE POLICY staff_select_policy ON public.staff
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR public.current_staff_role() = 'superadmin'
  );

-- students: ONLY admin (teacher) and superadmin can read student lists.
-- appadmin (gate volunteer) uses the atomic scan_ticket RPC instead of bulk reads.
DROP POLICY IF EXISTS students_select_policy ON public.students;
CREATE POLICY students_select_policy ON public.students
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() IN ('admin', 'superadmin')
  );

-- cash_handovers: teacher reads own handovers; superadmin reads all
DROP POLICY IF EXISTS cash_handovers_select_policy ON public.cash_handovers;
CREATE POLICY cash_handovers_select_policy ON public.cash_handovers
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'superadmin'
    OR (
      public.current_staff_role() = 'admin'
      AND teacher_id = (select auth.uid())
    )
  );

-- queries: teacher reads queries they flagged; superadmin reads all
DROP POLICY IF EXISTS queries_select_policy ON public.queries;
CREATE POLICY queries_select_policy ON public.queries
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'superadmin'
    OR (
      public.current_staff_role() = 'admin'
      AND created_by = (select auth.uid())
    )
  );

-- audit_log: superadmin reads only; NO insert/update/delete policies for clients
DROP POLICY IF EXISTS audit_log_select_policy ON public.audit_log;
CREATE POLICY audit_log_select_policy ON public.audit_log
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'superadmin'
  );

-- email_jobs: superadmin reads only
DROP POLICY IF EXISTS email_jobs_select_policy ON public.email_jobs;
CREATE POLICY email_jobs_select_policy ON public.email_jobs
  FOR SELECT TO authenticated
  USING (
    public.current_staff_role() = 'superadmin'
  );
