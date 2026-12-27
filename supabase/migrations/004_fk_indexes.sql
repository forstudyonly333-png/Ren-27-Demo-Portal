-- ==============================================================================
-- Renaissance '27 — Migration 004: Covering Indexes for Foreign Keys
-- Suggested by Supabase performance advisor (0001_unindexed_foreign_keys)
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_cash_handovers_received_by ON public.cash_handovers(received_by);
CREATE INDEX IF NOT EXISTS idx_queries_created_by         ON public.queries(created_by);
CREATE INDEX IF NOT EXISTS idx_queries_resolved_by        ON public.queries(resolved_by);
CREATE INDEX IF NOT EXISTS idx_students_approved_by       ON public.students(approved_by);
CREATE INDEX IF NOT EXISTS idx_students_scanned_by        ON public.students(scanned_by);
