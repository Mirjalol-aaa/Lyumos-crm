-- ============================================================================
-- LUMOS CRM — LEAST-PRIVILEGE MULTI-TENANT RLS, ATOMIC LOCKOUT & STORAGE AUDIT
-- Non-destructive, idempotent hardening migration.
-- Apply AFTER:
--   20260902000000_add_lms_and_roles.sql
--   20260903000000_add_payment_transactions.sql
--   20260910000000_branches_roles_rls_upgrade.sql
--   20260915000000_username_auth_and_rbac.sql
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. CONCURRENCY-SAFE ATOMIC BRUTE-FORCE / LOCKOUT FUNCTIONS (service_role only)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.lumos_check_and_lock_login(
  p_identifier text,
  p_ip text
)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT MAX(a.locked_until)
  FROM public.auth_login_attempts a
  WHERE a.identifier = p_identifier
    AND a.ip_address IN (p_ip, '__account__')
    AND a.locked_until > now();
$$;

CREATE OR REPLACE FUNCTION public.lumos_record_failed_login(
  p_identifier text,
  p_ip text,
  p_ip_max integer DEFAULT 5,
  p_acct_max integer DEFAULT 10,
  p_lock_minutes integer DEFAULT 15
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_ip_locked timestamptz;
  v_acct_locked timestamptz;
BEGIN
  -- 1) Per-(identifier, IP) atomic counter
  INSERT INTO public.auth_login_attempts (identifier, ip_address, failed_count, locked_until, last_attempt_at)
  VALUES (
    p_identifier,
    p_ip,
    1,
    CASE WHEN 1 >= p_ip_max THEN v_now + make_interval(mins => p_lock_minutes) ELSE NULL END,
    v_now
  )
  ON CONFLICT (identifier, ip_address) DO UPDATE
  SET
    failed_count = CASE
      WHEN auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= v_now THEN 1
      WHEN auth_login_attempts.last_attempt_at < v_now - interval '30 minutes' THEN 1
      ELSE auth_login_attempts.failed_count + 1
    END,
    locked_until = CASE
      WHEN (
        CASE
          WHEN auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= v_now THEN 1
          WHEN auth_login_attempts.last_attempt_at < v_now - interval '30 minutes' THEN 1
          ELSE auth_login_attempts.failed_count + 1
        END
      ) >= p_ip_max THEN v_now + make_interval(mins => p_lock_minutes)
      ELSE NULL
    END,
    last_attempt_at = v_now
  RETURNING locked_until INTO v_ip_locked;

  -- 2) Account-wide atomic counter (guards against IP rotation / header spoofing)
  INSERT INTO public.auth_login_attempts (identifier, ip_address, failed_count, locked_until, last_attempt_at)
  VALUES (
    p_identifier,
    '__account__',
    1,
    CASE WHEN 1 >= p_acct_max THEN v_now + make_interval(mins => p_lock_minutes) ELSE NULL END,
    v_now
  )
  ON CONFLICT (identifier, ip_address) DO UPDATE
  SET
    failed_count = CASE
      WHEN auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= v_now THEN 1
      WHEN auth_login_attempts.last_attempt_at < v_now - interval '30 minutes' THEN 1
      ELSE auth_login_attempts.failed_count + 1
    END,
    locked_until = CASE
      WHEN (
        CASE
          WHEN auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= v_now THEN 1
          WHEN auth_login_attempts.last_attempt_at < v_now - interval '30 minutes' THEN 1
          ELSE auth_login_attempts.failed_count + 1
        END
      ) >= p_acct_max THEN v_now + make_interval(mins => p_lock_minutes)
      ELSE NULL
    END,
    last_attempt_at = v_now
  RETURNING locked_until INTO v_acct_locked;

  RETURN GREATEST(v_ip_locked, v_acct_locked);
END
$$;

CREATE OR REPLACE FUNCTION public.lumos_clear_failed_login(
  p_identifier text,
  p_ip text
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.auth_login_attempts
  WHERE identifier = p_identifier
    AND ip_address IN (p_ip, '__account__');
$$;

REVOKE ALL ON FUNCTION public.lumos_check_and_lock_login(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lumos_record_failed_login(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lumos_clear_failed_login(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_check_and_lock_login(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lumos_record_failed_login(text, text, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.lumos_clear_failed_login(text, text) TO service_role;

-- ============================================================================
-- 2. HARDEN PROFILE PRIVILEGE & HOMEWORK GRADE TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.lumos_protect_profile_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_role text;
BEGIN
  IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT p.role INTO caller_role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = true
  LIMIT 1;

  IF caller_role IN ('super_admin', 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR NEW.last_login_at IS DISTINCT FROM OLD.last_login_at
    OR NEW.role IS DISTINCT FROM OLD.role
    OR NEW.username IS DISTINCT FROM OLD.username
    OR NEW.is_active IS DISTINCT FROM OLD.is_active
    OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
    OR NEW.branch_ids IS DISTINCT FROM OLD.branch_ids
    OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
    OR NEW.student_id IS DISTINCT FROM OLD.student_id
    OR NEW.student_ids IS DISTINCT FROM OLD.student_ids
  THEN
    RAISE EXCEPTION 'Insufficient privileges to modify protected profile fields' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_lumos_protect_profile_privileges ON public.profiles;
CREATE TRIGGER trg_lumos_protect_profile_privileges
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.lumos_protect_profile_privilege_columns();

CREATE OR REPLACE FUNCTION public.lumos_protect_homework_submission_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_role text;
BEGIN
  IF auth.uid() IS NULL OR current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT p.role INTO caller_role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = true
  LIMIT 1;

  IF caller_role IN ('super_admin', 'admin', 'manager', 'teacher') THEN
    RETURN NEW;
  END IF;

  -- Students cannot self-grade or alter feedback/graded metadata
  IF TG_OP = 'INSERT' THEN
    NEW.score := NULL;
    NEW.teacher_feedback := NULL;
    NEW.graded_at := NULL;
    NEW.graded_by := NULL;
    IF NEW.status = 'graded' THEN
      NEW.status := 'pending';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'graded' THEN
      RAISE EXCEPTION 'Already graded submissions cannot be overwritten by students' USING ERRCODE = '42501';
    END IF;
    IF NEW.student_id IS DISTINCT FROM OLD.student_id
      OR NEW.task_id IS DISTINCT FROM OLD.task_id
      OR NEW.score IS DISTINCT FROM OLD.score
      OR NEW.teacher_feedback IS DISTINCT FROM OLD.teacher_feedback
      OR NEW.graded_at IS DISTINCT FROM OLD.graded_at
      OR NEW.graded_by IS DISTINCT FROM OLD.graded_by
      OR NEW.status = 'graded'
    THEN
      RAISE EXCEPTION 'Students cannot modify grading fields' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_lumos_protect_homework_submission_fields ON public.homework_submissions;
CREATE TRIGGER trg_lumos_protect_homework_submission_fields
  BEFORE INSERT OR UPDATE ON public.homework_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.lumos_protect_homework_submission_fields();

-- ============================================================================
-- 3. LEAST-PRIVILEGE ROLE / TENANT HELPER FUNCTIONS (authenticated execute only)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.lumos_is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND p.role IN ('super_admin', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_is_branch_manager_for(target_branch uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role IN ('super_admin', 'admin')
        OR (
          p.role = 'manager'
          AND target_branch IS NOT NULL
          AND (
            p.branch_id = target_branch
            OR target_branch = ANY(COALESCE(p.branch_ids, '{}'::uuid[]))
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_is_staff_or_manager(target_branch uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.lumos_is_active_admin()
    OR (target_branch IS NOT NULL AND public.lumos_is_branch_manager_for(target_branch));
$$;

CREATE OR REPLACE FUNCTION public.lumos_teacher_owns_group(target_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.groups g ON g.id = target_group_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND p.role = 'teacher'
      AND p.teacher_id IS NOT NULL
      AND g.teacher_id = p.teacher_id
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_student_in_teacher_groups(target_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.students s ON s.id = target_student_id
    JOIN public.groups g ON g.id = s.group_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND p.role = 'teacher'
      AND p.teacher_id IS NOT NULL
      AND g.teacher_id = p.teacher_id
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_is_own_or_child_student(target_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        (p.role = 'student' AND p.student_id = target_student_id)
        OR (
          p.role = 'parent'
          AND (
            p.student_id = target_student_id
            OR target_student_id = ANY(COALESCE(p.student_ids, '{}'::uuid[]))
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_student_branch(target_student_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.branch_id FROM public.students s WHERE s.id = target_student_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.lumos_group_branch(target_group_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.branch_id FROM public.groups g WHERE g.id = target_group_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.lumos_task_branch(target_task_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.branch_id
  FROM public.homework_tasks t
  JOIN public.groups g ON g.id = t.group_id
  WHERE t.id = target_task_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.lumos_task_group(target_task_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.group_id FROM public.homework_tasks t WHERE t.id = target_task_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.lumos_student_enrolled_in_group(target_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.group_id = target_group_id
      AND public.lumos_is_own_or_child_student(s.id)
  );
$$;

CREATE OR REPLACE FUNCTION public.lumos_can_student_submit_task(target_task_id uuid, target_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.students s ON s.id = p.student_id
    JOIN public.homework_tasks t ON t.id = target_task_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND p.role = 'student'
      AND p.student_id = target_student_id
      AND s.group_id = t.group_id
  );
$$;

REVOKE ALL ON FUNCTION public.lumos_current_profile() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_is_active_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_is_branch_manager_for(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_is_staff_or_manager(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_teacher_owns_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_student_in_teacher_groups(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_is_own_or_child_student(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_is_active_user() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_student_branch(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_group_branch(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_task_branch(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_task_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_student_enrolled_in_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lumos_can_student_submit_task(uuid, uuid) FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.lumos_protect_profile_privilege_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lumos_protect_homework_submission_fields() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END
$$;

GRANT EXECUTE ON FUNCTION public.lumos_current_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_is_active_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_is_branch_manager_for(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_is_staff_or_manager(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_teacher_owns_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_student_in_teacher_groups(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_is_own_or_child_student(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_student_branch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_group_branch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_task_branch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_task_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_student_enrolled_in_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lumos_can_student_submit_task(uuid, uuid) TO authenticated;

-- ============================================================================
-- 4. DROP OVERLY PERMISSIVE POLICIES & ENFORCE LEAST-PRIVILEGE MULTI-TENANT RLS
-- ============================================================================

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'teachers', 'groups', 'students', 'payments', 'expenses',
    'attendance', 'notifications', 'calendar_events', 'center_settings',
    'payment_transactions', 'profiles', 'branches', 'courses',
    'applications', 'audit_logs', 'lessons', 'homework_tasks', 'homework_submissions'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS authenticated_all_access ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS lyumos_admin_all ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_admin_access', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'anon_all_' || t, t);
      IF t NOT IN ('courses', 'applications') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', t);
      END IF;
    END IF;
  END LOOP;
END
$$;

-- Server-only brute-force table lock & insert-only anon leads
REVOKE ALL ON TABLE public.auth_login_attempts FROM anon, authenticated;
REVOKE SELECT, UPDATE, DELETE, TRUNCATE ON TABLE public.applications FROM anon;

-- ─── PROFILES ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;

CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.lumos_is_active_admin()
    OR (
      profiles.role IN ('teacher', 'student', 'parent')
      AND profiles.branch_id IS NOT NULL
      AND public.lumos_is_branch_manager_for(profiles.branch_id)
    )
  );

CREATE POLICY profiles_update_own_safe ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND is_active = true)
  WITH CHECK (id = auth.uid() AND is_active = true);

CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.lumos_is_active_admin())
  WITH CHECK (public.lumos_is_active_admin());

-- ─── BRANCHES & COURSES & APPLICATIONS & AUDIT_LOGS ─────────────────────────
DROP POLICY IF EXISTS authenticated_read_branches ON public.branches;
DROP POLICY IF EXISTS branches_select_authenticated ON public.branches;
DROP POLICY IF EXISTS admins_manage_branches ON public.branches;
DROP POLICY IF EXISTS branches_admin_write ON public.branches;
CREATE POLICY branches_select_authenticated ON public.branches
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_active_admin()
    OR public.lumos_is_branch_manager_for(id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND (p.branch_id = branches.id OR branches.id = ANY(COALESCE(p.branch_ids, '{}'::uuid[])))
    )
  );
CREATE POLICY branches_admin_write ON public.branches
  FOR ALL TO authenticated
  USING (public.lumos_is_active_admin())
  WITH CHECK (public.lumos_is_active_admin());

DROP POLICY IF EXISTS public_read_courses ON public.courses;
DROP POLICY IF EXISTS staff_manage_courses ON public.courses;
CREATE POLICY public_read_courses ON public.courses
  FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY staff_manage_courses ON public.courses
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

DROP POLICY IF EXISTS public_submit_applications ON public.applications;
DROP POLICY IF EXISTS staff_manage_applications ON public.applications;
CREATE POLICY public_submit_applications ON public.applications
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'Yangi'
    AND length(btrim(full_name)) >= 2
    AND length(btrim(phone)) >= 7
  );
CREATE POLICY staff_manage_applications ON public.applications
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

DROP POLICY IF EXISTS admins_read_audit_logs ON public.audit_logs;
DROP POLICY IF EXISTS staff_insert_audit_logs ON public.audit_logs;
CREATE POLICY admins_read_audit_logs ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.lumos_is_active_admin());
CREATE POLICY staff_insert_audit_logs ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND p.role IN ('super_admin', 'admin', 'manager', 'teacher')
    )
  );

-- ─── TEACHERS (Protects salary/phone from students & parents) ───────────────
DROP POLICY IF EXISTS teachers_select_scoped ON public.teachers;
DROP POLICY IF EXISTS teachers_write_scoped ON public.teachers;
CREATE POLICY teachers_select_scoped ON public.teachers
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(branch_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND p.role = 'teacher'
        AND p.teacher_id = teachers.id
    )
  );
CREATE POLICY teachers_write_scoped ON public.teachers
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

-- ─── GROUPS ─────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS groups_select_scoped ON public.groups;
DROP POLICY IF EXISTS groups_write_scoped ON public.groups;
CREATE POLICY groups_select_scoped ON public.groups
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(branch_id)
    OR public.lumos_teacher_owns_group(id)
    OR public.lumos_student_enrolled_in_group(id)
  );
CREATE POLICY groups_write_scoped ON public.groups
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

-- ─── STUDENTS (Protects peer PII from other students) ──────────────────────
DROP POLICY IF EXISTS students_select_scoped ON public.students;
DROP POLICY IF EXISTS students_write_scoped ON public.students;
CREATE POLICY students_select_scoped ON public.students
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(branch_id)
    OR public.lumos_student_in_teacher_groups(id)
    OR public.lumos_is_own_or_child_student(id)
  );
CREATE POLICY students_write_scoped ON public.students
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

-- ─── PAYMENTS ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS payments_select_scoped ON public.payments;
DROP POLICY IF EXISTS payments_write_scoped ON public.payments;
CREATE POLICY payments_select_scoped ON public.payments
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(
      COALESCE(payments.branch_id, public.lumos_student_branch(payments.student_id))
    )
    OR public.lumos_is_own_or_child_student(student_id)
  );
CREATE POLICY payments_write_scoped ON public.payments
  FOR ALL TO authenticated
  USING (
    public.lumos_is_staff_or_manager(
      COALESCE(payments.branch_id, public.lumos_student_branch(payments.student_id))
    )
  )
  WITH CHECK (
    public.lumos_is_staff_or_manager(
      COALESCE(payments.branch_id, public.lumos_student_branch(payments.student_id))
    )
  );

-- ─── PAYMENT TRANSACTIONS (Read-only for scoped users; write via service_role) ─
DROP POLICY IF EXISTS "Allow authenticated read payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Allow authenticated insert payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Allow authenticated update payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS payment_transactions_select_scoped ON public.payment_transactions;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.payment_transactions FROM anon, authenticated;
CREATE POLICY payment_transactions_select_scoped ON public.payment_transactions
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(public.lumos_student_branch(payment_transactions.student_id))
    OR public.lumos_is_own_or_child_student(student_id)
  );

-- ─── EXPENSES (Admin & branch managers only) ───────────────────────────────
DROP POLICY IF EXISTS expenses_scoped_all ON public.expenses;
CREATE POLICY expenses_scoped_all ON public.expenses
  FOR ALL TO authenticated
  USING (public.lumos_is_staff_or_manager(branch_id))
  WITH CHECK (public.lumos_is_staff_or_manager(branch_id));

-- ─── ATTENDANCE ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS attendance_select_scoped ON public.attendance;
DROP POLICY IF EXISTS attendance_insert_update_scoped ON public.attendance;
DROP POLICY IF EXISTS attendance_update_scoped ON public.attendance;
DROP POLICY IF EXISTS attendance_delete_scoped ON public.attendance;
CREATE POLICY attendance_select_scoped ON public.attendance
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(
      COALESCE(attendance.branch_id, public.lumos_group_branch(attendance.group_id))
    )
    OR public.lumos_teacher_owns_group(group_id)
    OR public.lumos_is_own_or_child_student(student_id)
  );
CREATE POLICY attendance_insert_update_scoped ON public.attendance
  FOR INSERT TO authenticated
  WITH CHECK (
    public.lumos_is_staff_or_manager(
      COALESCE(attendance.branch_id, public.lumos_group_branch(attendance.group_id))
    )
    OR public.lumos_teacher_owns_group(group_id)
  );
CREATE POLICY attendance_update_scoped ON public.attendance
  FOR UPDATE TO authenticated
  USING (
    public.lumos_is_staff_or_manager(
      COALESCE(attendance.branch_id, public.lumos_group_branch(attendance.group_id))
    )
    OR public.lumos_teacher_owns_group(group_id)
  )
  WITH CHECK (
    public.lumos_is_staff_or_manager(
      COALESCE(attendance.branch_id, public.lumos_group_branch(attendance.group_id))
    )
    OR public.lumos_teacher_owns_group(group_id)
  );
CREATE POLICY attendance_delete_scoped ON public.attendance
  FOR DELETE TO authenticated
  USING (
    public.lumos_is_staff_or_manager(
      COALESCE(attendance.branch_id, public.lumos_group_branch(attendance.group_id))
    )
  );

-- ─── NOTIFICATIONS, CALENDAR EVENTS, CENTER SETTINGS ────────────────────────
DROP POLICY IF EXISTS notifications_staff_all ON public.notifications;
CREATE POLICY notifications_staff_all ON public.notifications
  FOR ALL TO authenticated
  USING (
    public.lumos_is_active_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'manager')
  )
  WITH CHECK (
    public.lumos_is_active_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'manager')
  );

DROP POLICY IF EXISTS calendar_events_select_active ON public.calendar_events;
DROP POLICY IF EXISTS calendar_events_write_staff ON public.calendar_events;
CREATE POLICY calendar_events_select_active ON public.calendar_events
  FOR SELECT TO authenticated
  USING (public.lumos_is_active_user());
CREATE POLICY calendar_events_write_staff ON public.calendar_events
  FOR ALL TO authenticated
  USING (
    public.lumos_is_active_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'manager')
  )
  WITH CHECK (
    public.lumos_is_active_admin()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'manager')
  );

DROP POLICY IF EXISTS center_settings_select_active ON public.center_settings;
DROP POLICY IF EXISTS center_settings_admin_write ON public.center_settings;
CREATE POLICY center_settings_select_active ON public.center_settings
  FOR SELECT TO authenticated
  USING (public.lumos_is_active_user());
CREATE POLICY center_settings_admin_write ON public.center_settings
  FOR ALL TO authenticated
  USING (public.lumos_is_active_admin())
  WITH CHECK (public.lumos_is_active_admin());

-- ─── LESSONS & HOMEWORK (Branch-aware manager + teacher + own student/parent) ─
DROP POLICY IF EXISTS lessons_role_read ON public.lessons;
DROP POLICY IF EXISTS lessons_teacher_admin_write ON public.lessons;
CREATE POLICY lessons_role_read ON public.lessons
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(public.lumos_group_branch(lessons.group_id))
    OR public.lumos_teacher_owns_group(group_id)
    OR public.lumos_student_enrolled_in_group(group_id)
  );
CREATE POLICY lessons_teacher_admin_write ON public.lessons
  FOR ALL TO authenticated
  USING (
    public.lumos_is_staff_or_manager(public.lumos_group_branch(lessons.group_id))
    OR public.lumos_teacher_owns_group(group_id)
  )
  WITH CHECK (
    public.lumos_is_staff_or_manager(public.lumos_group_branch(lessons.group_id))
    OR public.lumos_teacher_owns_group(group_id)
  );

DROP POLICY IF EXISTS homework_tasks_role_read ON public.homework_tasks;
DROP POLICY IF EXISTS homework_tasks_teacher_admin_write ON public.homework_tasks;
CREATE POLICY homework_tasks_role_read ON public.homework_tasks
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(public.lumos_group_branch(homework_tasks.group_id))
    OR public.lumos_teacher_owns_group(group_id)
    OR public.lumos_student_enrolled_in_group(group_id)
  );
CREATE POLICY homework_tasks_teacher_admin_write ON public.homework_tasks
  FOR ALL TO authenticated
  USING (
    public.lumos_is_staff_or_manager(public.lumos_group_branch(homework_tasks.group_id))
    OR public.lumos_teacher_owns_group(group_id)
  )
  WITH CHECK (
    public.lumos_is_staff_or_manager(public.lumos_group_branch(homework_tasks.group_id))
    OR public.lumos_teacher_owns_group(group_id)
  );

DROP POLICY IF EXISTS homework_submissions_role_read ON public.homework_submissions;
DROP POLICY IF EXISTS homework_submissions_student_insert ON public.homework_submissions;
DROP POLICY IF EXISTS homework_submissions_student_update ON public.homework_submissions;
DROP POLICY IF EXISTS homework_submissions_teacher_grade ON public.homework_submissions;
DROP POLICY IF EXISTS homework_submissions_admin_delete ON public.homework_submissions;

CREATE POLICY homework_submissions_role_read ON public.homework_submissions
  FOR SELECT TO authenticated
  USING (
    public.lumos_is_branch_manager_for(public.lumos_task_branch(homework_submissions.task_id))
    OR public.lumos_is_own_or_child_student(student_id)
    OR public.lumos_teacher_owns_group(public.lumos_task_group(homework_submissions.task_id))
  );

CREATE POLICY homework_submissions_student_insert ON public.homework_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.lumos_is_staff_or_manager(public.lumos_task_branch(homework_submissions.task_id))
    OR public.lumos_can_student_submit_task(homework_submissions.task_id, homework_submissions.student_id)
  );

CREATE POLICY homework_submissions_student_update ON public.homework_submissions
  FOR UPDATE TO authenticated
  USING (
    public.lumos_can_student_submit_task(homework_submissions.task_id, homework_submissions.student_id)
    AND homework_submissions.status <> 'graded'
  )
  WITH CHECK (
    public.lumos_can_student_submit_task(homework_submissions.task_id, homework_submissions.student_id)
    AND homework_submissions.status <> 'graded'
  );

CREATE POLICY homework_submissions_teacher_grade ON public.homework_submissions
  FOR UPDATE TO authenticated
  USING (
    public.lumos_is_staff_or_manager(public.lumos_task_branch(homework_submissions.task_id))
    OR public.lumos_teacher_owns_group(public.lumos_task_group(homework_submissions.task_id))
  )
  WITH CHECK (
    public.lumos_is_staff_or_manager(public.lumos_task_branch(homework_submissions.task_id))
    OR public.lumos_teacher_owns_group(public.lumos_task_group(homework_submissions.task_id))
  );

CREATE POLICY homework_submissions_admin_delete ON public.homework_submissions
  FOR DELETE TO authenticated
  USING (
    public.lumos_is_staff_or_manager(public.lumos_task_branch(homework_submissions.task_id))
  );

-- ============================================================================
-- 5. PERFORMANCE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_students_group_id ON public.students(group_id);
CREATE INDEX IF NOT EXISTS idx_students_branch_id ON public.students(branch_id);
CREATE INDEX IF NOT EXISTS idx_students_teacher_id ON public.students(teacher_id);
CREATE INDEX IF NOT EXISTS idx_groups_teacher_id ON public.groups(teacher_id);
CREATE INDEX IF NOT EXISTS idx_groups_branch_id ON public.groups(branch_id);
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON public.payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_branch_id ON public.payments(branch_id);
CREATE INDEX IF NOT EXISTS idx_attendance_group_date ON public.attendance(group_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_branch_id ON public.attendance(branch_id);
CREATE INDEX IF NOT EXISTS idx_homework_tasks_teacher_id ON public.homework_tasks(teacher_id);
CREATE INDEX IF NOT EXISTS idx_homework_submissions_graded_by ON public.homework_submissions(graded_by);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);
CREATE INDEX IF NOT EXISTS idx_expenses_branch_id ON public.expenses(branch_id);
CREATE INDEX IF NOT EXISTS idx_teachers_branch_id ON public.teachers(branch_id);
CREATE INDEX IF NOT EXISTS idx_courses_branch_id ON public.courses(branch_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_branch_id ON public.audit_logs(branch_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_applications_created_at ON public.applications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_branch_id ON public.applications(branch_id);

-- ============================================================================
-- 6. ENSURE LEGACY SUPER ADMIN HAS `mirjalol` USERNAME WHEN AVAILABLE
-- ============================================================================

INSERT INTO public.profiles (id, role, full_name, email, username, is_active, must_change_password)
SELECT
  u.id,
  'super_admin',
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), 'Mirjalol'),
  u.email,
  CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM public.profiles p2 WHERE lower(p2.username) = 'mirjalol' AND p2.id <> u.id
    )
    THEN 'mirjalol'
    ELSE lower(COALESCE(NULLIF(split_part(u.email, '@', 1), ''), 'admin'))
  END,
  true,
  false
FROM auth.users u
WHERE u.id = '2579a451-f91c-4a0f-ab0b-33eccb8d9006'::uuid
ON CONFLICT (id) DO UPDATE
SET
  role = 'super_admin',
  is_active = true,
  username = CASE
    WHEN (public.profiles.username IS NULL OR public.profiles.username = 'admin')
      AND NOT EXISTS (
        SELECT 1 FROM public.profiles p2 WHERE lower(p2.username) = 'mirjalol' AND p2.id <> public.profiles.id
      )
    THEN 'mirjalol'
    ELSE public.profiles.username
  END;

NOTIFY pgrst, 'reload schema';

COMMIT;
