# Changelog

All notable milestone changes to AISTA are documented in this file.

## [0.1.0] - 2026-12-02 (Milestone A — Foundation)

### Added
- Initialized Next.js 16.4.6 App Router application with React 19, strict TypeScript, Tailwind CSS v4, and ESLint.
- Established `shadcn/ui` foundation (`components.json`, `src/lib/utils.ts`, `src/components/ui/button.tsx`) and Lucide React icons.
- Configured AISTA semantic dark (default) and light color tokens in `src/app/globals.css`, Geist fonts in `src/app/layout.tsx`, and flicker-free theme switching via `next-themes`.
- Built original minimalist `AistaLogo` component and `src/app/icon.svg`.
- Implemented modular-monolith foundation under `src/types/` and `src/lib/`:
  - Unified multimodal message, stream event, and real-telemetry contracts (`src/types/ai.ts`)
  - Server-only Zod env validation and non-secret readiness inspection (`src/lib/ai/config.ts`)
  - Normalized error codes and client sanitization (`src/lib/ai/errors.ts`)
  - Verified Groq chat & Cloudflare Workers AI image model catalog (`src/lib/ai/registry/models.ts`)
  - Provider boundaries (`GroqChatAdapter`, `CloudflareImageAdapter`), intent router contracts, security schemas/guards, and persistence/storage repository interfaces.
- Built minimal AISTA Milestone A foundation landing page (`src/app/page.tsx`).
- Added `.env.example` and full `docs/` engineering documentation suite.

### Removed
- Removed default Next.js starter template SVG assets from `public/`.
