-- ============================================================================
-- LUMOS CRM — USERNAME AUTHENTICATION, RATE LIMITING & ROLE/BRANCH RBAC
-- Backward-compatible & non-destructive migration.
-- Apply after 20260902000000_add_lms_and_roles.sql and 20260910000000_branches_roles_rls_upgrade.sql.
-- ============================================================================

BEGIN;

-- 1. EXTEND public.profiles FOR USERNAME LOGIN, MULTI-BRANCH & LIFECYCLE
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS branch_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS student_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

ALTER TABLE IF EXISTS public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE IF EXISTS public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('super_admin', 'admin', 'manager', 'teacher', 'student', 'parent'));

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

CREATE INDEX IF NOT EXISTS profiles_branch_id_idx ON public.profiles(branch_id);
CREATE INDEX IF NOT EXISTS profiles_is_active_idx ON public.profiles(is_active);

-- 2. NON-DESTRUCTIVE BACKFILL FOR EXISTING SUPER ADMIN & USERNAMES
INSERT INTO public.profiles (id, role, full_name, email, username, is_active, must_change_password)
SELECT
  u.id,
  'super_admin',
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), 'Super Admin'),
  u.email,
  CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM public.profiles p2
      WHERE lower(p2.username) = lower(COALESCE(NULLIF(u.raw_user_meta_data->>'username', ''), NULLIF(split_part(u.email, '@', 1), ''), 'admin'))
    )
    THEN lower(COALESCE(NULLIF(u.raw_user_meta_data->>'username', ''), NULLIF(split_part(u.email, '@', 1), ''), 'admin'))
    ELSE NULL
  END,
  true,
  false
FROM auth.users u
WHERE u.id = '2579a451-f91c-4a0f-ab0b-33eccb8d9006'::uuid
ON CONFLICT (id) DO NOTHING;

-- Backfill username from email prefix where username is null and unique
DO $$
DECLARE
  rec RECORD;
  candidate text;
BEGIN
  FOR rec IN
    SELECT id, email
    FROM public.profiles
    WHERE username IS NULL AND email IS NOT NULL AND email <> ''
  LOOP
    candidate := lower(regexp_replace(split_part(rec.email, '@', 1), '[^a-z0-9._-]', '_', 'g'));
    IF length(candidate) >= 3 AND NOT EXISTS (
      SELECT 1 FROM public.profiles p2 WHERE lower(p2.username) = candidate
    ) THEN
      UPDATE public.profiles SET username = candidate WHERE id = rec.id;
    END IF;
  END LOOP;
END
$$;

-- 3. SERVER-ONLY BRUTE-FORCE / RATE-LIMIT TRACKER (Accessed only via service_role Edge Function)
CREATE TABLE IF NOT EXISTS public.auth_login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  ip_address text NOT NULL DEFAULT 'unknown',
  failed_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (identifier, ip_address)
);

ALTER TABLE public.auth_login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_login_attempts FROM anon, authenticated;

-- 4. PREVENT SELF-SERVICE PRIVILEGE ESCALATION ON public.profiles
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

  -- Non-admins cannot alter role, username, status, branch assignments, or linked IDs
  IF NEW.role IS DISTINCT FROM OLD.role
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

-- 5. ROLE & BRANCH HELPER FUNCTIONS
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

CREATE OR REPLACE FUNCTION public.lumos_is_staff_or_manager(target_branch uuid DEFAULT NULL)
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
          AND (
            target_branch IS NULL
            OR p.branch_id = target_branch
            OR target_branch = ANY(COALESCE(p.branch_ids, '{}'::uuid[]))
          )
        )
      )
  );
$$;

-- 6. STRICT PROFILES RLS (Drops overly permissive authenticated_all_access on profiles)
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS authenticated_all_access ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;

CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.lumos_is_active_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.profiles me
        WHERE me.id = auth.uid() AND me.is_active = true AND me.role = 'manager'
          AND (
            profiles.branch_id = me.branch_id
            OR profiles.branch_id = ANY(COALESCE(me.branch_ids, '{}'::uuid[]))
          )
      )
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

-- 7. HARDENED LMS & PAYMENT TRANSACTION POLICIES (Role-scoped access)
DO $$
BEGIN
  IF to_regclass('public.lessons') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS authenticated_all_access ON public.lessons';
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lessons' AND policyname = 'lessons_role_read') THEN
      CREATE POLICY lessons_role_read ON public.lessons FOR SELECT TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND (
              (p.role = 'teacher' AND p.teacher_id = lessons.teacher_id)
              OR (p.role = 'student' AND EXISTS (
                SELECT 1 FROM public.students s WHERE s.id = p.student_id AND s.group_id = lessons.group_id
              ))
              OR (p.role = 'parent' AND EXISTS (
                SELECT 1 FROM public.students s
                WHERE (s.id = p.student_id OR s.id = ANY(COALESCE(p.student_ids, '{}'::uuid[])))
                  AND s.group_id = lessons.group_id
              ))
            )
          )
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lessons' AND policyname = 'lessons_teacher_admin_write') THEN
      CREATE POLICY lessons_teacher_admin_write ON public.lessons FOR ALL TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND p.teacher_id = lessons.teacher_id
          )
        )
        WITH CHECK (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND p.teacher_id = lessons.teacher_id
          )
        );
    END IF;
  END IF;

  IF to_regclass('public.homework_tasks') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS authenticated_all_access ON public.homework_tasks';
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'homework_tasks' AND policyname = 'homework_tasks_role_read') THEN
      CREATE POLICY homework_tasks_role_read ON public.homework_tasks FOR SELECT TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND (
              (p.role = 'teacher' AND p.teacher_id = homework_tasks.teacher_id)
              OR (p.role = 'student' AND EXISTS (
                SELECT 1 FROM public.students s WHERE s.id = p.student_id AND s.group_id = homework_tasks.group_id
              ))
              OR (p.role = 'parent' AND EXISTS (
                SELECT 1 FROM public.students s
                WHERE (s.id = p.student_id OR s.id = ANY(COALESCE(p.student_ids, '{}'::uuid[])))
                  AND s.group_id = homework_tasks.group_id
              ))
            )
          )
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'homework_tasks' AND policyname = 'homework_tasks_teacher_admin_write') THEN
      CREATE POLICY homework_tasks_teacher_admin_write ON public.homework_tasks FOR ALL TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND p.teacher_id = homework_tasks.teacher_id
          )
        )
        WITH CHECK (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND p.teacher_id = homework_tasks.teacher_id
          )
        );
    END IF;
  END IF;

  IF to_regclass('public.homework_submissions') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS authenticated_all_access ON public.homework_submissions';
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'homework_submissions' AND policyname = 'homework_submissions_role_read') THEN
      CREATE POLICY homework_submissions_role_read ON public.homework_submissions FOR SELECT TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND (
              (p.role = 'student' AND p.student_id = homework_submissions.student_id)
              OR (p.role = 'parent' AND (p.student_id = homework_submissions.student_id OR homework_submissions.student_id = ANY(COALESCE(p.student_ids, '{}'::uuid[]))))
              OR (p.role = 'teacher' AND EXISTS (
                SELECT 1 FROM public.homework_tasks t WHERE t.id = homework_submissions.task_id AND t.teacher_id = p.teacher_id
              ))
            )
          )
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'homework_submissions' AND policyname = 'homework_submissions_student_insert') THEN
      CREATE POLICY homework_submissions_student_insert ON public.homework_submissions FOR INSERT TO authenticated
        WITH CHECK (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'student' AND p.student_id = homework_submissions.student_id
          )
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'homework_submissions' AND policyname = 'homework_submissions_teacher_grade') THEN
      CREATE POLICY homework_submissions_teacher_grade ON public.homework_submissions FOR UPDATE TO authenticated
        USING (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND EXISTS (
              SELECT 1 FROM public.homework_tasks t WHERE t.id = homework_submissions.task_id AND t.teacher_id = p.teacher_id
            )
          )
        )
        WITH CHECK (
          public.lumos_is_staff_or_manager()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.is_active = true AND p.role = 'teacher' AND EXISTS (
              SELECT 1 FROM public.homework_tasks t WHERE t.id = homework_submissions.task_id AND t.teacher_id = p.teacher_id
            )
          )
        );
    END IF;
  END IF;
END
$$;

-- ============================================================================
-- 8. OPTIONAL PRODUCTION CUTOVER FOR CORE CRM TABLES (EXECUTE AFTER PROVISIONING AUTH USERS)
-- Once every staff/teacher/student/parent account has a row in `public.profiles`,
-- remove legacy `anon_all_*` policies from `teachers, groups, students, payments,
-- attendance, expenses, notifications, calendar_events, center_settings` and enforce
-- branch-scoped `public.lumos_is_staff_or_manager(branch_id)` policies.
-- ============================================================================

NOTIFY pgrst, 'reload schema';

COMMIT;
