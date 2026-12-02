# AISTA

**Think. Create. Explore.**

AISTA is a minimalist, high-speed multimodal AI platform built with Next.js App Router, TypeScript, Tailwind CSS, `shadcn/ui`, and the Vercel AI SDK, combining real-time streaming Groq conversations with a dedicated AI image studio foundation.

> **Current Status:** **Milestone C — Real AI Chat Integration** implemented and verified with automated unit, integration, and Playwright stream-lifecycle tests. **Live Groq end-to-end execution is awaiting local `.env.local` configuration with your `GROQ_API_KEY`.** Image generation (Cloudflare Workers AI) activates in Milestone D.

## Implemented Capabilities (Milestone C)

- **Real-Time Streaming Chat Backend (`/api/chat` & `/api/health/models`):**
  - Powered by Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`) via `GroqChatAdapter` using `streamText` + `toUIMessageStreamResponse()`.
  - Verified active Groq models configured in `src/lib/ai/registry/models.ts`:
    - **AISTA Advanced (`openai/gpt-oss-120b`):** Flagship open-weight reasoning, coding, and mathematical analysis (`131,072` context window, `65,536` max completion).
    - **AISTA Fast (`openai/gpt-oss-20b`):** Ultra-low-latency everyday chat (`131,072` context window, `65,536` max completion; official Groq replacement for deprecated Llama 3.1 8B Instant).
  - Centralized versioned AISTA system prompt (`src/lib/ai/prompts/system-prompt.ts`) kept separate from user messages.
  - Chronological multi-turn context trimmer (`src/lib/ai/context/context-manager.ts`) respecting configurable input budgets and reserved output tokens.
- **Full Streaming Chat Lifecycle:**
  - Immediate user message display, progressive streaming updates, **Stop** generation (preserving partial responses), **Regenerate**, **Retry**, and **Edit & Resubmit**.
  - Safe conversation switching mid-stream and automatic IndexedDB persistence.
  - Unobtrusive **Metrics** popover displaying actual measured client visible TTFT, server provider TTFT, total duration, input/output tokens, and tokens/sec when available.
- **Security & Free-Tier Protection:**
  - Server-only Zod env parsing (`src/lib/ai/config.ts`), server-side model allowlisting, Origin checks, fail-closed production guard (`AISTA_ENABLE_PUBLIC_AI=false`), 128 KB payload limit, sliding-window rate limiter + concurrent stream slots (`src/lib/security/rate-limiter.ts`), and normalized safe errors (`src/lib/ai/errors.ts`).
  - Image mode selected during Milestone C never routes to Groq and clearly informs the user that Cloudflare Workers AI activates in Milestone D.

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure Groq credentials locally (required for live AI streaming):**
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and set `GROQ_API_KEY` to your Groq API key (never commit `.env.local`).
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

## Documentation

- [AGENTS.md](./AGENTS.md) — Permanent engineering directives and security boundaries
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product scope and UX goals
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Modular monolith layers and persistence
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Color tokens, typography, accessibility
- [docs/PROVIDER_STRATEGY.md](./docs/PROVIDER_STRATEGY.md) — Free-tier verification & limits
- [docs/SECURITY.md](./docs/SECURITY.md) — Key isolation, input caps, rate limiting, public guard
- [docs/ROADMAP.md](./docs/ROADMAP.md) — Milestones A–E plan
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) — Verified milestone progress
- [CHANGELOG.md](./CHANGELOG.md) — Release and milestone log
