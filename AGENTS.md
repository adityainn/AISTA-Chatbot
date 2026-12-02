<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AISTA Engineering Directives (`AGENTS.md`)

All AI coding agents and contributors **must read this file before modifying any code** in this repository.

## 1. Product Identity & Mission

- **Product:** AISTA — *Think. Create. Explore.*
- **Category:** Minimalist, fast, multimodal AI assistant (Conversational AI + Real AI Image Generation).
- **Primary Experience:** Conversational workspace first; dedicated creative image studio second (`AI Images`).
- **Operating Policy:** Zero-budget free-tier development first. Never activate paid billing or deploy publicly without explicit project-owner approval.

## 2. Architectural Principles (Modular Monolith)

Keep clean boundaries across all layers:

- `src/app/` — Next.js App Router pages (`/`, `/images`, `/creations`, `/explore`, `/library`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/settings`), layouts, auth callbacks (`/auth/*`), and HTTP Route Handlers (`/api/*`).
- `src/proxy.ts` — Next.js 16 Proxy convention handling Supabase SSR session cookie refresh and protected-route guards.
- `src/components/` — Pure UI components (auth, settings, shell, chat, images, theme, UI primitives). **Never import provider SDKs or server env configs into client components.**
- `src/types/` — Shared multimodal domain contracts (`UnifiedMessage`, `ConversationThread`, `StreamEvent`, `UsageMetadata`, `AuthenticatedUser`, `UserPreferences`, `AccountUsageSummary`).
- `src/lib/ai/config.ts` — Server-only Zod-validated environment configuration.
- `src/lib/ai/registry/` — Catalog of real third-party models and verified capabilities. Expose **only** configured models. Never misrepresent third-party models as proprietary AISTA foundation models.
- `src/lib/ai/providers/chat/` — `ChatProvider` abstraction + provider adapters (`groq.adapter.ts`).
- `src/lib/ai/providers/image/` — `ImageProvider` abstraction + provider adapters (`cloudflare.adapter.ts`).
- `src/lib/ai/router/` — Multimodal intent router contracts (`chat`, `image_generation`, `clarify`).
- `src/lib/supabase/` — Browser/server Supabase SSR clients, `getUser()` server identity DAL, and RLS-backed cloud persistence/private Storage helpers.
- `src/lib/security/` — Zod schemas, payload/context limits, Upstash Redis distributed rate limiting & reconciliation (`distributed-quota.ts`), and endpoint access guards.
- `src/lib/persistence/` & `src/lib/storage/` — Dual repositories (`IndexedDB` guest workspace + `Supabase` cloud DB & private storage) with consent-based guest migration.
- `supabase/migrations/` — Version-controlled PostgreSQL schema, RLS policies, and private `creations` bucket definitions.

## 3. Coding Standards

- **TypeScript:** Strict mode (`strict: true`). Avoid `any`; use discriminated unions and Zod validation at boundaries.
- **No Duplication:** Extract shared helpers cleanly instead of copying logic across adapters or components.
- **UI & Design Restraint:**
  - Dark theme (`#141517` main, `#1C1D20` sidebar, `#25272B` elevated, `#35373D` border, `#F1F1EF` text, `#8FA5BA` accent) is default, with Light (`#FAFAF8` main) and System modes.
  - **Forbidden:** Violet/purple color schemes, neon lighting, excessive glows, heavy glassmorphism, distracting gradients, oversized cards, and unrequested animations.
  - Use semantic CSS variables from `src/app/globals.css`, Lucide icons, and WCAG 2.2 AA contrast.
  - Respect `prefers-reduced-motion`.
- **Honesty & Real Intelligence Only:**
  - Never fabricate AI responses, fake typing delays, stock image placeholders presented as AI outputs, or synthetic latency/usage metrics.
  - Disable unimplemented tools cleanly with honest labels until real backends exist.

## 4. Security Boundaries

- **Server-Only Secrets:** `GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `UPSTASH_REDIS_REST_TOKEN`, `SUPABASE_SECRET_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` must **never** use `NEXT_PUBLIC_`, must **never** be logged or printed, and must **never** be committed.
- **Git Exclusions:** `.env.local` and `.env*` (except `.env.example`) remain excluded in `.gitignore`.
- **Untrusted Inputs:** Validate all route payloads with Zod, sanitize Markdown rendering, and enforce timeouts and cancellation (`AbortSignal`).
- **Public Access Guard:** Keep `AISTA_ENABLE_PUBLIC_AI=false` until authentication, rate limiting, content moderation, and spending/quota protections are implemented and approved.

## 5. Implementation Boundaries & Documentation Sync

- Follow the milestone progression (`A -> B -> C -> D -> E`). Stop at milestone boundaries when instructed.
- Before claiming work is complete, run `npm run lint`, `npm run typecheck`, `npm run build`, and runtime verification. Fix underlying root causes rather than suppressing warnings/errors.
- Keep `README.md`, `CHANGELOG.md`, `docs/PROJECT_STATUS.md`, and relevant `docs/*.md` synchronized with actual code changes.
