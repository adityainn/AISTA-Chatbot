# AISTA — System Architecture

## 1. Modular Monolith Design

AISTA separates browser UI, HTTP boundaries, multimodal orchestration, providers, security, and local Blob storage:

```text
Browser UI (Client Components)
  ├── ThemeProvider / AuthProvider / ThemeToggle
  ├── Auth Interfaces (/login, /signup, /forgot-password, /reset-password)
  ├── Layout Shell (WorkspaceShell, AppSidebar, RightPanel, UserProfileMenu, GuestImportDialog)
  ├── Chat Workspace (WelcomeScreen, ActiveChatSession, memoized MessageItem, GeneratedImageMessage, ImageLightbox)
  ├── Lazy DynamicCodeBlock (shiki/bundle/web codeToTokens via next/dynamic + bounded token cache)
  └── AI Images Studio, Gallery & Protected Account Settings (/images, /creations, /explore, /library, /settings)
          │
          ▼  (Next.js 16 src/proxy.ts SSR Cookie Refresh & Optimistic Protection)
Next.js App Router Route Handlers (Server-Only Auth + Request Validation)
  ├── POST /api/intent                  (MultimodalIntentRouter + Upstash distributed RPM)
  ├── POST /api/chat                    (Vercel AI SDK streamText + GroqChatAdapter + Upstash + Usage Events)
  ├── POST /api/images                  (CloudflareImageAdapter + magic-byte validation + Upstash + Usage Events)
  ├── GET  /api/health/models           (Non-secret readiness & quota backend telemetry)
  ├── /api/auth/session, /auth/*        (Supabase SSR getUser() session verification & callbacks)
  ├── /api/conversations/**             (SupabaseConversationRepository backend, RLS-protected)
  ├── /api/creations/**                 (Private Storage upload, signed URLs, & streaming downloads)
  ├── /api/import & /api/preferences    (Idempotent guest migration batches & synced user preferences)
  └── /api/usage & /api/account/**      (Upstash + DB usage analytics, JSON export, & auditable deletion)
          │
          ▼
Persistence, Cloud Infrastructure & Security Layer (src/lib/)
  ├── Supabase SSR Auth, Cloud Store, Private Storage Bucket (`creations`) & SQL Migrations (`supabase/migrations/`)
  ├── Upstash Redis Distributed Quotas, Atomic Concurrency & Idempotent Reconciliation (`src/lib/security/distributed-quota.ts`)
  ├── Security Guards, Image Safety & Schema Validation (`src/lib/security/`, `src/lib/validation/`)
  ├── AISTA System Intelligence, Chronological Context Budget Manager & Model Registry (`src/lib/ai/`)
  ├── Providers (GroqChatAdapter via @ai-sdk/groq, CloudflareImageAdapter via Workers AI REST)
  └── Dual Client Storage: IndexedDB v2 Guest Mode (`aista_workspace`) + Authenticated Cloud Mode (`Supabase*`)
```

## 2. Multimodal Routing & Blob Storage Lifecycle

1. **Intent Routing:** Explicit Image Mode bypasses `/api/intent` cleanly and invokes `POST /api/images`. In standard mode, `POST /api/intent` resolves obvious queries in `<1ms` fast-path and uses Groq (`openai/gpt-oss-20b`) or heuristic fallback for contextual/ambiguous requests.
2. **Inline Chat vs. Studio Image Generation:** Both `ActiveChatSession` and `ImageStudio` share `generateImageRequest()` (`src/lib/ai/multimodal-client.ts`) calling `POST /api/images` with an `AbortController` and honest status progression (*Preparing your image...* -> *Generating...* -> *Ready*).
3. **Storage & Deletion Isolation (IndexedDB `aista_workspace` v2):**
   - `threads` stores lightweight message metadata; ephemeral `blob:` URLs are stripped prior to persistence and base64 blobs are never duplicated inside JSON thread records.
   - `thread_images` stores native `Blob` binaries for inline chat images, hydrated on startup into cached `URL.createObjectURL` handles (`thread` scope).
   - `creations` stores independent `Blob` binaries and creation metadata for `/creations` (`creation` scope). Deleting a creation from *My Creations* revokes only the `creation` Object URL and preserves `thread_images`; deleting a conversation cleans up `thread_images` while preserving *My Creations*.
4. **Conversational Continuity Without Binary Bloat:** When follow-up turns route to Groq `/api/chat`, `toAiSdkUiMessages` transmits concise prompt/style summaries (`[AISTA Image Context]`) instead of image binaries.
