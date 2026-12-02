# AISTA

**Think. Create. Explore.**

AISTA is a minimalist, high-speed multimodal AI platform built with Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui, combining real-time streaming AI conversations with real AI image generation inside the same unified workspace.

> **Current Status:** **Milestone A — Project Foundation and Architecture** completed. Conversational UI (Milestone B), Groq streaming chat (Milestone C), and Cloudflare Workers AI image generation (Milestone D) are architected and scheduled next.

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack) + React 19
- **Language:** TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS v4, shadcn/ui (`base-nova` + Lucide React), Geist typography, `next-themes`
- **Validation:** Zod
- **Planned AI Providers (Zero-Cost Tiers):**
  - **Chat:** Groq (`GROQ_API_KEY`) via Vercel AI SDK (Milestone C)
  - **Images:** Cloudflare Workers AI (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) via REST API (Milestone D)

## Directory Structure

```text
src/
├── app/                   # App Router pages, layout, globals.css, icon.svg
├── components/
│   ├── brand/             # Original AISTA geometric logo & wordmark
│   ├── theme/             # Dark/Light/System theme provider and segmented toggle
│   └── ui/                # shadcn/ui base primitives
├── lib/
│   ├── ai/
│   │   ├── config.ts      # Server-only Zod env parsing & provider readiness
│   │   ├── errors.ts      # Normalized errors & client sanitization
│   │   ├── registry/      # Real third-party model & capability catalog
│   │   ├── providers/     # Chat & image provider interfaces + adapters
│   │   └── router/        # Multimodal intent routing contracts
│   ├── persistence/       # Conversation history repository contracts
│   ├── security/          # Input limits, Zod schemas, public-access guard
│   ├── storage/           # Generated asset storage contracts
│   └── utils.ts           # Shared className helper
└── types/
    └── ai.ts              # Unified multimodal messages, streams, telemetry types
```

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Optional environment setup (for upcoming Milestones C & D):**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your server-side keys in `.env.local` (never commit `.env.local`). Milestone A runs cleanly without credentials.
3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Quality Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Documentation

- [AGENTS.md](./AGENTS.md) — Permanent engineering rules and security boundaries
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product scope and UX goals
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Modular monolith layers and data flow
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — Color tokens, typography, accessibility
- [docs/PROVIDER_STRATEGY.md](./docs/PROVIDER_STRATEGY.md) — Free-tier verification & limits
- [docs/SECURITY.md](./docs/SECURITY.md) — Key isolation, input caps, public-access guard
- [docs/ROADMAP.md](./docs/ROADMAP.md) — Milestones A–E plan
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) — Verified milestone progress
- [CHANGELOG.md](./CHANGELOG.md) — Release and milestone log
