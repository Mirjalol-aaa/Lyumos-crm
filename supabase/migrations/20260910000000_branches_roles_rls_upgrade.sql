-- ============================================================================
-- LUMOS CRM & LMS — BACKWARD-COMPATIBLE MULTI-BRANCH, ROLE & AUDIT UPGRADE
-- Review and apply manually via Supabase Dashboard / CLI. Do not auto-reset tables.
-- ============================================================================

BEGIN;

-- 1. BRANCHES (Filiallar / Markazlar)
CREATE TABLE IF NOT EXISTS public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE,
  name text NOT NULL,
  city text NOT NULL,
  address text NOT NULL,
  phone text,
  manager_name text,
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Planned', 'Renovation', 'Inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. COURSES (O'quv kurslari katalogi)
CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE,
  title text NOT NULL,
  category text NOT NULL,
  level text NOT NULL,
  duration_months integer NOT NULL DEFAULT 6 CHECK (duration_months > 0),
  lessons_count integer NOT NULL DEFAULT 24 CHECK (lessons_count > 0),
  price_per_month numeric NOT NULL DEFAULT 0 CHECK (price_per_month >= 0),
  description text,
  syllabus jsonb NOT NULL DEFAULT '[]'::jsonb,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. APPLICATIONS (Sayt orqali kelgan qabul va sinov darsi arizalari)
CREATE TABLE IF NOT EXISTS public.applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  course text,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Yangi' CHECK (status IN ('Yangi', 'Bog‘lanildi', 'Sinov darsida', 'Qabul qilindi', 'Rad etildi')),
  notes text,
  source text DEFAULT 'website',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_name text NOT NULL,
  role text NOT NULL,
  action text NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'PAYMENT', 'GRADE')),
  target_entity text NOT NULL,
  details text NOT NULL,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. OPTIONAL BACKWARD-COMPATIBLE BRANCH ISOLATION COLUMNS ON EXISTING TABLES
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS student_ids uuid[] DEFAULT '{}'::uuid[];

ALTER TABLE IF EXISTS public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE IF EXISTS public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('super_admin', 'admin', 'manager', 'teacher', 'student', 'parent'));

ALTER TABLE IF EXISTS public.teachers ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.groups   ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.students ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.payments ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.expenses ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.attendance ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;

-- 6. SECURITY HELPER FUNCTIONS (for branch & role RLS enforcement)
CREATE OR REPLACE FUNCTION public.lumos_current_profile()
RETURNS TABLE(role text, branch_id uuid, teacher_id uuid, student_id uuid, student_ids uuid[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role, p.branch_id, p.teacher_id, p.student_id, COALESCE(p.student_ids, '{}'::uuid[])
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;
$$;

-- Enable RLS on new tables
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public courses read and public application submission (write-only insert for leads)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'courses' AND policyname = 'public_read_courses') THEN
    CREATE POLICY public_read_courses ON public.courses FOR SELECT TO anon, authenticated USING (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'applications' AND policyname = 'public_submit_applications') THEN
    CREATE POLICY public_submit_applications ON public.applications FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'branches' AND policyname = 'authenticated_read_branches') THEN
    CREATE POLICY authenticated_read_branches ON public.branches FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'branches' AND policyname = 'admins_manage_branches') THEN
    CREATE POLICY admins_manage_branches ON public.branches FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'admin')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'admin')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'applications' AND policyname = 'staff_manage_applications') THEN
    CREATE POLICY staff_manage_applications ON public.applications FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'admin', 'manager')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'admin', 'manager')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'audit_logs' AND policyname = 'admins_read_audit_logs') THEN
    CREATE POLICY admins_read_audit_logs ON public.audit_logs FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'admin')));
  END IF;
END
$$;

-- NOTE FOR PRODUCTION CUTOVER (after creating Supabase Auth users + profiles rows):
-- 1. Drop permissive `anon_all_*` policies across core tables.
-- 2. Replace broad `authenticated_all_access` policies with role/branch policies using `lumos_current_profile()`.

NOTIFY pgrst, 'reload schema';

COMMIT;
