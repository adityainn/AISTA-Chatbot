# Changelog

All notable milestone changes to AISTA are documented in this file.

## [0.3.0] - 2026-12-02 (Milestone C — Real AI Chat Integration)

### Added
- Installed Vercel AI SDK packages (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`).
- Updated model registry (`src/lib/ai/registry/models.ts`) to active verified Groq production models: `openai/gpt-oss-120b` (*AISTA Advanced*) and `openai/gpt-oss-20b` (*AISTA Fast*), replacing deprecated Llama 3.1/3.3 endpoints.
- Added centralized versioned AISTA system intelligence (`src/lib/ai/prompts/system-prompt.ts`) and chronological token-budget context manager (`src/lib/ai/context/context-manager.ts`).
- Implemented production-oriented `GroqChatAdapter` (`src/lib/ai/providers/chat/groq.adapter.ts`) with distinct first-chunk/chunk/total timeout configuration, zero automatic retries on `401`/`429`, server TTFT/token telemetry, and error normalization (`src/lib/ai/errors.ts`).
- Implemented `POST /api/chat` (`toUIMessageStreamResponse()`) and `GET /api/health/models` with Zod validation, 128 KB payload limit, Origin verification, fail-closed production guard (`assertAiEndpointAuthorized`), and sliding-window rate + concurrency limiter (`src/lib/security/rate-limiter.ts`).
- Connected `ChatWorkspace` (`src/components/chat/chat-workspace.tsx`) to `useChat` + `DefaultChatTransport` supporting real streaming, Stop, Regenerate, Retry, Edit & Resubmit, safe mid-stream thread switching, collapsible reasoning trace, and unobtrusive `Metrics` popover (`MessageItem`).
- Added unit/route integration tests (`tests/unit/context-and-system-prompt.test.ts`, `tests/unit/security-and-errors.test.ts`) and Playwright stream lifecycle tests (`tests/e2e/milestone-c.spec.ts`).

### Fixed
- Deferred Welcome -> Active chat initial `sendMessage` dispatch cleanly to avoid React 19 StrictMode double-mount aborts, and moved mid-stream abort handling to explicit store thread transitions (`registerActiveStreamStopper`).

## [0.2.0] - 2026-12-02 (Milestone B — Premium Conversational Interface)

### Added
- Built 3-area responsive shell, collapsible date-grouped sidebar, welcome screen, adaptive composer, lazy Shiki + KaTeX + GFM Markdown renderer, `/images` studio UI, and IndexedDB persistence.

## [0.1.0] - 2026-12-02 (Milestone A — Foundation)

### Added
- Initialized Next.js 16 App Router foundation, semantic theme tokens, AISTA branding, modular-monolith contracts, and documentation.
