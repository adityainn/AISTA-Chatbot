-- AISTA Milestone F3: PostgreSQL Database Schema & Lifecycle Functions
-- Idempotent migration tailored to AISTA's multimodal conversation, creation, usage, and import models.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. User Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. User Preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'dark'
    CHECK (theme IN ('dark', 'light', 'system')),
  preferred_chat_model text,
  preferred_image_model text,
  default_aspect_ratio text NOT NULL DEFAULT '1:1'
    CHECK (default_aspect_ratio IN ('1:1', '16:9', '9:16', '4:3', '3:4')),
  default_image_style text NOT NULL DEFAULT 'None'
    CHECK (default_image_style IN (
      'None',
      'Photorealistic',
      'Cinematic',
      'Digital art',
      'Anime',
      'Illustration',
      'Architectural',
      'Minimalist',
      '3D render'
    )),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  title text NOT NULL CHECK (char_length(title) <= 240),
  pinned boolean NOT NULL DEFAULT false,
  preferred_chat_model_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_pinned_updated
  ON public.conversations (user_id, pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_user_title
  ON public.conversations (user_id, title);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Messages (ordered multimodal turns within conversations)
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content_text text NOT NULL DEFAULT '',
  parts jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_metadata jsonb,
  sequence_order integer NOT NULL DEFAULT 0 CHECK (sequence_order >= 0),
  status text NOT NULL DEFAULT 'completed'
    CHECK (status IN (
      'idle',
      'pending',
      'routing',
      'streaming',
      'generating_image',
      'completed',
      'aborted',
      'error'
    )),
  error_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_order
  ON public.messages (conversation_id, sequence_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_messages_user_created
  ON public.messages (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_messages_updated_at ON public.messages;
CREATE TRIGGER trg_messages_updated_at
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Creations (private AI generated image metadata mapped to private Storage paths)
-- Deletion isolation: deleting a conversation sets conversation_id/message_id to NULL rather than
-- removing gallery creations, preserving AISTA's decoupled My Creations lifecycle.
CREATE TABLE IF NOT EXISTS public.creations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  client_id text NOT NULL,
  scope text NOT NULL DEFAULT 'creation' CHECK (scope IN ('creation', 'thread')),
  prompt text NOT NULL,
  effective_prompt text,
  style text NOT NULL DEFAULT 'None',
  storage_bucket text NOT NULL DEFAULT 'creations',
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  provider text NOT NULL DEFAULT 'cloudflare',
  model text NOT NULL,
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  aspect_ratio text NOT NULL DEFAULT '1:1'
    CHECK (aspect_ratio IN ('1:1', '16:9', '9:16', '4:3', '3:4')),
  duration_ms integer,
  estimated_neurons numeric(10, 2),
  steps integer,
  seed bigint,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_creations_user_scope_created
  ON public.creations (user_id, scope, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_creations_conversation
  ON public.creations (conversation_id)
  WHERE conversation_id IS NOT NULL;

-- 7. Usage Events (append-only provider usage & telemetry records)
CREATE TABLE IF NOT EXISTS public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  category text NOT NULL CHECK (category IN ('chat', 'image', 'intent')),
  input_tokens integer CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens integer CHECK (output_tokens IS NULL OR output_tokens >= 0),
  estimated_neurons numeric(10, 2) CHECK (estimated_neurons IS NULL OR estimated_neurons >= 0),
  outcome text NOT NULL CHECK (outcome IN ('success', 'failed', 'cancelled', 'rate_limited')),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  measurement_source text NOT NULL DEFAULT 'unavailable'
    CHECK (measurement_source IN ('provider_reported', 'estimated', 'unavailable')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_usage_events_user_created
  ON public.usage_events (user_id, created_at DESC);

-- 8. Import Batches (idempotent guest-to-account IndexedDB migration audit trail)
CREATE TABLE IF NOT EXISTS public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('in_progress', 'completed', 'partial_failed', 'failed')),
  threads_total integer NOT NULL DEFAULT 0 CHECK (threads_total >= 0),
  threads_imported integer NOT NULL DEFAULT 0 CHECK (threads_imported >= 0),
  creations_total integer NOT NULL DEFAULT 0 CHECK (creations_total >= 0),
  creations_imported integer NOT NULL DEFAULT 0 CHECK (creations_imported >= 0),
  error_summary text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_import_batches_user_started
  ON public.import_batches (user_id, started_at DESC);

-- 9. Auto-provision profiles & default preferences on new user signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_name text;
  resolved_avatar text;
BEGIN
  resolved_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );
  resolved_avatar := NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), '');

  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, resolved_name, resolved_avatar)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_aista ON auth.users;
CREATE TRIGGER on_auth_user_created_aista
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 10. Authenticated self-account deletion helper (cascades user rows; Storage cleanup runs first via API)
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_id uuid;
BEGIN
  caller_id := auth.uid();
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account';
  END IF;

  DELETE FROM auth.users WHERE id = caller_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- 11. Append-only server/authenticated usage logging helper (prevents UPDATE/DELETE tampering)
CREATE OR REPLACE FUNCTION public.append_usage_event(
  p_request_id text,
  p_provider text,
  p_model text,
  p_category text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_estimated_neurons numeric,
  p_outcome text,
  p_duration_ms integer,
  p_measurement_source text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid;
BEGIN
  caller_id := auth.uid();
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.usage_events (
    user_id,
    request_id,
    provider,
    model,
    category,
    input_tokens,
    output_tokens,
    estimated_neurons,
    outcome,
    duration_ms,
    measurement_source
  )
  VALUES (
    caller_id,
    p_request_id,
    p_provider,
    p_model,
    p_category,
    p_input_tokens,
    p_output_tokens,
    p_estimated_neurons,
    p_outcome,
    p_duration_ms,
    COALESCE(p_measurement_source, 'unavailable')
  )
  ON CONFLICT (user_id, request_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.append_usage_event(text, text, text, text, integer, integer, numeric, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.append_usage_event(text, text, text, text, integer, integer, numeric, text, integer, text) TO authenticated;
