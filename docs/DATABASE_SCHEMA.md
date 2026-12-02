# AISTA — PostgreSQL Database Schema & RLS Policies

Version-controlled SQL migrations live in [`supabase/migrations/`](../supabase/migrations/):

- [`202612030001_milestone_f_schema.sql`](../supabase/migrations/202612030001_milestone_f_schema.sql) — Tables, foreign keys, indexes, `updated_at` triggers, new-user profile provisioning trigger, `delete_own_account()`, and `append_usage_event()`.
- [`202612030002_milestone_f_rls_and_storage.sql`](../supabase/migrations/202612030002_milestone_f_rls_and_storage.sql) — Row Level Security policies across all 7 tables and the private `creations` Storage bucket.

## 1. Entities & Relationships

| Table | Purpose | Primary Key | Owner / Isolation Key |
| :--- | :--- | :--- | :--- |
| `public.profiles` | Display name, avatar URL, timestamps | `id uuid` -> `auth.users(id)` | `auth.uid() = id` |
| `public.user_preferences` | Theme, default chat/image models, ratio & style | `user_id uuid` -> `auth.users(id)` | `auth.uid() = user_id` |
| `public.conversations` | Thread metadata (`client_id`, title, pinned) | `id uuid` (`UNIQUE(user_id, client_id)`) | `auth.uid() = user_id` |
| `public.messages` | Ordered multimodal message parts & status | `id uuid` (`UNIQUE(conversation_id, client_id)`) | `auth.uid() = user_id` + parent ownership check |
| `public.creations` | Private storage path, image specs, decoupled chat FK (`ON DELETE SET NULL`) | `id uuid` (`UNIQUE(user_id, client_id)`) | `auth.uid() = user_id` + path prefix check |
| `public.usage_events` | Immutable usage/token/Neuron audit log (`idempotent request_id`) | `id uuid` (`UNIQUE(user_id, request_id)`) | `SELECT` own rows only; `INSERT/UPDATE/DELETE` revoked from clients |
| `public.import_batches` | Idempotent guest-to-account IndexedDB migration logs | `id uuid` (`UNIQUE(user_id, idempotency_key)`) | `auth.uid() = user_id` |

## 2. Row Level Security Summary

- **Strict per-user ownership:** Every table enables `ROW LEVEL SECURITY` (`SELECT`, `INSERT`, `UPDATE`, `DELETE` scoped to `auth.uid()`).
- **Relational ownership checks:** `public.messages` and `public.creations` additionally verify via `EXISTS (SELECT 1 FROM public.conversations c ...)` that callers cannot attach messages or image metadata to another user's `conversation_id`.
- **Path ownership checks:** `public.creations` requires `storage_path LIKE auth.uid()::text || '/%'`.
- **Immutable Usage Records:** Direct client `INSERT`, `UPDATE`, and `DELETE` are revoked on `public.usage_events` for `anon` and `authenticated` roles; writes flow through server-side usage reconciliation (`append_usage_event` / optional admin key) while users can only read their own rows.
- **Private Storage Bucket (`creations`):** Configured with `public = false`, `15 MB` file size limit, MIME allowlist (`image/png`, `image/jpeg`, `image/webp`), and folder-prefix policies checking `(storage.foldername(name))[1] = auth.uid()::text`.

## 3. Applying Migrations

Because local development uses only the publishable key without database admin credentials stored in `.env.local`, apply the migrations via Supabase Dashboard SQL Editor (or `supabase db push` with your project linked):

1. Open **Supabase Dashboard -> SQL Editor -> New query**.
2. Paste and run [`202612030001_milestone_f_schema.sql`](../supabase/migrations/202612030001_milestone_f_schema.sql).
3. Paste and run [`202612030002_milestone_f_rls_and_storage.sql`](../supabase/migrations/202612030002_milestone_f_rls_and_storage.sql).
4. Verify in **Authentication -> URL Configuration** that `http://localhost:3000/auth/callback` is listed under **Redirect URLs**.
