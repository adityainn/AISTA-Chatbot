# AISTA — Cloud Persistence, Private Storage & Guest Migration

AISTA preserves guest browser persistence via IndexedDB while transparently switching signed-in accounts to authenticated Supabase PostgreSQL and private Supabase Storage.

## 1. Dual Repository & Storage Isolation

Controlled by `useWorkspaceStore` ([src/stores/workspace-store.ts](../src/stores/workspace-store.ts)):

- **Guest Mode (`authUserId === null`):** Uses `IndexedDbConversationRepository` and `IndexedDbCreationStorage` against local `aista_workspace` v2 IndexedDB stores.
- **Authenticated Cloud Mode (`authUserId !== null`):** Uses `SupabaseConversationRepository` ([src/lib/persistence/supabase-repository.ts](../src/lib/persistence/supabase-repository.ts)) and `SupabaseCreationStorage` ([src/lib/storage/supabase-creations.ts](../src/lib/storage/supabase-creations.ts)) routed through server-verified Next.js API handlers ([/api/conversations](../src/app/api/conversations/route.ts), [/api/creations](../src/app/api/creations/route.ts), [/api/preferences](../src/app/api/preferences/route.ts)).
- **Zero Cross-Account Cache Leakage:** `syncAuthAccount()` aborts in-flight streams, revokes cached Object URLs (`revokeAllObjectUrls()`), clears in-memory threads/creations/drafts, and scopes draft keys per user (`user:${userId}:...`) whenever auth state changes.

## 2. Controlled Stream Finalization Lifecycle

Streamed assistant chunks stay in client memory during active SSE streaming (`@ai-sdk/react` `useChat`) and are persisted once at user submit (`status === "submitted"`) and once at terminal completion (`onFinish` / `onError` / `Stop`). Binary/ephemeral URLs (`blob:` / `data:`) are stripped by `sanitizePartsForCloudStorage()` prior to PostgreSQL JSONB storage and re-hydrated server-side via short-lived (`900s`) signed Storage URLs.

## 3. Private Cloud Image Storage (`creations` Bucket)

- All uploaded images pass magic-byte signature validation (`decodeAndValidateBase64Image`, PNG/JPEG/WebP, `<= 15 MB`) and per-user storage quota enforcement (`AISTA_MAX_STORAGE_BYTES_PER_USER`, default `100 MB`).
- Objects are stored in private bucket `creations` (`public = false`) under `${userId}/${scope}/${safeClientId}.${ext}`.
- Database insert failures trigger immediate Storage object cleanup to avoid orphaned blobs.
- [`ResilientImage`](../src/components/ui/resilient-image.tsx) renews expired signed URLs once automatically via `POST /api/creations/[id]`.
- Downloads use Blob fetching in `triggerImageDownload()` cleanly bypassing cross-origin `<a download>` restrictions, alongside authenticated streaming at `GET /api/creations/[id]/download`.

## 4. Consent-Based Guest-to-Account Migration (Phase F6)

Implemented in [src/lib/persistence/guest-migration.ts](../src/lib/persistence/guest-migration.ts), [src/app/api/import/route.ts](../src/app/api/import/route.ts), and [src/components/auth/guest-import-dialog.tsx](../src/components/auth/guest-import-dialog.tsx):

1. On sign-in, compares local IndexedDB `threads` and `creations` against `/api/import` cloud `client_id` records.
2. Shows an explicit consent dialog listing exact local counts without uploading anything silently.
3. Uploads accepted conversations, inline thread images, and creations sequentially with real percentage progress, deterministic idempotency keys tracked in `public.import_batches`, and safe partial failure retry.
4. Preserves original local IndexedDB data untouched (`never auto-deletes`).
