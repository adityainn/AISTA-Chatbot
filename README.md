# AISTA

**Think. Create. Explore.**

AISTA is a minimalist, high-speed multimodal AI platform built with Next.js App Router, TypeScript, Tailwind CSS, and `shadcn/ui`, designed for intelligent streaming conversations and real AI image generation within one unified workspace.

> **Current Status:** **Milestone B — Premium Conversational Interface** completed. Real Groq streaming (Milestone C) and Cloudflare Workers AI image generation (Milestone D) are prepared behind server boundaries and are **not** active or simulated yet.

## Implemented Capabilities (Milestone B)

- **Three-Area Responsive Shell:** Collapsible desktop/tablet sidebar, mobile navigation drawer, centered conversational workspace, and hidden-by-default contextual right panel (`Details` / `Specs`).
- **Sidebar & Local History:** *New Chat*, real-time conversation search, *Chat / Explore / AI Images / My Creations / Library* routes, date-grouped history (*Pinned*, *Today*, *Yesterday*, *Previous 7 days*, *Older*), pin/rename/delete actions, Guest status, Settings & Help dialogs, and Dark (`#141517`) / Light (`#FAFAF8`) / System theme switching.
- **Welcome & Prompt Composer:** Centered *"What can I help you with?"* welcome state, compact starter suggestions, auto-expanding composer (`Enter` submit, `Shift + Enter` newline), draft persistence, Image mode toggle, model selector (`CHAT_MODEL_CATALOG`), and honestly disabled unavailable tools (attachments, voice, web search, document analysis).
- **Rich Message Rendering:** Lazy-loaded Shiki syntax-highlighted code blocks, GFM tables, KaTeX mathematical expressions, blockquotes, safe link filtering, inline user message editing, copy controls, and clearly labeled UI sample fixture preview (`/?fixture=active`).
- **Dedicated AI Images Foundation (`/images`):** *Create with AISTA* composer, aspect ratio/style controls, empty *My Creations* state, and clearly labeled sample masonry gallery + full-screen lightbox preview.
- **IndexedDB Persistence:** Versioned local `IndexedDbConversationRepository` (`aista_workspace`) storing threads and drafts in the browser without storing secrets.

## Stack

- **Framework:** Next.js `16.4.6` (App Router, Turbopack) + React `19.3.0`
- **Language:** TypeScript (`strict: true`)
- **Styling & UI:** Tailwind CSS `4.3.3`, `shadcn/ui` (`base-nova`), Lucide React, Geist typography, `next-themes`
- **State & Persistence:** Zustand `5.1.0`, IndexedDB (`ConversationRepository`)
- **Rich Rendering:** `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, lazy `shiki/bundle/web`
- **Validation & Testing:** Zod `4.6.7`, Vitest, React Testing Library, `fake-indexeddb`, Playwright (Chromium)

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Optional environment setup (for upcoming Milestones C & D):**
   ```bash
   cp .env.example .env.local
   ```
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
- [docs/SECURITY.md](./docs/SECURITY.md) — Key isolation, input caps, public-access guard
- [docs/ROADMAP.md](./docs/ROADMAP.md) — Milestones A–E plan
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) — Verified milestone progress
- [CHANGELOG.md](./CHANGELOG.md) — Release and milestone log
