# AISTA — Free-First Provider Strategy

All provider choices are verified against official developer documentation under a **zero-budget initial operating policy**.

## 1. Conversational AI — Groq (Primary — Milestone C)

- **SDK Integration:** Vercel AI SDK (`ai@^7.0.187`, `@ai-sdk/react@^4.0.192`, `@ai-sdk/groq@^4.0.90`).
- **Verified Active Production Models (`console.groq.com/docs/models` & `console.groq.com/docs/deprecations`):**
  - **AISTA Advanced (`openai/gpt-oss-120b`):** 131,072 context window, 65,536 max completion tokens, ~500 tps, built-in reasoning & strong coding/math performance.
  - **AISTA Fast (`openai/gpt-oss-20b`):** 131,072 context window, 65,536 max completion tokens, ~1,000 tps (official Groq migration replacement for deprecated `llama-3.1-8b-instant`).
  - *Deprecation note:* Groq deprecated `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` on June 17, 2026 and shut them down on August 16, 2026. AISTA's default registry uses the active `openai/gpt-oss-*` production models while allowing custom `GROQ_MODEL` overrides via `.env.local`.
- **Free Tier Limits (Organization-level, per model):**
  - Typical published baseline: **30 RPM**, **1,000 RPD**, **8,000 TPM**, **200,000 TPD** (exact limits vary by account/model and are inspectable under `console.groq.com/settings/limits`).
  - Cached prompt tokens do not count against active TPM/TPD limits.
- **Token-Budget Strategy:** Configurable via `GROQ_MAX_INPUT_TOKENS` (default `6,000`) and `GROQ_MAX_OUTPUT_TOKENS` (default `4,096`) in `src/lib/ai/context/context-manager.ts` rather than hardcoding an inflexible global TPM ceiling.

## 2. Image Generation — Cloudflare Workers AI (Primary — Milestone D)

- **Integration:** Server-side REST API (`https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/{MODEL}`).
- **Verified Free Tier:** **10,000 free Neurons/day** per account (resets `00:00 UTC`), no credit card required, hard-capped on Workers Free.
- **Verified Models:**
  - `@cf/black-forest-labs/flux-1-schnell` (Apache 2.0, zero data retention, `4.80`/tile + `9.60`/step, preset dimensions).
  - `@cf/leonardo/lucid-origin` (Zero data retention, custom `width`/`height`/`steps`/`guidance`/`seed`, `636.00`/tile + `12.00`/step).
