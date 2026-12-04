-- ============================================================================
-- مشروع بصيرة (BASIRA) — سكربت قاعدة البيانات الموحد لـ Supabase
-- قابل لإعادة التشغيل بأمان (Idempotent) ويحدّث الجداول والأعمدة والسياسات
-- يُنفّذ هذا الملف كاملاً داخل Supabase SQL Editor
-- ============================================================================

-- 1. الامتدادات اللازمة
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. دالة تحديث حقل updated_at تلقائياً
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. جدول الملفات الشخصية (profiles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT DEFAULT '',
  full_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  age INTEGER CHECK (age IS NULL OR (age >= 15 AND age <= 100)),
  marital_status TEXT DEFAULT '',
  children_preset TEXT DEFAULT '',
  children_ages TEXT DEFAULT '',
  children_manual_note TEXT DEFAULT '',
  education_level TEXT DEFAULT '',
  education_year TEXT DEFAULT '',
  education_custom TEXT DEFAULT '',
  child_age_stage TEXT DEFAULT '2-4',
  daily_reminders BOOLEAN NOT NULL DEFAULT TRUE,
  role TEXT NOT NULL DEFAULT 'parent' CHECK (role IN ('parent', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ضمان وجود كل الأعمدة حتى لو كان الجدول موجوداً مسبقاً بنسخة أقدم
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age INTEGER;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS marital_status TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS children_preset TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS children_ages TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS children_manual_note TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS education_level TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS education_year TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS education_custom TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS child_age_stage TEXT DEFAULT '2-4';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS daily_reminders BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'parent';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- دالة التحقق من صلاحية الأدمن بدون recursion في RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- منع غير الأدمن من ترقية دورهم إلى admin
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    NEW.role := OLD.role;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_role();

-- إنشاء/ربط الحساب تلقائياً في profiles عند أول دخول (بريد أو Google OAuth)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
BEGIN
  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    ''
  );

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    v_name,
    'parent'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. جدول المنشورات والأنشطة والمقالات (posts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_type TEXT NOT NULL CHECK (page_type IN ('mom2', 'kids2')),
  section_key TEXT NOT NULL CHECK (
    section_key IN (
      'physical', 'emotional', 'cognitive', 'social',
      'growth', 'activities', 'safety', 'faq'
    )
  ),
  title TEXT NOT NULL,
  excerpt TEXT DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS page_type TEXT;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS section_key TEXT;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS excerpt TEXT DEFAULT '';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT '';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_posts_page_section
  ON public.posts (page_type, section_key, is_published, published_at DESC);

CREATE OR REPLACE FUNCTION public.sync_post_publish_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'published' THEN
    NEW.is_published := TRUE;
    IF NEW.published_at IS NULL THEN
      NEW.published_at := NOW();
    END IF;
  ELSIF NEW.status = 'draft' THEN
    NEW.is_published := FALSE;
  ELSIF NEW.is_published IS TRUE THEN
    NEW.status := 'published';
    IF NEW.published_at IS NULL THEN
      NEW.published_at := NOW();
    END IF;
  ELSE
    NEW.status := 'draft';
    NEW.is_published := FALSE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_sync_publish ON public.posts;
CREATE TRIGGER trg_posts_sync_publish
  BEFORE INSERT OR UPDATE ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_post_publish_fields();

DROP TRIGGER IF EXISTS trg_posts_updated_at ON public.posts;
CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. جدول الحجوزات والمواعيد (bookings)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  booking_time TEXT NOT NULL,
  service_type TEXT NOT NULL,
  service_title TEXT NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'confirmed', 'rescheduled', 'cancelled', 'rejected')
  ),
  admin_note TEXT DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS booking_date DATE;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS booking_time TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS service_type TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS service_title TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS admin_note TEXT DEFAULT '';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_bookings_user_date
  ON public.bookings (user_id, booking_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_status_date
  ON public.bookings (status, booking_date DESC);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- حماية حقول الحجز عندما يقوم المستخدم العادي بإلغاء حجزه بنفسه
CREATE OR REPLACE FUNCTION public.protect_user_booking_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.user_id <> OLD.user_id
       OR NEW.booking_date <> OLD.booking_date
       OR NEW.booking_time <> OLD.booking_time
       OR NEW.service_type <> OLD.service_type
       OR NEW.service_title <> OLD.service_title
       OR COALESCE(NEW.admin_note, '') <> COALESCE(OLD.admin_note, '')
       OR NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Users can only cancel their own bookings';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_booking_cancel ON public.bookings;
CREATE TRIGGER trg_protect_user_booking_cancel
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_booking_cancel();

-- ============================================================================
-- 6. جدول سجل نشاط المستخدم (user_activities)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'بصيرة',
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_activities ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_activities ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.user_activities ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'بصيرة';
ALTER TABLE public.user_activities ADD COLUMN IF NOT EXISTS details JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.user_activities ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_user_activities_user_created
  ON public.user_activities (user_id, created_at DESC);

-- ============================================================================
-- 7. دالة آمنة لحذف المستخدم نهائياً من قبل الأدمن (auth.users + profiles)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_delete_user(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can delete users';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user id is required';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Admin cannot delete own active account';
  END IF;

  DELETE FROM auth.users WHERE id = target_user_id;
  DELETE FROM public.profiles WHERE id = target_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;

-- ============================================================================
-- 8. تفعيل Row Level Security (RLS) وسياسات الأمان الصارمة
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activities ENABLE ROW LEVEL SECURITY;

-- سياسات profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (
    (auth.uid() = id AND role = 'parent')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles FOR DELETE
  USING (public.is_admin() AND id <> auth.uid());

-- سياسات posts
DROP POLICY IF EXISTS "posts_select_published_or_admin" ON public.posts;
CREATE POLICY "posts_select_published_or_admin"
  ON public.posts FOR SELECT
  USING ((is_published = TRUE AND status = 'published') OR public.is_admin());

DROP POLICY IF EXISTS "posts_insert_admin_only" ON public.posts;
CREATE POLICY "posts_insert_admin_only"
  ON public.posts FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "posts_update_admin_only" ON public.posts;
CREATE POLICY "posts_update_admin_only"
  ON public.posts FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "posts_delete_admin_only" ON public.posts;
CREATE POLICY "posts_delete_admin_only"
  ON public.posts FOR DELETE
  USING (public.is_admin());

-- سياسات bookings
DROP POLICY IF EXISTS "bookings_select_own_or_admin" ON public.bookings;
CREATE POLICY "bookings_select_own_or_admin"
  ON public.bookings FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "bookings_insert_own_or_admin" ON public.bookings;
CREATE POLICY "bookings_insert_own_or_admin"
  ON public.bookings FOR INSERT
  WITH CHECK (
    (auth.uid() = user_id AND status = 'pending')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "bookings_update_admin_only" ON public.bookings;
DROP POLICY IF EXISTS "bookings_update_admin_or_own_cancel" ON public.bookings;
CREATE POLICY "bookings_update_admin_or_own_cancel"
  ON public.bookings FOR UPDATE
  USING (public.is_admin() OR auth.uid() = user_id)
  WITH CHECK (public.is_admin() OR (auth.uid() = user_id AND status = 'cancelled'));

DROP POLICY IF EXISTS "bookings_delete_admin_only" ON public.bookings;
CREATE POLICY "bookings_delete_admin_only"
  ON public.bookings FOR DELETE
  USING (public.is_admin());

-- سياسات user_activities
DROP POLICY IF EXISTS "activities_select_own_or_admin" ON public.user_activities;
CREATE POLICY "activities_select_own_or_admin"
  ON public.user_activities FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "activities_insert_own_or_admin" ON public.user_activities;
CREATE POLICY "activities_insert_own_or_admin"
  ON public.user_activities FOR INSERT
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "activities_delete_own_or_admin" ON public.user_activities;
CREATE POLICY "activities_delete_own_or_admin"
  ON public.user_activities FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- ============================================================================
-- 9. تفعيل البث اللحظي (Realtime)
-- ============================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_activities;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- ============================================================================
-- 10. حاويات التخزين (Storage Buckets) وسياسات الوصول
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'post-images',
  'post-images',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-files',
  'user-files',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 5242880;

DROP POLICY IF EXISTS "post_images_public_read" ON storage.objects;
CREATE POLICY "post_images_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'post-images');

DROP POLICY IF EXISTS "post_images_admin_insert" ON storage.objects;
CREATE POLICY "post_images_admin_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'post-images' AND public.is_admin());

DROP POLICY IF EXISTS "post_images_admin_update" ON storage.objects;
CREATE POLICY "post_images_admin_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'post-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'post-images' AND public.is_admin());

DROP POLICY IF EXISTS "post_images_admin_delete" ON storage.objects;
CREATE POLICY "post_images_admin_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'post-images' AND public.is_admin());

DROP POLICY IF EXISTS "user_files_read_own_or_admin" ON storage.objects;
CREATE POLICY "user_files_read_own_or_admin"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'user-files'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "user_files_insert_own" ON storage.objects;
CREATE POLICY "user_files_insert_own"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'user-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "user_files_delete_own_or_admin" ON storage.objects;
CREATE POLICY "user_files_delete_own_or_admin"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'user-files'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- ============================================================================
-- 11. مزامنة الحسابات المسجلة مسبقاً وتحديث Schema Cache في PostgREST
-- ============================================================================
INSERT INTO public.profiles (id, email, full_name, role)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''), NULLIF(TRIM(u.raw_user_meta_data ->> 'name'), ''), ''),
  'parent'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- ملاحظة تعيين الأدمن:
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@example.com';
-- ============================================================================
