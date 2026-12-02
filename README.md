# AISTA

**Think. Create. Explore.**

AISTA is a minimalist, high-speed multimodal AI platform built with Next.js App Router, TypeScript, Tailwind CSS, `shadcn/ui`, and the Vercel AI SDK, uniting real-time streaming Groq conversations with real Cloudflare Workers AI image generation inside the same conversation and in a dedicated studio.

> **Current Status:** **Milestone E — Engineering Audit, Optimization & MVP Readiness** is complete on the local codebase (verified across ESLint, strict TypeScript, 9 Vitest suites, production Next.js build, security/XSS/rate-limit audits, and 9 Chromium Playwright checks across 6 responsive viewports). **Live Groq and Cloudflare provider verification remains gated until `.env.local` credentials (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) are configured.**

## Technology Stack

- **Framework & UI:** Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, TypeScript `5` (`strict: true`), Tailwind CSS `4.3.3`, `shadcn/ui`, `lucide-react`, `next-themes`
- **AI & Multimodal Orchestration:** Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`), Groq (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`), Cloudflare Workers AI REST API (`@cf/black-forest-labs/flux-1-schnell`, `@cf/leonardo/lucid-origin`), `zod`
- **Rendering & State:** `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, `shiki`, `zustand`
- **Local Persistence & Testing:** Browser IndexedDB v2 (`Blobs` + `URL.createObjectURL`), ESLint `9`, Vitest `5.1.2`, `fake-indexeddb`, Playwright `1.65.2`

## Architecture Overview

AISTA is structured as a strict modular monolith separating browser UI, server route handlers, multimodal orchestration, provider adapters, security boundaries, and local storage:

```text
Browser UI (src/app/, src/components/, src/stores/)
  ├── Responsive 3-area shell, WelcomeScreen, ActiveChatSession, GeneratedImageMessage
  ├── /images (Create with AISTA studio) & /creations (searchable masonry gallery)
  └── Client IndexedDB v2 Persistence (threads, drafts, thread_images Blobs, creations Blobs)
          │
          ▼  (DefaultChatTransport & src/lib/ai/multimodal-client.ts)
Next.js Route Handlers (Server-Only: src/app/api/)
  ├── POST /api/intent        -> MultimodalIntentRouter (40 RPM limit)
  ├── POST /api/chat          -> GroqChatAdapter via Vercel AI SDK (20 RPM, 3 concurrent)
  ├── POST /api/images        -> CloudflareImageAdapter + magic-byte validation (10 RPM, 25/day cap)
  └── GET  /api/health/models -> Non-secret model readiness & local quota status
```

## Implemented Features (Milestones A–E)

- **Real-Time Streaming Chat Backend (`/api/chat` & `/api/health/models`):**
  - Powered by Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`) via `GroqChatAdapter` using `streamText` + `toUIMessageStreamResponse()`.
  - Active Groq models in `src/lib/ai/registry/models.ts`:
    - **AISTA Advanced (`openai/gpt-oss-120b`):** Reasoning, coding, and technical analysis (`131,072` context window, `65,536` max completion).
    - **AISTA Fast (`openai/gpt-oss-20b`):** Low-latency everyday chat (`131,072` context window, `65,536` max completion).
  - Full streaming lifecycle (Stop, Regenerate, Retry, Edit & Resubmit), chronological context trimming (`src/lib/ai/context/context-manager.ts`), and measured client/provider TTFT, token, and latency telemetry.
- **Real AI Image Generation & Multimodal Intent Routing (`/api/intent`, `/api/images`, `/images`, `/creations`):**
  - `MultimodalIntentRouter` (`src/lib/ai/router/intent-router.ts`): explicit mode bypass, `<1ms` fast-path for unambiguous prompts, contextual/ambiguous classification using `openai/gpt-oss-20b` when configured + safe heuristic fallback, and interactive inline clarification (`Generate image` vs. `Answer in text`).
  - `CloudflareImageAdapter` (`src/lib/ai/providers/image/cloudflare.adapter.ts`) backed by Cloudflare Workers AI REST API:
    - **`@cf/black-forest-labs/flux-1-schnell`** *(default)*: Apache 2.0, `1024×1024` (`1:1`), `1–8` steps (default `4`), `4.80`/tile + `9.60`/step free-tier Neurons, zero data retention.
    - **`@cf/leonardo/lucid-origin`**: Custom aspect ratios (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), `1–40` steps, explicit high-Neuron warning + confirmation guard (~`636`/tile + `12`/step), zero data retention.
  - Strict image byte/signature verification (`src/lib/ai/providers/image/image-validator.ts`) checking PNG/JPEG/WebP magic bytes, dimensions, and `15 MB` cap.
  - Blob-backed IndexedDB v2 storage (`aista_workspace` -> `threads`, `drafts`, `thread_images`, `creations`) using ephemeral `URL.createObjectURL` rendering and isolated deletion semantics (deleting from *My Creations* preserves inline chat images; deleting a thread preserves *My Creations*).
  - Dedicated `/images` (*Create with AISTA*) studio and `/creations` (*My Creations*) searchable masonry gallery with full-screen lightbox, sanitized downloads, and cancellation/retry/regeneration.
- **Security & Free-Tier Protection:**
  - Server-only Zod env parsing (`src/lib/ai/config.ts`), model allowlisting, Origin checks, fail-closed production guard (`AISTA_ENABLE_PUBLIC_AI=false`), 128 KB JSON cap, sliding-window + concurrency limiters (`src/lib/security/rate-limiter.ts`), prompt safety checks, and normalized safe error responses (`src/lib/ai/errors.ts`).

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure provider credentials locally in `.env.local`:**
   ```bash
   cp .env.example .env.local
   ```
   Set `GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` in `.env.local` (never commit `.env.local`).
3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Validation Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Application Screenshots

The screenshots below were captured live from `http://localhost:3000` using Playwright Chromium with **zero mocked or fabricated AI outputs**. Full figure captions and technical notes are tracked in [docs/demo/SCREENSHOT_INDEX.md](./docs/demo/SCREENSHOT_INDEX.md).

### Welcome Workspace — Dark Theme (`1440 × 900`)

![AISTA Homepage Dark Theme](docs/demo/screenshots/01-homepage-dark.png)

### Welcome Workspace — Light Theme (`1440 × 900`)

![AISTA Homepage Light Theme](docs/demo/screenshots/02-homepage-light.png)

### Dedicated AI Images Workspace (`/images`, `1440 × 900`)

![AISTA AI Images Workspace](docs/demo/screenshots/10-ai-images-workspace.png)

### Responsive Mobile Interface (`390 × 844`)

![AISTA Responsive Mobile Workspace](docs/demo/screenshots/13-mobile-interface.png)

> **Live Provider Screenshots Status:** Interactive live-output captures (`03-ai-conversation.png` through `09-multimodal-conversation.png`, `11-my-creations-gallery.png`, `12-conversation-history.png`, and `14-image-preview.png`) are skipped here because `.env.local` provider credentials (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) are not yet populated in the local environment. See [docs/demo/SCREENSHOT_INDEX.md](./docs/demo/SCREENSHOT_INDEX.md) for the full 14-figure checklist.

## Documentation

- [AGENTS.md](./AGENTS.md) — Permanent engineering directives and security boundaries
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product scope and UX goals
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Modular monolith layers and Blob-backed IndexedDB v2 schema
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Color tokens, typography, accessibility
- [docs/PROVIDER_STRATEGY.md](./docs/PROVIDER_STRATEGY.md) — Free-tier verification, Neuron pricing & limits
- [docs/SECURITY.md](./docs/SECURITY.md) — Key isolation, image validation, quota guards, public guard
- [docs/ROADMAP.md](./docs/ROADMAP.md) — Milestones A–E plan
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) — Verified milestone progress
- [docs/demo/DEMO_GUIDE.md](./docs/demo/DEMO_GUIDE.md) — Project demonstration guide and setup walkthrough
- [docs/demo/SCREENSHOT_INDEX.md](./docs/demo/SCREENSHOT_INDEX.md) — 14-figure screenshot catalogue and capture status
- [CHANGELOG.md](./CHANGELOG.md) — Release and milestone log
