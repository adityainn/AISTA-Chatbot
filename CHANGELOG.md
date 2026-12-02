# Changelog

All notable milestone changes to AISTA are documented in this file.

## [0.4.0] - 2026-12-02 (Milestone D — Real AI Image Generation and Multimodal Intelligence)

### Added
- Completed Cloudflare Workers AI image adapter (`src/lib/ai/providers/image/cloudflare.adapter.ts`) supporting `@cf/black-forest-labs/flux-1-schnell` (default) and `@cf/leonardo/lucid-origin`, configurable `45s` timeout, `AbortSignal`, JSON base64 + binary `image/*` responses, and normalized error codes.
- Added strict server-side image verification (`src/lib/ai/providers/image/image-validator.ts`) checking PNG/JPEG/WebP signatures, IHDR/SOF/VP8 dimensions, empty/corrupt payloads, and 15 MB binary limit.
- Built `MultimodalIntentRouter` (`src/lib/ai/router/intent-router.ts`) and `POST /api/intent` with explicit-mode bypass, fast-path classification, structured `openai/gpt-oss-20b` JSON + Zod routing, heuristic fallback, and interactive inline clarification (`clarify`).
- Built `POST /api/images` (`src/app/api/images/route.ts`) with model allowlisting, prompt safety checks (`src/lib/security/image-safety.ts`), sliding-window RPM (`10/min`) + concurrent generation slot (`2`) rate limiting, and process-local daily image cap (`25/day`).
- Extended `GET /api/health/models` with detailed `imageModels` metadata and process-local `dailyImageLocalUsage` status.
- Implemented Blob-backed IndexedDB v2 (`aista_workspace` v2) across `workspace-db.ts`, `thread-images.ts`, `indexeddb-repository.ts`, and `indexeddb-creations.ts` with cached Object URLs (`URL.createObjectURL`) and isolated deletion between inline conversation images (`thread_images`) and *My Creations* (`creations`).
- Built inline `GeneratedImageMessage` (`src/components/chat/generated-image-message.tsx`), shared `buildSanitizedImageFilename` download helper (`src/lib/image/download.ts`), upgraded `ImageLightbox` (`src/components/chat/image-lightbox.tsx`), integrated multimodal orchestration into `ChatWorkspace`, updated `RightPanel` (`image-settings`), completed `/images` (`ImageStudio`), and enabled searchable `/creations` (`MasonryGallery`).

## [0.3.0] - 2026-12-02 (Milestone C — Real AI Chat Integration)

### Added
- Installed Vercel AI SDK packages (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`).
- Updated model registry (`src/lib/ai/registry/models.ts`) to active verified Groq production models: `openai/gpt-oss-120b` (*AISTA Advanced*) and `openai/gpt-oss-20b` (*AISTA Fast*).
- Added centralized versioned AISTA system intelligence (`src/lib/ai/prompts/system-prompt.ts`) and chronological token-budget context manager (`src/lib/ai/context/context-manager.ts`).
- Implemented `GroqChatAdapter`, `POST /api/chat`, `GET /api/health/models`, Zod/Origin/production guards, sliding-window rate limiter, and real streaming `ChatWorkspace`.

## [0.2.0] - 2026-12-02 (Milestone B — Premium Conversational Interface)

### Added
- Built 3-area responsive shell, collapsible date-grouped sidebar, welcome screen, adaptive composer, lazy Shiki + KaTeX + GFM Markdown renderer, `/images` studio UI, and IndexedDB persistence.

## [0.1.0] - 2026-12-02 (Milestone A — Foundation)

### Added
- Initialized Next.js 16 App Router foundation, semantic theme tokens, AISTA branding, modular-monolith contracts, and documentation.
