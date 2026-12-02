# AISTA — Implementation Roadmap

- **Milestone A — Foundation & Architecture (`Done`)**
  - Next.js App Router + strict TypeScript + Tailwind v4 + `shadcn/ui` + semantic theme tokens
  - Server-only Zod env checks, model registry, provider interfaces, security guards, docs, and minimal landing page
- **Milestone B — Premium Conversational Interface (`Done`)**
  - Full-screen 3-area shell, date-grouped IndexedDB history, welcome screen, adaptive composer, Markdown/Shiki/KaTeX/table renderers, `/images` studio UI
- **Milestone C — Real AI Chat Engine (`Done — Awaiting .env.local Key Verification`)**
  - Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`), `GroqChatAdapter`, `POST /api/chat`, `GET /api/health/models`
  - Centralized system prompt, context budgeting, Stop/Regenerate/Retry/Edit & Resubmit, real telemetry, rate/origin/auth guards
- **Milestone D — Real Image Generation & Intent Router (`Next`)**
  - Structured multimodal intent router (`chat` vs. `image_generation` vs. `clarify`)
  - Cloudflare Workers AI REST adapter (`flux-1-schnell` + `lucid-origin` option)
  - Inline chat image generation cards + live `/images` (*Create with AISTA*) + IndexedDB *My Creations* gallery
- **Milestone E — Engineering Validation**
  - Live Acceptance Tests 1–12 + full cross-engine verification, security audit, and final production sign-off
