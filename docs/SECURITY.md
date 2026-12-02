# AISTA — Security & Access Control

## 1. Credential Protection

- Sensitive server secrets (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `UPSTASH_REDIS_REST_TOKEN`, and optional `SUPABASE_SECRET_KEY`) reside strictly in `.env.local` (excluded in `.gitignore`) and never use `NEXT_PUBLIC_`.
- Only public identifiers (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`) are exposed to browser code.
- `assertServerContext()` in [src/lib/ai/config.ts](../src/lib/ai/config.ts) throws immediately if server-only modules are imported into browser bundles.
- `sanitizeRedirectPath()` in [src/lib/supabase/config.ts](../src/lib/supabase/config.ts) blocks open-redirect schemes (`//evil`, `https://`, `\`, control chars) on all login and callback redirects.
- Error normalization ([src/lib/ai/errors.ts](../src/lib/ai/errors.ts)) strips raw HTTP bodies, upstream headers, API keys, and stack traces before returning `SanitizedClientError` payloads.

## 2. Authentication, Proxy & API Authorization

- **Server-Verified Identity:** Route handlers and protected Server Components verify sessions with `supabase.auth.getUser()` via [src/lib/supabase/auth.ts](../src/lib/supabase/auth.ts). Client-supplied `userId` values are never trusted.
- **Next.js 16 Proxy (`src/proxy.ts`):** Refreshes HTTP-only SSR auth cookies cleanly on every request, redirects unauthenticated requests targeting `/settings` or `/account` to `/login?next=...`, and redirects signed-in users away from `/login` and `/signup`.
- **Route Handler Defense-in-Depth:** Every cloud/account API (`/api/conversations/**`, `/api/creations/**`, `/api/import`, `/api/preferences`, `/api/usage`, `/api/account/**`) enforces `assertSameOriginRequest(req)`, `requireApiAuthenticatedUser()` (HTTP `401` if unauthenticated), and strict Zod payload schemas ([src/lib/validation/cloud.ts](../src/lib/validation/cloud.ts)).
- **Public AI Access Guard (`AISTA_ENABLE_PUBLIC_AI=false`):** `assertAiEndpointAuthorized(req)` continues to fail closed (`HTTP 403`) in production while `AISTA_ENABLE_PUBLIC_AI=false`, and requires verified authentication in production even if enabled later.

## 3. PostgreSQL Row Level Security & Private Image Storage

- All 7 database tables (`profiles`, `user_preferences`, `conversations`, `messages`, `creations`, `usage_events`, `import_batches`) enable strict RLS policies scoped to `auth.uid()`.
- `messages` and `creations` enforce relational conversation ownership (`EXISTS (SELECT 1 FROM public.conversations c ...)`).
- `usage_events` revokes client `INSERT`/`UPDATE`/`DELETE` privileges so users cannot alter or reset provider usage records.
- Generated cloud assets reside in private bucket `creations` (`public = false`) under `${userId}/${scope}/...` with `15 MB` limits, MIME allowlists, magic-byte validation (`image-validator.ts`), `100 MB` default per-user storage caps, and short-lived (`900s`) signed URLs or authenticated streaming downloads.

## 4. Distributed Rate Limiting & Prompt Moderation Scope

- Production rate limiting and daily usage caps run on Upstash Redis (`src/lib/security/distributed-quota.ts`) with fail-closed behavior (`HTTP 503`) if Redis is unavailable in production.
- **Explicit Moderation Scope:** Client/server prompt safety (`assertSafeImagePrompt`) applies regex-based screening for severe abuse terms alongside upstream provider safety filters (Cloudflare Workers AI). **Keyword pattern filtering is NOT comprehensive semantic moderation**; full multi-class AI safety classification remains a prerequisite alongside budget caps before enabling public AI access (`AISTA_ENABLE_PUBLIC_AI=true`).

## 5. Frontend Content Safety & Cache Isolation

- `MarkdownRenderer` keeps raw HTML disabled and sanitizes URL schemes (`https:`, `http:`, `mailto:`, `/`, `#`); `CodeBlock` renders Shiki tokens cleanly without `dangerouslySetInnerHTML`.
- Signing out or switching accounts clears all in-memory threads, creations, drafts, and local Object URLs immediately (`syncAuthAccount()`).
