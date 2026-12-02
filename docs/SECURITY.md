# AISTA — Security & Access Control

## 1. Credential Protection

- All secrets (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) live exclusively in `.env.local` (ignored by `.gitignore`).
- `src/lib/ai/config.ts` throws an immediate runtime error if imported inside browser context (`typeof window !== "undefined"`).
- No sensitive variable ever uses `NEXT_PUBLIC_`.
- Error normalization (`src/lib/ai/errors.ts`) strips upstream HTTP bodies, headers, API keys, and stack traces before returning `SanitizedClientError` JSON payloads.

## 2. Endpoint Authorization & Validation

- **`assertAiEndpointAuthorized(req)` (`src/lib/security/guards.ts`):**
  - Verifies same-origin (`Origin` vs `Host`) on browser fetches.
  - Fails closed in `production` unless `AISTA_ENABLE_PUBLIC_AI=true` is explicitly configured alongside future auth/quotas.
  - Enforces explicit `AISTA_DEV_ALLOW_LOCAL_AI=true` check in development rather than relying solely on `NODE_ENV`.
- **Payload & Model Validation:**
  - `POST /api/chat` enforces a `128 KB` max body size, Zod schema validation (`uiChatRequestSchema`), and server-side model allowlisting (`resolveAllowlistedChatModel`).
  - Explicit image mode requests are blocked cleanly (`501`) before reaching Groq.

## 3. Rate Limiting & Concurrency Guard

- `SlidingWindowRateLimiter` (`src/lib/security/rate-limiter.ts`) enforces per-client RPM limits (`AISTA_RATE_LIMIT_RPM`, default `20`) and a cap of `3` concurrent active streams per client with guaranteed idempotent slot cleanup.
- **Important Deployment Note:** The current in-memory limiter is **for local development and single-instance processes only**. Before public multi-instance deployment, it must be replaced with a distributed rate-limit store (such as Redis/Upstash) and user authentication.

## 4. Untrusted Content Rendering

- `MarkdownRenderer` leaves raw HTML disabled and permits only `https:`, `http:`, `mailto:`, `#`, and `/` links.
- `CodeBlock` renders Shiki tokens into React `<span>` elements without `dangerouslySetInnerHTML`.
