# AISTA — Security & Access Control

## 1. Credential Protection

- All secrets (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) live exclusively in `.env.local` (ignored by `.gitignore`).
- `src/lib/ai/config.ts` throws an immediate runtime error if imported inside browser context (`typeof window !== "undefined"`).
- No sensitive variable ever uses `NEXT_PUBLIC_`.
- Error sanitization (`src/lib/ai/errors.ts`) strips upstream stack traces, request headers, and credentials before returning structured errors to the browser.

## 2. Input & Execution Hardening

- **Schema Validation:** All API routes validate incoming bodies using strict Zod schemas (`src/lib/security/guards.ts`), bounding prompt lengths (`12,000` chars chat, `2,048` chars image) and message counts (`40` messages).
- **Timeouts & Cancellation:** Every upstream provider invocation accepts an `AbortSignal` with explicit server-side timeouts (`30s` chat, `45s` image).
- **Safe Rendering:** Markdown, code blocks, and math rendered in Milestone B/C will prohibit raw unsanitized HTML injection and never execute model-generated code.

## 3. Public Access Guardrail

`assertAiEndpointAuthorized()` blocks AI route execution whenever `NODE_ENV === "production"` and `AISTA_ENABLE_PUBLIC_AI !== "true"`. Public deployment of live AI endpoints remains disabled until:
1. User authentication (e.g., Supabase Auth) is integrated.
2. Per-user sliding-window rate limiting and daily token/image quotas are enforced.
3. Provider abuse/moderation checks and billing alerts are approved by the owner.
