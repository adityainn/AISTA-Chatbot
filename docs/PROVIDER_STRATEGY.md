# AISTA — Free-First Provider Strategy

All provider choices were verified against official developer documentation prior to implementation under a **zero-budget initial operating policy**.

## 1. Conversational AI — Groq (Primary)

- **SDK Compatibility:** Compatible with Next.js App Router via Vercel AI SDK (`ai` + `@ai-sdk/groq`).
- **Verified Production Models:**
  - `llama-3.3-70b-versatile` (131,072 context, 32,768 max completion)
  - `llama-3.1-8b-instant` (131,072 context, ultra-fast inference)
  - `openai/gpt-oss-120b` (131,072 context, 65,536 max completion)
- **Free Tier Limits (Organization-level, per model):**
  - Published baseline: **30 RPM**, **1,000 RPD**, **8,000 TPM**, **200,000 TPD** (exact account limits visible in `console.groq.com/settings/limits`).
  - Cached prompt tokens do not count against active TPM/TPD limits.
- **Terms & Public Use:** API usage is governed by the Groq Services Agreement (commercial/software integration permitted subject to Acceptable Use policies and upstream open-weight model licenses).
- **Engineering Impact:** Because the Free Tier caps TPM at `8,000`, Milestone C must enforce strict conversation context windowing/trimming so multi-turn prompts do not trigger HTTP `429` or `413` failures.

## 2. Image Generation — Cloudflare Workers AI (Primary)

- **Integration:** Server-side REST API (`https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/{MODEL}`).
- **Verified Free Tier:** **10,000 free Neurons/day** per account (resets daily at `00:00 UTC`), **no credit card required**, and hard-capped on Workers Free (requests fail at quota rather than generating surprise charges).
- **Verified Models:**
  - `@cf/black-forest-labs/flux-1-schnell`: **Apache 2.0 license**, zero data retention, fast rectified-flow generation (`4.80` neurons per `512x512` tile + `9.60` neurons per step, max `8` steps). Outputs `{ "image": "<base64>" }`. Note: `width`/`height` are preset by Cloudflare rather than arbitrary aspect parameters.
  - `@cf/leonardo/lucid-origin`: Zero data retention partner model supporting custom `width`, `height`, `steps`, `guidance`, and `seed` (`636.00` neurons per `512x512` tile + `12.00` neurons per step).
- **Engineering Impact:** Suitable for zero-budget development, MVP testing, and low-traffic demos. High-traffic public deployment will require user authentication, strict daily per-user quotas, or a paid infrastructure upgrade with owner approval.

## 3. Evaluated & Excluded Alternatives (For Zero-Budget MVP)

- **Google Gemini Imagen / Native Image Gen:** `limit: 0` on free tier; requires an active linked billing account.
- **Hugging Face Inference Providers:** Discontinued free monthly inference credits; third-party FLUX inference returns HTTP `402` without prepaid credits or PRO (`$9/mo`).
- **Together AI:** No permanent free tier; requires an initial prepaid credit deposit.
- **OpenRouter (`:free`):** Account-wide cap of `50 RPD / 20 RPM` (under `$10` lifetime spend), kept out of primary path in favor of Groq.
