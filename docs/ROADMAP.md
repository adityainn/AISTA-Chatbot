# AISTA — Implementation Roadmap

- **Milestone A — Foundation & Architecture (`Done`)**
  - Next.js App Router + strict TypeScript + Tailwind v4 + shadcn/ui + semantic theme tokens
  - Server-only Zod env checks, model registry, provider interfaces, security guards, docs, and minimal landing page
- **Milestone B — Premium Conversational Interface (`Done`)**
  - Full-screen 3-area shell (collapsible left sidebar, centered chat workspace, hidden-by-default contextual right panel)
  - Date-grouped conversation history in IndexedDB (search, rename, pin, delete, drafts)
  - Welcome screen + adaptive prompt composer + Markdown/Shiki/KaTeX/table renderers + `/images` studio UI
- **Milestone C — Real AI Chat Engine (`Next`)**
  - Install Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`)
  - `/api/chat` streaming route handler with Groq adapter, token-budget context trimmer, stop/regenerate/edit, and real TTFT/latency telemetry
- **Milestone D — Real Image Generation & Intent Router**
  - Structured multimodal intent router (`chat` vs. `image_generation` vs. `clarify`)
  - Cloudflare Workers AI REST adapter (`flux-1-schnell` + `lucid-origin` option)
  - Inline chat image status cards + dedicated `/images` (*Create with AISTA*) studio + IndexedDB *My Creations* gallery
- **Milestone E — Engineering Validation**
  - Acceptance Tests 1–8 (real chat, multi-turn context, real image gen, mixed thread, real TTFT, error handling, responsive viewports, bundle/secret audit)
  - ESLint, `tsc --noEmit`, Vitest unit/integration suite, Playwright E2E checks, and `next build`
