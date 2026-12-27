-- ==============================================================================
-- Renaissance '27 — Migration 003: Atomic Postgres RPC Functions
-- Run AFTER 001_schema.sql and 002_rls.sql
--
-- Why RPCs?
-- Each function runs inside ONE database transaction with row-level locking or
-- conditional UPDATEs, so race conditions (double cash mark, double gate scan)
-- are impossible even when two phones click at the exact same millisecond.
-- ==============================================================================

-- Internal helper: append a row to audit_log using the current caller's identity.
CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action       TEXT,
  p_target_table TEXT,
  p_target_id    TEXT,
  p_old_value    JSONB,
  p_new_value    JSONB,
  p_reason       TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff RECORD;
BEGIN
  SELECT user_id, email, role
    INTO v_staff
    FROM public.staff
   WHERE user_id = auth.uid();

  INSERT INTO public.audit_log (
    actor_id, actor_email, actor_role,
    action, target_table, target_id,
    old_value, new_value, reason
  ) VALUES (
    v_staff.user_id, v_staff.email, v_staff.role,
    p_action, p_target_table, p_target_id,
    p_old_value, p_new_value, NULLIF(btrim(p_reason), '')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB, TEXT) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 1. mark_cash_received — STRICTLY role 'admin' (teacher).
-- Atomic UPDATE ensures two teachers cannot both mark the same student.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_cash_received(p_student_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_id   TEXT := upper(btrim(COALESCE(p_student_id, '')));
  v_old  public.students%ROWTYPE;
  v_new  public.students%ROWTYPE;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'admin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only teachers can mark cash received.');
  END IF;

  IF v_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'message', 'Roll No. is required.');
  END IF;

  -- Check if student exists first (for clear error message)
  SELECT * INTO v_old FROM public.students WHERE student_id = v_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Student not found.');
  END IF;

  -- Atomic conditional update: succeeds ONLY if status is still CASH_PENDING
  UPDATE public.students
     SET status    = 'PENDING_REVIEW',
         marked_by = auth.uid(),
         marked_at = now()
   WHERE student_id = v_id
     AND status = 'CASH_PENDING'
  RETURNING * INTO v_new;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'ALREADY_MARKED',
      'message', format('This student is already marked (%s). Refresh to see latest status.', v_old.status),
      'current_status', v_old.status
    );
  END IF;

  PERFORM public.write_audit_log(
    'MARK_CASH',
    'students',
    v_id,
    jsonb_build_object('status', v_old.status, 'marked_by', v_old.marked_by, 'marked_at', v_old.marked_at),
    jsonb_build_object('status', v_new.status, 'marked_by', v_new.marked_by, 'marked_at', v_new.marked_at),
    NULL
  );

  RETURN jsonb_build_object('ok', true, 'student', to_jsonb(v_new));
END;
$$;

REVOKE ALL ON FUNCTION public.mark_cash_received(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_cash_received(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. revert_payment_mark — STRICTLY role 'superadmin', mandatory reason.
-- Moves a wrongly marked student from PENDING_REVIEW back to CASH_PENDING.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revert_payment_mark(p_student_id TEXT, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role   TEXT;
  v_id     TEXT := upper(btrim(COALESCE(p_student_id, '')));
  v_reason TEXT := btrim(COALESCE(p_reason, ''));
  v_old    public.students%ROWTYPE;
  v_new    public.students%ROWTYPE;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only super admins can revert a payment mark.');
  END IF;

  IF length(v_reason) < 3 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REASON_REQUIRED', 'message', 'A reason is required to revert a payment mark.');
  END IF;

  SELECT * INTO v_old FROM public.students WHERE student_id = v_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Student not found.');
  END IF;

  IF v_old.status <> 'PENDING_REVIEW' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_STATE',
      'message', format('Only PENDING_REVIEW payments can be reverted (current: %s).', v_old.status)
    );
  END IF;

  UPDATE public.students
     SET status    = 'CASH_PENDING',
         marked_by = NULL,
         marked_at = NULL
   WHERE student_id = v_id
     AND status = 'PENDING_REVIEW'
  RETURNING * INTO v_new;

  PERFORM public.write_audit_log(
    'REVERT_PAYMENT',
    'students',
    v_id,
    jsonb_build_object('status', v_old.status, 'marked_by', v_old.marked_by, 'marked_at', v_old.marked_at),
    jsonb_build_object('status', v_new.status, 'marked_by', v_new.marked_by, 'marked_at', v_new.marked_at),
    v_reason
  );

  RETURN jsonb_build_object('ok', true, 'student', to_jsonb(v_new));
END;
$$;

REVOKE ALL ON FUNCTION public.revert_payment_mark(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revert_payment_mark(TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. record_cash_handover — STRICTLY role 'superadmin'.
-- Logs physical cash received from a teacher.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_cash_handover(
  p_teacher_id UUID,
  p_amount     INTEGER,
  p_note       TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role     TEXT;
  v_teacher  public.staff%ROWTYPE;
  v_handover public.cash_handovers%ROWTYPE;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only super admins can record cash handovers.');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT', 'message', 'Amount must be greater than zero.');
  END IF;

  SELECT * INTO v_teacher
    FROM public.staff
   WHERE user_id = p_teacher_id
     AND role = 'admin'
     AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_TEACHER', 'message', 'Active teacher account not found.');
  END IF;

  INSERT INTO public.cash_handovers (teacher_id, amount, received_by, note)
  VALUES (p_teacher_id, p_amount, auth.uid(), NULLIF(btrim(p_note), ''))
  RETURNING * INTO v_handover;

  PERFORM public.write_audit_log(
    'RECORD_HANDOVER',
    'cash_handovers',
    v_handover.id::TEXT,
    NULL,
    jsonb_build_object(
      'teacher_id', v_handover.teacher_id,
      'teacher_name', v_teacher.full_name,
      'amount', v_handover.amount,
      'note', v_handover.note
    ),
    v_handover.note
  );

  RETURN jsonb_build_object('ok', true, 'handover', to_jsonb(v_handover));
END;
$$;

REVOKE ALL ON FUNCTION public.record_cash_handover(UUID, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_cash_handover(UUID, INTEGER, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. approve_students — STRICTLY role 'superadmin'.
-- Approves PENDING_REVIEW students, generates random qr_id once, checks
-- teacher cash handover balance (requires reason if approving beyond cash
-- handed over), and enqueues ONE email_job per student.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_students(
  p_student_ids     TEXT[],
  p_ticket_price    INTEGER,
  p_override_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_role           TEXT;
  v_ids            TEXT[];
  v_override       TEXT := btrim(COALESCE(p_override_reason, ''));
  v_shortfalls     JSONB := '[]'::JSONB;
  v_teacher_rec    RECORD;
  v_row            public.students%ROWTYPE;
  v_new_qr         TEXT;
  v_approved_ids   TEXT[] := ARRAY[]::TEXT[];
  v_skipped        JSONB := '[]'::JSONB;
  v_existing_count INTEGER;
  v_batch_count    INTEGER;
  v_handed_over    INTEGER;
  v_needed         INTEGER;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only super admins can approve and send tickets.');
  END IF;

  IF p_ticket_price IS NULL OR p_ticket_price <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_PRICE', 'message', 'Ticket price must be a positive integer.');
  END IF;

  -- Normalize and deduplicate requested Roll Nos.
  SELECT COALESCE(array_agg(DISTINCT upper(btrim(x))), ARRAY[]::TEXT[])
    INTO v_ids
    FROM unnest(COALESCE(p_student_ids, ARRAY[]::TEXT[])) AS x
   WHERE btrim(x) <> '';

  IF array_length(v_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'EMPTY_SELECTION', 'message', 'Select at least one student to approve.');
  END IF;

  -- Lock target rows so concurrent approvals cannot double-count handovers
  PERFORM 1
     FROM public.students
    WHERE student_id = ANY(v_ids)
      AND status = 'PENDING_REVIEW'
      FOR UPDATE;

  -- Check teacher-wise cash handover balance BEFORE approving anyone
  FOR v_teacher_rec IN
    SELECT s.marked_by AS teacher_id,
           st.full_name AS teacher_name,
           count(*)::INTEGER AS batch_count
      FROM public.students s
      JOIN public.staff st ON st.user_id = s.marked_by
     WHERE s.student_id = ANY(v_ids)
       AND s.status = 'PENDING_REVIEW'
     GROUP BY s.marked_by, st.full_name
  LOOP
    SELECT count(*)::INTEGER INTO v_existing_count
      FROM public.students
     WHERE marked_by = v_teacher_rec.teacher_id
       AND status IN ('APPROVED', 'SENT', 'EMAIL_FAILED', 'REVOKED');

    SELECT COALESCE(sum(amount), 0)::INTEGER INTO v_handed_over
      FROM public.cash_handovers
     WHERE teacher_id = v_teacher_rec.teacher_id;

    v_batch_count := v_teacher_rec.batch_count;
    v_needed := (v_existing_count + v_batch_count) * p_ticket_price;

    IF v_needed > v_handed_over THEN
      v_shortfalls := v_shortfalls || jsonb_build_array(
        jsonb_build_object(
          'teacher_id', v_teacher_rec.teacher_id,
          'teacher_name', v_teacher_rec.teacher_name,
          'handed_over', v_handed_over,
          'required_after_approval', v_needed,
          'shortfall', v_needed - v_handed_over
        )
      );
    END IF;
  END LOOP;

  -- Require explicit reason if approving beyond recorded cash handovers
  IF jsonb_array_length(v_shortfalls) > 0 AND length(v_override) < 3 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'OVER_HANDOVER',
      'message', 'Approval exceeds cash handed over. Enter an override reason to proceed.',
      'shortfalls', v_shortfalls
    );
  END IF;

  -- Process each requested student
  FOR v_row IN
    SELECT * FROM public.students WHERE student_id = ANY(v_ids) ORDER BY student_id
  LOOP
    IF v_row.status <> 'PENDING_REVIEW' THEN
      v_skipped := v_skipped || jsonb_build_array(
        jsonb_build_object('student_id', v_row.student_id, 'reason', format('Current status is %s', v_row.status))
      );
      CONTINUE;
    END IF;

    -- Keep existing qr_id if present; otherwise create a 192-bit random hex token
    v_new_qr := COALESCE(v_row.qr_id, encode(gen_random_bytes(24), 'hex'));

    UPDATE public.students
       SET status      = 'APPROVED',
           qr_id       = v_new_qr,
           approved_by = auth.uid(),
           approved_at = now(),
           email_error = NULL
     WHERE student_id = v_row.student_id
       AND status = 'PENDING_REVIEW';

    -- Enqueue exactly ONE active email job (partial unique index prevents duplicates)
    INSERT INTO public.email_jobs (student_id, to_email, status)
    VALUES (v_row.student_id, v_row.email, 'QUEUED')
    ON CONFLICT (student_id) WHERE status IN ('QUEUED', 'PROCESSING') DO NOTHING;

    PERFORM public.write_audit_log(
      'APPROVE_STUDENT',
      'students',
      v_row.student_id,
      jsonb_build_object('status', v_row.status, 'qr_id_present', v_row.qr_id IS NOT NULL),
      jsonb_build_object('status', 'APPROVED', 'qr_id_present', true, 'over_handover', jsonb_array_length(v_shortfalls) > 0),
      NULLIF(v_override, '')
    );

    v_approved_ids := array_append(v_approved_ids, v_row.student_id);
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'approved_count', COALESCE(array_length(v_approved_ids, 1), 0),
    'approved_ids', to_jsonb(v_approved_ids),
    'skipped', v_skipped,
    'override_used', jsonb_array_length(v_shortfalls) > 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_students(TEXT[], INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_students(TEXT[], INTEGER, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. flag_teacher_query — STRICTLY role 'admin' (teacher).
-- Creates a query to the tech team without modifying the student record.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.flag_teacher_query(
  p_student_id TEXT,
  p_message    TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role  TEXT;
  v_id    TEXT := NULLIF(upper(btrim(COALESCE(p_student_id, ''))), '');
  v_msg   TEXT := btrim(COALESCE(p_message, ''));
  v_staff public.staff%ROWTYPE;
  v_query public.queries%ROWTYPE;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'admin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only teachers can flag queries from this portal.');
  END IF;

  IF length(v_msg) < 3 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_MESSAGE', 'message', 'Please describe the issue.');
  END IF;

  SELECT * INTO v_staff FROM public.staff WHERE user_id = auth.uid();

  INSERT INTO public.queries (
    source, student_id, reporter_name, reporter_email, created_by, message
  ) VALUES (
    'TEACHER', v_id, v_staff.full_name, v_staff.email, auth.uid(), v_msg
  )
  RETURNING * INTO v_query;

  PERFORM public.write_audit_log(
    'QUERY_CREATED',
    'queries',
    v_query.id::TEXT,
    NULL,
    jsonb_build_object('source', 'TEACHER', 'student_id', v_id, 'message', v_msg),
    NULL
  );

  RETURN jsonb_build_object('ok', true, 'query', to_jsonb(v_query));
END;
$$;

REVOKE ALL ON FUNCTION public.flag_teacher_query(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.flag_teacher_query(TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. scan_ticket — STRICTLY role 'appadmin' (gate volunteer).
-- ONE atomic server operation checks ticket validity and sets scanned_at.
-- Accepts APPROVED, SENT, or EMAIL_FAILED. Rejects CASH_PENDING, PENDING_REVIEW,
-- REVOKED, and already-scanned tickets.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.scan_ticket(
  p_qr_id      TEXT DEFAULT NULL,
  p_student_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role      TEXT;
  v_qr        TEXT := NULLIF(btrim(COALESCE(p_qr_id, '')), '');
  v_roll      TEXT := NULLIF(upper(btrim(COALESCE(p_student_id, ''))), '');
  v_method    TEXT;
  v_candidate public.students%ROWTYPE;
  v_updated   public.students%ROWTYPE;
  v_current   public.students%ROWTYPE;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'appadmin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only gate volunteers can scan tickets.');
  END IF;

  IF v_qr IS NULL AND v_roll IS NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'result', 'INVALID',
      'color', 'ORANGE',
      'message', 'Empty QR token or Roll No.'
    );
  END IF;

  IF v_qr IS NOT NULL THEN
    v_method := 'QR';
    SELECT * INTO v_candidate FROM public.students WHERE qr_id = v_qr;
  ELSE
    v_method := 'MANUAL_ROLL_NO';
    SELECT * INTO v_candidate FROM public.students WHERE student_id = v_roll;
  END IF;

  IF NOT FOUND THEN
    PERFORM public.write_audit_log(
      'SCAN_INVALID',
      'students',
      COALESCE(v_roll, left(v_qr, 16)),
      NULL,
      jsonb_build_object('method', v_method, 'result', 'NOT_FOUND'),
      NULL
    );
    RETURN jsonb_build_object(
      'ok', true,
      'result', 'INVALID',
      'color', 'ORANGE',
      'message', 'Invalid ticket — no matching record found.'
    );
  END IF;

  -- Revoked ticket is always rejected
  IF v_candidate.status = 'REVOKED' THEN
    PERFORM public.write_audit_log(
      'SCAN_INVALID',
      'students',
      v_candidate.student_id,
      NULL,
      jsonb_build_object('method', v_method, 'result', 'REVOKED', 'status', v_candidate.status),
      v_candidate.revoked_reason
    );
    RETURN jsonb_build_object(
      'ok', true,
      'result', 'REVOKED',
      'color', 'ORANGE',
      'message', 'Ticket REVOKED. Do not allow entry.',
      'student', jsonb_build_object(
        'student_id', v_candidate.student_id,
        'name', v_candidate.name,
        'branch', v_candidate.branch,
        'year', v_candidate.year,
        'status', v_candidate.status,
        'revoked_reason', v_candidate.revoked_reason
      )
    );
  END IF;

  -- Unpaid / unapproved tickets rejected
  IF v_candidate.status NOT IN ('APPROVED', 'SENT', 'EMAIL_FAILED') THEN
    PERFORM public.write_audit_log(
      'SCAN_INVALID',
      'students',
      v_candidate.student_id,
      NULL,
      jsonb_build_object('method', v_method, 'result', 'UNPAID', 'status', v_candidate.status),
      NULL
    );
    RETURN jsonb_build_object(
      'ok', true,
      'result', 'UNPAID',
      'color', 'ORANGE',
      'message', format('Ticket not approved yet (status: %s).', v_candidate.status),
      'student', jsonb_build_object(
        'student_id', v_candidate.student_id,
        'name', v_candidate.name,
        'status', v_candidate.status
      )
    );
  END IF;

  -- ATOMIC conditional update: guarantees EXACTLY ONE phone gets GREEN
  UPDATE public.students
     SET scanned_at = now(),
         scanned_by = auth.uid()
   WHERE student_id = v_candidate.student_id
     AND status IN ('APPROVED', 'SENT', 'EMAIL_FAILED')
     AND scanned_at IS NULL
  RETURNING * INTO v_updated;

  IF FOUND THEN
    PERFORM public.write_audit_log(
      'SCAN_ALLOW',
      'students',
      v_updated.student_id,
      jsonb_build_object('scanned_at', NULL),
      jsonb_build_object('scanned_at', v_updated.scanned_at, 'scanned_by', v_updated.scanned_by, 'method', v_method, 'status', v_updated.status),
      NULL
    );
    RETURN jsonb_build_object(
      'ok', true,
      'result', 'ALLOW',
      'color', 'GREEN',
      'message', 'Allow Entry — verify physical JECRC ID card.',
      'method', v_method,
      'student', jsonb_build_object(
        'student_id', v_updated.student_id,
        'name', v_updated.name,
        'branch', v_updated.branch,
        'year', v_updated.year,
        'phone', v_updated.phone,
        'status', v_updated.status,
        'scanned_at', v_updated.scanned_at
      )
    );
  END IF;

  -- Lost the race or was already scanned earlier: re-read first scan timestamp
  SELECT * INTO v_current FROM public.students WHERE student_id = v_candidate.student_id;

  PERFORM public.write_audit_log(
    'SCAN_DUPLICATE',
    'students',
    v_current.student_id,
    jsonb_build_object('first_scanned_at', v_current.scanned_at),
    jsonb_build_object('method', v_method, 'result', 'ALREADY_SCANNED'),
    NULL
  );

  RETURN jsonb_build_object(
    'ok', true,
    'result', 'ALREADY_SCANNED',
    'color', 'RED',
    'message', 'Already Scanned — DO NOT allow entry.',
    'method', v_method,
    'scanned_at', v_current.scanned_at,
    'student', jsonb_build_object(
      'student_id', v_current.student_id,
      'name', v_current.name,
      'branch', v_current.branch,
      'year', v_current.year,
      'phone', v_current.phone,
      'status', v_current.status,
      'scanned_at', v_current.scanned_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.scan_ticket(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scan_ticket(TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. import_students_batch — STRICTLY role 'superadmin'.
-- Inserts ONLY brand-new students as CASH_PENDING.
-- ON CONFLICT DO NOTHING ensures imports NEVER overwrite payment/ticket status.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.import_students_batch(p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role     TEXT;
  v_item     JSONB;
  v_inserted INTEGER := 0;
  v_skipped  INTEGER := 0;
  v_roll     TEXT;
BEGIN
  v_role := public.current_staff_role();
  IF v_role IS DISTINCT FROM 'superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'message', 'Only super admins can import students.');
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INPUT', 'message', 'Expected a JSON array of student rows.');
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_roll := upper(btrim(COALESCE(v_item->>'student_id', '')));
    IF v_roll = '' THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.students (student_id, name, branch, year, phone, email, status)
    VALUES (
      v_roll,
      btrim(v_item->>'name'),
      btrim(v_item->>'branch'),
      btrim(v_item->>'year'),
      btrim(v_item->>'phone'),
      lower(btrim(v_item->>'email')),
      'CASH_PENDING'
    )
    ON CONFLICT (student_id) DO NOTHING;

    IF FOUND THEN
      v_inserted := v_inserted + 1;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;
  END LOOP;

  PERFORM public.write_audit_log(
    'IMPORT_STUDENTS',
    'students',
    'BATCH',
    NULL,
    jsonb_build_object('inserted', v_inserted, 'skipped_existing', v_skipped),
    NULL
  );

  RETURN jsonb_build_object('ok', true, 'inserted', v_inserted, 'skipped', v_skipped);
END;
$$;

REVOKE ALL ON FUNCTION public.import_students_batch(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_students_batch(JSONB) TO authenticated;
