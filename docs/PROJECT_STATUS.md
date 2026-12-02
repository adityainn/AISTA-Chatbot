# AISTA — Project Status

**Active Milestone:** Milestone C — Real AI Chat Integration (`Implemented — Awaiting Live .env.local Key Verification`)

## Component Status Matrix

| Area | Status | Notes |
| :--- | :--- | :--- |
| Next.js 16 App Router + TypeScript strict | Implemented | `16.4.6` Turbopack + React `19.3.0` |
| Tailwind v4 + shadcn/ui + Dark/Light/System | Implemented | Semantic tokens in `src/app/globals.css` |
| Three-Area Shell & IndexedDB Persistence | Implemented | `aista_workspace` v1 (`threads`, `drafts`) |
| Rich Rendering (Markdown/Shiki/KaTeX/Tables) | Implemented | Safe links, lazy Shiki `codeToTokens` |
| Groq Chat Adapter & System Prompt | Implemented | `openai/gpt-oss-120b` & `openai/gpt-oss-20b` |
| Streaming `/api/chat` & `/api/health/models` | Implemented | Verified via route tests & E2E stream mocks; awaiting user `.env.local` `GROQ_API_KEY` for live run |
| Context Budgeting, Telemetry & Rate Limiter | Implemented | Measured TTFT/duration/tokens, sliding-window + concurrency guard |
| AI Images Studio UI (`/images`) | Implemented | Visual workspace & sample layout preview ready |
| Real AI Image Generation (Cloudflare Workers AI) | Not Started | Scheduled for Milestone D |
| Live Groq Acceptance Verification & Final E2E | Pending Key | Requires user `.env.local` `GROQ_API_KEY`; full audit in Milestone E |
