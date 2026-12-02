# AISTA — Implementation Roadmap

- **Milestone A — Foundation & Architecture (`Done`)**
  - Next.js App Router + strict TypeScript + Tailwind v4 + `shadcn/ui` + semantic theme tokens
  - Server-only Zod env checks, model registry, provider interfaces, security guards, docs, and landing page
- **Milestone B — Premium Conversational Interface (`Done`)**
  - Full-screen 3-area shell, date-grouped IndexedDB history, welcome screen, adaptive composer, Markdown/Shiki/KaTeX/table renderers
- **Milestone C — Real AI Chat Engine (`Done — Awaiting .env.local Key Verification`)**
  - Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`), `GroqChatAdapter`, `POST /api/chat`, `GET /api/health/models`
  - Centralized system prompt, context budgeting, Stop/Regenerate/Retry/Edit & Resubmit, real telemetry, rate/origin/auth guards
- **Milestone D — Real Image Generation & Intent Router (`Done — Awaiting .env.local Key Verification`)**
  - Multimodal intent router (`POST /api/intent`: `chat | image_generation | clarify`)
  - Cloudflare Workers AI REST adapter (`@cf/black-forest-labs/flux-1-schnell` + `@cf/leonardo/lucid-origin` guarded option) + magic-byte validation
  - Inline chat image cards, Blob-backed IndexedDB v2 storage (`thread_images` + `creations`), `/images` studio, and `/creations` masonry gallery
- **Milestone E — Engineering Audit, Optimization & MVP Readiness (`Done Locally — Live Provider Runs Blocked on .env.local`)**
  - Cross-route security refactoring (`route-helpers.ts`), `/api/intent` RPM limiter, quota rollback fixes, Git history & dependency audit
  - Rendering optimizations (`React.memo`, Shiki token cache, debounced highlighting), manual scroll respect + `Jump to latest`, duplicate submit locks, storage quota UX
  - Full 6-viewport responsive matrix, WCAG 2.2 AA audit, XSS/error-boundary tests, and Chromium production benchmarks
- **Milestone F — Authentication, Cloud Database & User Accounts (`Next — Pending Approval & Live Provider Verification`)**
  - User authentication, Supabase PostgreSQL + Storage sync, distributed Redis/Upstash rate limiting & quotas, moderation pipeline
