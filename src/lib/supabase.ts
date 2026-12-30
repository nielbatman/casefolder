import { createClient } from '@supabase/supabase-js';

// User's Supabase credentials provided
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://grxxknpoppkgushaympn.supabase.co';
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdyeHhrbnBvcHBrZ3VzaGF5bXBuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIzNzI4NTIsImV4cCI6MjEwNzk0ODg1Mn0.bwrPjjFcs_AiaFujbgmSBhOJaR1s0SLAjYzSpdDt2dM';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export const SUPABASE_SQL_SCHEMA = `-- ========================================================
-- CCPS Case Folder Docket - Supabase Schema & Realtime Setup
-- Caloocan City Police Station (PNP-NPD)
-- Run this in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/grxxknpoppkgushaympn/sql
-- ========================================================

-- 1. Create case_folders table (or add columns if existing)
CREATE TABLE IF NOT EXISTS public.case_folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id TEXT NOT NULL,
    blotter_number TEXT,
    date_committed DATE NOT NULL,
    time_committed TEXT,
    title TEXT NOT NULL,
    victim_name TEXT NOT NULL,
    suspect_name TEXT,
    suspect_status TEXT,
    ioc_name TEXT NOT NULL,
    station TEXT DEFAULT 'Caloocan City Police Station (CCPS)',
    substation_or_section TEXT DEFAULT 'SIDMB',
    barangay TEXT DEFAULT 'Caloocan City',
    incident_location TEXT,
    status TEXT NOT NULL DEFAULT 'Under Investigation' CHECK (status IN ('Under Investigation', 'Cleared', 'Solved', 'Amicably Settled')),
    case_stage TEXT,
    crime_classification TEXT,
    modus TEXT,
    priority TEXT DEFAULT 'Standard',
    category TEXT DEFAULT 'ROBBERY',
    prosecutor_docket_no TEXT,
    summary TEXT,
    pdf_attachments JSONB DEFAULT '[]'::jsonb,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
    created_by_email TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ DEFAULT NULL
);

-- Ensure any existing table has all required columns
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS blotter_number TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS time_committed TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS suspect_name TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS suspect_status TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS station TEXT DEFAULT 'Caloocan City Police Station (CCPS)';
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS substation_or_section TEXT DEFAULT 'SIDMB';
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS barangay TEXT DEFAULT 'Caloocan City';
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS incident_location TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'ROBBERY';
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS case_stage TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS crime_classification TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS modus TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS prosecutor_docket_no TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS pdf_attachments JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid();
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS created_by_email TEXT;
ALTER TABLE public.case_folders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE public.case_folders DROP CONSTRAINT IF EXISTS case_folders_status_check;
ALTER TABLE public.case_folders ADD CONSTRAINT case_folders_status_check CHECK (status IN ('Under Investigation', 'Cleared', 'Solved', 'Amicably Settled'));

-- 2. Indexes for high-speed search and filtering
CREATE INDEX IF NOT EXISTS idx_case_folders_case_id ON public.case_folders (case_id);
ALTER TABLE public.case_folders DROP CONSTRAINT IF EXISTS case_folders_case_id_key;
CREATE INDEX IF NOT EXISTS idx_case_folders_status ON public.case_folders (status);
CREATE INDEX IF NOT EXISTS idx_case_folders_classification ON public.case_folders (crime_classification);
CREATE INDEX IF NOT EXISTS idx_case_folders_modus ON public.case_folders (modus);
CREATE INDEX IF NOT EXISTS idx_case_folders_ioc ON public.case_folders (ioc_name);
CREATE INDEX IF NOT EXISTS idx_case_folders_date ON public.case_folders (date_committed);
CREATE INDEX IF NOT EXISTS idx_case_folders_created_by ON public.case_folders (created_by);
CREATE INDEX IF NOT EXISTS idx_case_folders_deleted ON public.case_folders (deleted_at);

-- 3. Multi-user Profiles & Default Password Tracking
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    full_name TEXT,
    badge_number TEXT,
    role TEXT NOT NULL DEFAULT 'IOC' CHECK (role IN ('IOC', 'Supervisor', 'Admin')),
    must_change_password BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-create profile when admin creates a user in Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    base_username TEXT;
    final_username TEXT;
    initial_role TEXT;
BEGIN
    base_username := LOWER(
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
            SPLIT_PART(NEW.email, '@', 1)
        )
    );
    final_username := base_username;

    IF EXISTS (SELECT 1 FROM public.user_profiles WHERE username = final_username AND id <> NEW.id) THEN
        final_username := base_username || '_' || SUBSTRING(NEW.id::TEXT, 1, 6);
    END IF;

    IF LOWER(NEW.email) IN ('roniel.deguzman@pnp.gov.ph') THEN
        initial_role := 'Admin';
    ELSE
        initial_role := 'IOC';
    END IF;

    INSERT INTO public.user_profiles (id, username, email, full_name, role, must_change_password)
    VALUES (
        NEW.id,
        final_username,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        initial_role,
        NOT COALESCE((NEW.raw_user_meta_data->>'password_changed')::BOOLEAN, false)
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

-- Backfill any existing auth.users into user_profiles
INSERT INTO public.user_profiles (id, username, email, role, must_change_password)
SELECT
    u.id,
    LOWER(COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'username'), ''), SPLIT_PART(u.email, '@', 1)))
        || CASE WHEN ROW_NUMBER() OVER (PARTITION BY LOWER(COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'username'), ''), SPLIT_PART(u.email, '@', 1))) ORDER BY u.created_at) > 1
           THEN '_' || SUBSTRING(u.id::TEXT, 1, 6) ELSE '' END,
    u.email,
    CASE WHEN LOWER(u.email) IN ('roniel.deguzman@pnp.gov.ph') THEN 'Admin' ELSE 'IOC' END,
    NOT COALESCE((u.raw_user_meta_data->>'password_changed')::BOOLEAN, false)
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- Ensure designated primary admin has Admin role
UPDATE public.user_profiles
SET role = 'Admin', updated_at = NOW()
WHERE LOWER(email) IN ('roniel.deguzman@pnp.gov.ph');

-- Helper function: checks if current authenticated user is an Admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profiles
        WHERE id = auth.uid()
          AND role = 'Admin'
    )
    OR LOWER(COALESCE(auth.jwt()->>'email', '')) IN ('roniel.deguzman@pnp.gov.ph');
$$;

-- Prevent regular users from escalating their own role
CREATE OR REPLACE FUNCTION public.protect_user_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            RAISE EXCEPTION 'Only administrators can change user roles.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_profile_role ON public.user_profiles;
CREATE TRIGGER trg_protect_user_profile_role
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_user_profile_role();

-- Enforce ownership on case_folders (prevents spoofing or transferring created_by)
CREATE OR REPLACE FUNCTION public.enforce_case_folder_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF auth.uid() IS NOT NULL THEN
            NEW.created_by := auth.uid();
            NEW.created_by_email := COALESCE(NULLIF(TRIM(NEW.created_by_email), ''), auth.jwt()->>'email');
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
            NEW.created_by := OLD.created_by;
            NEW.created_by_email := OLD.created_by_email;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_case_folder_ownership ON public.case_folders;
CREATE TRIGGER trg_enforce_case_folder_ownership
    BEFORE INSERT OR UPDATE ON public.case_folders
    FOR EACH ROW EXECUTE FUNCTION public.enforce_case_folder_ownership();

-- Resolve username or email to login email safely
CREATE OR REPLACE FUNCTION public.resolve_login_email(p_identifier TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    cleaned TEXT := LOWER(TRIM(p_identifier));
    resolved_email TEXT;
BEGIN
    IF cleaned = '' OR cleaned IS NULL THEN
        RETURN NULL;
    END IF;

    IF POSITION('@' IN cleaned) > 0 THEN
        RETURN cleaned;
    END IF;

    SELECT up.email INTO resolved_email
    FROM public.user_profiles up
    WHERE LOWER(up.username) = cleaned
    LIMIT 1;

    IF resolved_email IS NULL THEN
        SELECT u.email INTO resolved_email
        FROM auth.users u
        WHERE LOWER(COALESCE(u.raw_user_meta_data->>'username', SPLIT_PART(u.email, '@', 1))) = cleaned
        LIMIT 1;
    END IF;

    RETURN resolved_email;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_login_email(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(TEXT) TO anon, authenticated;

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.case_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- Remove insecure public/anon policies
DROP POLICY IF EXISTS "Allow anon select case_folders" ON public.case_folders;
DROP POLICY IF EXISTS "Allow anon insert case_folders" ON public.case_folders;
DROP POLICY IF EXISTS "Allow anon update case_folders" ON public.case_folders;
DROP POLICY IF EXISTS "Allow anon delete case_folders" ON public.case_folders;

-- Require authenticated session with verified Google Authenticator MFA (AAL2)
-- View & Create: All AAL2 authenticated users
-- Edit & Delete: Only the case owner (created_by = auth.uid()) or an Admin
DROP POLICY IF EXISTS "Allow authenticated aal2 select case_folders" ON public.case_folders;
CREATE POLICY "Allow authenticated aal2 select case_folders" ON public.case_folders
    FOR SELECT TO authenticated
    USING ((auth.jwt()->>'aal') = 'aal2');

DROP POLICY IF EXISTS "Allow authenticated aal2 insert case_folders" ON public.case_folders;
CREATE POLICY "Allow authenticated aal2 insert case_folders" ON public.case_folders
    FOR INSERT TO authenticated
    WITH CHECK (
        (auth.jwt()->>'aal') = 'aal2'
        AND (created_by IS NULL OR created_by = auth.uid())
    );

DROP POLICY IF EXISTS "Allow authenticated aal2 update case_folders" ON public.case_folders;
CREATE POLICY "Allow authenticated aal2 update case_folders" ON public.case_folders
    FOR UPDATE TO authenticated
    USING (
        (auth.jwt()->>'aal') = 'aal2'
        AND (created_by = auth.uid() OR public.is_admin())
    )
    WITH CHECK (
        (auth.jwt()->>'aal') = 'aal2'
        AND (created_by = auth.uid() OR public.is_admin())
    );

DROP POLICY IF EXISTS "Allow authenticated aal2 delete case_folders" ON public.case_folders;
CREATE POLICY "Allow authenticated aal2 delete case_folders" ON public.case_folders
    FOR DELETE TO authenticated
    USING (
        (auth.jwt()->>'aal') = 'aal2'
        AND (created_by = auth.uid() OR public.is_admin())
    );

-- User profiles: users read/update own profile; Admins can view & manage all user roles
DROP POLICY IF EXISTS "Users read own profile" ON public.user_profiles;
CREATE POLICY "Users read own profile" ON public.user_profiles
    FOR SELECT TO authenticated
    USING (
        auth.uid() = id
        OR ((auth.jwt()->>'aal') = 'aal2' AND public.is_admin())
    );

DROP POLICY IF EXISTS "Users update own profile" ON public.user_profiles;
CREATE POLICY "Users update own profile" ON public.user_profiles
    FOR UPDATE TO authenticated
    USING (
        auth.uid() = id
        OR ((auth.jwt()->>'aal') = 'aal2' AND public.is_admin())
    )
    WITH CHECK (
        auth.uid() = id
        OR ((auth.jwt()->>'aal') = 'aal2' AND public.is_admin())
    );

-- 5. Enable Realtime Sync across devices
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.case_folders;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;

-- 6. Create private storage bucket for case PDFs (accessed via signed URLs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('case-folders', 'case-folders', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- 7. Storage bucket policies restricted to authenticated AAL2 owner/Admin
DROP POLICY IF EXISTS "Allow public uploads to case-folders" ON storage.objects;
DROP POLICY IF EXISTS "Allow public view from case-folders" ON storage.objects;
DROP POLICY IF EXISTS "Allow public update to case-folders" ON storage.objects;
DROP POLICY IF EXISTS "Allow public delete from case-folders" ON storage.objects;

DROP POLICY IF EXISTS "Allow authenticated aal2 uploads to case-folders" ON storage.objects;
CREATE POLICY "Allow authenticated aal2 uploads to case-folders" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'case-folders' AND (auth.jwt()->>'aal') = 'aal2');

DROP POLICY IF EXISTS "Allow authenticated aal2 view from case-folders" ON storage.objects;
CREATE POLICY "Allow authenticated aal2 view from case-folders" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'case-folders'
        AND (auth.jwt()->>'aal') = 'aal2'
        AND (owner = auth.uid() OR public.is_admin())
    );

DROP POLICY IF EXISTS "Allow authenticated aal2 update to case-folders" ON storage.objects;
CREATE POLICY "Allow authenticated aal2 update to case-folders" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'case-folders'
        AND (auth.jwt()->>'aal') = 'aal2'
        AND (owner = auth.uid() OR public.is_admin())
    );

DROP POLICY IF EXISTS "Allow authenticated aal2 delete from case-folders" ON storage.objects;
CREATE POLICY "Allow authenticated aal2 delete from case-folders" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'case-folders'
        AND (auth.jwt()->>'aal') = 'aal2'
        AND (owner = auth.uid() OR public.is_admin())
    );
`;

/**
 * Checks whether the Supabase table 'case_folders' exists and is accessible.
 */
export async function checkSupabaseConnection(): Promise<{ connected: boolean; hasTable: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('case_folders')
      .select('id')
      .limit(1);

    if (error) {
      if (error.code === '42P01' || error.message.includes('relation "public.case_folders" does not exist')) {
        return { connected: true, hasTable: false, error: 'Table case_folders not yet created in Supabase.' };
      }
      if (error.code === '42501') {
        return { connected: true, hasTable: true, error: 'RLS active: AAL2 MFA login required.' };
      }
      return { connected: false, hasTable: false, error: error.message };
    }

    return { connected: true, hasTable: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { connected: false, hasTable: false, error: message };
  }
}
