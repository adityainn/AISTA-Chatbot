# Changelog

All notable milestone changes to AISTA are documented in this file.

## [0.6.0] - 2026-12-03 (Milestone F — Authentication, Cloud Persistence & Distributed Quotas)

### Added & Verified
- **Supabase SSR Authentication & Next.js 16 Proxy (`src/lib/supabase/`, `src/proxy.ts`, `/auth/callback`, `/auth/signout`, `/api/auth/session`):** Cookie-backed session refresh via `@supabase/ssr`, server-side `getUser()` identity verification (`401` on unauthorized API access), open-redirect sanitization (`sanitizeRedirectPath`), and `cacheComponents: true` `<Suspense>` boundaries.
- **Authentication Interfaces (`/login`, `/signup`, `/forgot-password`, `/reset-password`):** Minimalist AISTA dark/light UI, Zod password checklist & validation, email verification / resend flow, password recovery/reset, `UserProfileMenu`, and responsive mobile navigation.
- **PostgreSQL Schema, RLS & Private Storage Migrations (`supabase/migrations/`):** Created versioned migrations for `profiles`, `user_preferences`, `conversations`, `messages`, `creations`, `usage_events`, and `import_batches` with strict RLS ownership policies, immutable client usage restrictions, `delete_own_account()`, and private `creations` Storage bucket policies. *(Pending Supabase Dashboard SQL execution because `.env.local` intentionally omits DB admin secrets.)*
- **Cloud Persistence, Guest Migration & Private Storage:** Added `SupabaseConversationRepository`, `SupabaseCreationStorage`, `/api/conversations/**`, `/api/creations/**` (with short-lived signed URLs, automatic renewal via `ResilientImage`, Blob downloads, and `100 MB` quota check), `GuestImportDialog`, and `/api/import` with idempotent duplicate protection and cross-account cache clearing.
- **Upstash Redis Distributed Quotas & Usage Reconciliation (`src/lib/security/distributed-quota.ts`):** Integrated `@upstash/redis` and `@upstash/ratelimit` for per-user/global RPM limits, daily caps (`00:00 UTC`), atomic concurrency slots, idempotent token/Neuron reconciliation, and fail-closed production enforcement.
- **Account & Workspace Management (`/settings`, `/api/account/*`, `/api/preferences`, `/api/usage`):** Protected 4-tab Settings interface for Profile/Password management, synced Theme/Model preferences, Guest migration, JSON Data Export, Account Deletion (`"DELETE MY ACCOUNT"` confirmation + storage cleanup), and live Usage & Quota telemetry.
- **Live F0 & Regression Verification:** Verified live Groq streaming (`1.27s`–`2.5s`), live Cloudflare `FLUX.1 [schnell]` generation (`2.04s`–`3.24s`), black-hole multimodal continuity, Supabase Auth `/auth/v1/settings` (`200`), and live Upstash Redis rate limiting & read/write checks.

## [0.5.0] - 2026-12-02 (Milestone E — Engineering Audit, Optimization & MVP Readiness)

### Added & Refined
- Extracted shared bounded JSON parser, error responder, and configurable rate-limiter factory in `src/lib/security/route-helpers.ts`, eliminating duplication across `/api/chat`, `/api/images`, and `/api/intent`.
- Added sliding-window rate limiting (`40 RPM`, `4` concurrent checks) to `POST /api/intent` and stale key pruning (`> 500` keys) in `SlidingWindowRateLimiter`.
- Fixed stale Milestone C/D text on `POST /api/chat` (`explicitImageMode`), expanded `localDailyImageQuota` rollback on `MISSING_CREDENTIALS`/`INVALID_CREDENTIALS`/`INVALID_INPUT`, and synced live `dailyImageLocalUsage` counts back to UI stores after image generation.
- Optimized streaming performance: static module-level `remark`/`rehype` plugin arrays and `React.memo` on `MarkdownRenderer` and `MessageItem` with stable `useCallback` handler identity; bounded FIFO highlight token cache (`40` entries) and `80ms` debounce in `CodeBlock` with copy timer cleanup.
- Refined chat scroll UX with manual-scroll awareness (`scrollContainerRef`) and dynamic `Jump to latest` floating action positioned relative to the composer, synchronous duplicate-submit locks (`submittingLockRef`), and explicit `<h1 className="sr-only">` heading landmarks on active threads.
- Normalized IndexedDB `QuotaExceededError` cleanly in `workspace-db.ts` and added independent `Clear My Creations` management to `SettingsModal`.
- Verified security, XSS vectors, rate limits, 6 responsive viewports (`1920px` down to `390px`), keyboard shortcuts, network disconnection recovery, and production build benchmarks via `tests/unit/milestone-e-audit.test.ts` and `tests/e2e/milestone-e.spec.ts`.

## [0.4.0] - 2026-12-02 (Milestone D — Real AI Image Generation and Multimodal Intelligence)

### Added
- Completed Cloudflare Workers AI image adapter (`src/lib/ai/providers/image/cloudflare.adapter.ts`) supporting `@cf/black-forest-labs/flux-1-schnell` (default) and `@cf/leonardo/lucid-origin`, configurable `45s` timeout, `AbortSignal`, JSON base64 + binary `image/*` responses, and normalized error codes.
- Added strict server-side image verification (`src/lib/ai/providers/image/image-validator.ts`) checking PNG/JPEG/WebP signatures, IHDR/SOF/VP8 dimensions, empty/corrupt payloads, and 15 MB binary limit.
- Built `MultimodalIntentRouter` (`src/lib/ai/router/intent-router.ts`) and `POST /api/intent` with explicit-mode bypass, fast-path classification, structured `openai/gpt-oss-20b` JSON + Zod routing, heuristic fallback, and interactive inline clarification (`clarify`).
- Built `POST /api/images` (`src/app/api/images/route.ts`) with model allowlisting, prompt safety checks (`src/lib/security/image-safety.ts`), sliding-window RPM (`10/min`) + concurrent generation slot (`2`) rate limiting, and process-local daily image cap (`25/day`).
- Extended `GET /api/health/models` with detailed `imageModels` metadata and process-local `dailyImageLocalUsage` status.
- Implemented Blob-backed IndexedDB v2 (`aista_workspace` v2) across `workspace-db.ts`, `thread-images.ts`, `indexeddb-repository.ts`, and `indexeddb-creations.ts` with cached Object URLs (`URL.createObjectURL`) and isolated deletion between inline conversation images (`thread_images`) and *My Creations* (`creations`).
- Built inline `GeneratedImageMessage` (`src/components/chat/generated-image-message.tsx`), shared `buildSanitizedImageFilename` download helper (`src/lib/image/download.ts`), upgraded `ImageLightbox` (`src/components/chat/image-lightbox.tsx`), integrated multimodal orchestration into `ChatWorkspace`, updated `RightPanel` (`image-settings`), completed `/images` (`ImageStudio`), and enabled searchable `/creations` (`MasonryGallery`).

## [0.3.0] - 2026-12-02 (Milestone C — Real AI Chat Integration)

### Added
- Installed Vercel AI SDK packages (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`).
- Updated model registry (`src/lib/ai/registry/models.ts`) to active verified Groq production models: `openai/gpt-oss-120b` (*AISTA Advanced*) and `openai/gpt-oss-20b` (*AISTA Fast*).
- Added centralized versioned AISTA system intelligence (`src/lib/ai/prompts/system-prompt.ts`) and chronological token-budget context manager (`src/lib/ai/context/context-manager.ts`).
- Implemented `GroqChatAdapter`, `POST /api/chat`, `GET /api/health/models`, Zod/Origin/production guards, sliding-window rate limiter, and real streaming `ChatWorkspace`.

## [0.2.0] - 2026-12-02 (Milestone B — Premium Conversational Interface)

### Added
- Built 3-area responsive shell, collapsible date-grouped sidebar, welcome screen, adaptive composer, lazy Shiki + KaTeX + GFM Markdown renderer, `/images` studio UI, and IndexedDB persistence.

## [0.1.0] - 2026-12-02 (Milestone A — Foundation)

### Added
- Initialized Next.js 16 App Router foundation, semantic theme tokens, AISTA branding, modular-monolith contracts, and documentation.
