-- AISTA Milestone F4 & F7: Row Level Security (RLS) & Private Storage Bucket Policies
-- Enforces strict per-user isolation at PostgreSQL and Supabase Storage layers.

-- =============================================================================
-- 1. Enable RLS across all user-owned tables
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 2. Profiles Policies
-- =============================================================================
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_delete_own ON public.profiles;
CREATE POLICY profiles_delete_own ON public.profiles
  FOR DELETE TO authenticated
  USING (auth.uid() = id);

-- =============================================================================
-- 3. User Preferences Policies
-- =============================================================================
DROP POLICY IF EXISTS user_preferences_select_own ON public.user_preferences;
CREATE POLICY user_preferences_select_own ON public.user_preferences
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_preferences_insert_own ON public.user_preferences;
CREATE POLICY user_preferences_insert_own ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_preferences_update_own ON public.user_preferences;
CREATE POLICY user_preferences_update_own ON public.user_preferences
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_preferences_delete_own ON public.user_preferences;
CREATE POLICY user_preferences_delete_own ON public.user_preferences
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 4. Conversations Policies
-- =============================================================================
DROP POLICY IF EXISTS conversations_select_own ON public.conversations;
CREATE POLICY conversations_select_own ON public.conversations
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS conversations_insert_own ON public.conversations;
CREATE POLICY conversations_insert_own ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS conversations_update_own ON public.conversations;
CREATE POLICY conversations_update_own ON public.conversations
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS conversations_delete_own ON public.conversations;
CREATE POLICY conversations_delete_own ON public.conversations
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 5. Messages Policies (verifies both user_id AND conversation ownership)
-- =============================================================================
DROP POLICY IF EXISTS messages_select_own ON public.messages;
CREATE POLICY messages_select_own ON public.messages
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS messages_insert_own ON public.messages;
CREATE POLICY messages_insert_own ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS messages_update_own ON public.messages;
CREATE POLICY messages_update_own ON public.messages
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS messages_delete_own ON public.messages;
CREATE POLICY messages_delete_own ON public.messages
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 6. Creations Policies (ownership + conversation ownership + user-scoped path)
-- =============================================================================
DROP POLICY IF EXISTS creations_select_own ON public.creations;
CREATE POLICY creations_select_own ON public.creations
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS creations_insert_own ON public.creations;
CREATE POLICY creations_insert_own ON public.creations
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE (auth.uid()::text || '/%')
    AND (
      conversation_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = conversation_id AND c.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS creations_update_own ON public.creations;
CREATE POLICY creations_update_own ON public.creations
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE (auth.uid()::text || '/%')
  );

DROP POLICY IF EXISTS creations_delete_own ON public.creations;
CREATE POLICY creations_delete_own ON public.creations
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 7. Usage Events Policies (read own records; direct mutation prevented)
-- =============================================================================
REVOKE INSERT, UPDATE, DELETE ON public.usage_events FROM anon, authenticated;

DROP POLICY IF EXISTS usage_events_select_own ON public.usage_events;
CREATE POLICY usage_events_select_own ON public.usage_events
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 8. Import Batches Policies
-- =============================================================================
DROP POLICY IF EXISTS import_batches_select_own ON public.import_batches;
CREATE POLICY import_batches_select_own ON public.import_batches
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS import_batches_insert_own ON public.import_batches;
CREATE POLICY import_batches_insert_own ON public.import_batches
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS import_batches_update_own ON public.import_batches;
CREATE POLICY import_batches_update_own ON public.import_batches
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS import_batches_delete_own ON public.import_batches;
CREATE POLICY import_batches_delete_own ON public.import_batches
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 9. Private Supabase Storage Bucket ('creations') & Ownership Policies
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creations',
  'creations',
  false,
  15728640,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 15728640,
      allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS creations_bucket_select_own ON storage.objects;
CREATE POLICY creations_bucket_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS creations_bucket_insert_own ON storage.objects;
CREATE POLICY creations_bucket_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS creations_bucket_update_own ON storage.objects;
CREATE POLICY creations_bucket_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS creations_bucket_delete_own ON storage.objects;
CREATE POLICY creations_bucket_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
