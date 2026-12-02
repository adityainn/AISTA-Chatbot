# AISTA — Free-First Provider Strategy

All provider choices are verified against official developer documentation under a **zero-budget initial operating policy**.

## 1. Conversational AI — Groq (Primary — Milestone C)

- **SDK Integration:** Vercel AI SDK (`ai@^7.0.187`, `@ai-sdk/react@^4.0.192`, `@ai-sdk/groq@^4.0.90`).
- **Verified Active Production Models (`console.groq.com/docs/models` & `console.groq.com/docs/deprecations`):**
  - **AISTA Advanced (`openai/gpt-oss-120b`):** 131,072 context window, 65,536 max completion tokens, ~500 tps, built-in reasoning & strong coding/math performance.
  - **AISTA Fast (`openai/gpt-oss-20b`):** 131,072 context window, 65,536 max completion tokens, ~1,000 tps (also used as optional lightweight router classifier).
  - *Deprecation note:* Groq deprecated `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` on June 17, 2026 and shut them down on August 16, 2026.
- **Free Tier Limits (Organization-level, per model):** Typical baseline **30 RPM**, **1,000 RPD**, **8,000 TPM**, **200,000 TPD** (exact limits vary by account/model under `console.groq.com/settings/limits`).

## 2. Image Generation — Cloudflare Workers AI (Primary — Milestone D)

- **Integration:** Server-side REST API (`https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/{MODEL}`) via `CloudflareImageAdapter`.
- **Verified Free Tier (`developers.cloudflare.com/workers-ai/platform/pricing`):** **10,000 free Neurons/day** shared across Workers AI models (resets `00:00 UTC`), no credit card required, hard-capped on Workers Free. Zero Data Retention and no training on customer content.
- **Verified Models:**
  - **`@cf/black-forest-labs/flux-1-schnell` *(Default)*:** Apache 2.0 license, `4.80` Neurons per `512×512` tile + `9.60` Neurons/step, `1–8` steps (default `4`), preset square output (`1024×1024`), ~57.6 Neurons at 4 steps (`~170+` runs within daily free pool).
  - **`@cf/leonardo/lucid-origin` *(Explicit Secondary Option)*:** Leonardo Partner Terms, supports custom aspect ratios (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), `1–40` steps (default `20`), `guidance` & `seed`, high Neuron cost (`636.00`/tile + `12.00`/step; >2,700 Neurons per standard run) protected behind an explicit UI cost confirmation gate.

## 3. Authentication, PostgreSQL & Private Storage — Supabase (Free Tier — Milestone F)

- **Project URL:** `https://mqcnxuasxtovrhrzllui.supabase.co`
- **Role:** Cookie-based SSR Auth (`@supabase/ssr`, `@supabase/supabase-js`), PostgreSQL persistence with Row Level Security, user preferences, and private `creations` image storage.
- **Operating Policy:** Uses `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` within Supabase Free Tier limits; per-user cloud image storage defaults to a `100 MB` conservative safety cap (`AISTA_MAX_STORAGE_BYTES_PER_USER`) inside the free tier quota.

## 4. Distributed Quotas & Usage Accounting — Upstash Redis (Free Tier — Milestone F)

- **Database:** `AISTA` (AWS `ap-south-1`, Mumbai, India · `https://vast-cod-234296.upstash.io`, TLS/SSL enabled).
- **Dashboard Allowances:** `500,000` commands/month, `250 MB` storage, `10 GB` bandwidth on Free Tier.
- **Integration (`@upstash/redis`, `@upstash/ratelimit`):** Enforces configurable per-user & global RPM windows, daily caps (`00:00 UTC` reset), atomic concurrency slots, and idempotent token/Neuron usage reconciliation. Fails closed in production if Redis is unreachable.
