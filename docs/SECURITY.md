# AISTA — Security & Access Control

## 1. Credential Protection

- All secrets (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) live exclusively in `.env.local` (ignored by `.gitignore`).
- `src/lib/ai/config.ts` throws an immediate runtime error if imported inside browser context (`typeof window !== "undefined"`).
- No sensitive variable ever uses `NEXT_PUBLIC_`.
- Error normalization (`src/lib/ai/errors.ts`) strips upstream HTTP bodies, headers, API keys, and stack traces before returning `SanitizedClientError` JSON payloads.

## 2. Endpoint Authorization & Validation

- **`assertAiEndpointAuthorized(req)` (`src/lib/security/guards.ts`):**
  - Verifies same-origin (`Origin` vs `Host`) on browser fetches across `/api/chat`, `/api/intent`, and `/api/images`.
  - Fails closed in `production` unless `AISTA_ENABLE_PUBLIC_AI=true` is explicitly configured alongside future auth/quotas.
  - Enforces explicit `AISTA_DEV_ALLOW_LOCAL_AI=true` check in development rather than relying solely on `NODE_ENV`.
- **Payload & Model Validation:**
  - `128 KB` max JSON body limit across `/api/chat`, `/api/intent`, and `/api/images`.
  - Zod schema validation (`uiChatRequestSchema`, `intentRequestSchema`, `imageRequestSchema`) and strict server-side allowlisting (`resolveAllowlistedChatModel`, `resolveAllowlistedImageModel`).
- **Image Content Safety & Binary Verification:**
  - `assertSafeImagePrompt()` (`src/lib/security/image-safety.ts`) blocks obvious severe prompt abuse before upstream calls, while upstream Cloudflare safety filters provide secondary moderation.
  - `image-validator.ts` verifies decoded bytes against actual PNG (`89 50 4E 47`), JPEG (`FF D8 FF`), and WebP (`RIFF....WEBP`) magic bytes, validates non-zero dimensions, and rejects empty or `>15 MB` payloads.

## 3. Rate Limiting & Quota Protections

- Chat endpoints enforce per-client RPM limits (`AISTA_RATE_LIMIT_RPM`, default `20`) and `3` concurrent streams (`SlidingWindowRateLimiter`).
- `POST /api/intent` enforces `40 RPM` and `4` concurrent routing checks per client via `SlidingWindowRateLimiter` (which also prunes expired IP keys when cardinality exceeds `500`).
- `POST /api/images` enforces `CLOUDFLARE_MAX_IMAGE_RPM` (default `10/min`), `2` concurrent image generations per client, and `LocalDailyImageQuotaTracker` (`CLOUDFLARE_DAILY_IMAGE_CAP`, default `25/day` per local process UTC day), rolling back local consumption on `INVALID_INPUT`, `MISSING_CREDENTIALS`, or `INVALID_CREDENTIALS`.
- **Important Deployment Limitation:** Both `SlidingWindowRateLimiter` and `LocalDailyImageQuotaTracker` are **in-memory single-process guards for local development only** (counters reset on restart and are not shared across serverless instances or Cloudflare Workers AI's remote dashboard). Distributed rate limiting/quotas and user authentication are required before enabling `AISTA_ENABLE_PUBLIC_AI=true`.

## 4. Untrusted Content Rendering

- `MarkdownRenderer` leaves raw HTML disabled and permits only `https:`, `http:`, `mailto:`, `#`, and `/` links.
- `CodeBlock` renders Shiki tokens into React `<span>` elements without `dangerouslySetInnerHTML`.
- Sanitized downloads generate clean `[a-z0-9-]` filenames derived from the prompt and validated image MIME type.
