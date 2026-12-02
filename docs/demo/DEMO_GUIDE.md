# AISTA — College Project Demonstration Guide

**Product:** AISTA — *Think. Create. Explore.*  
**Architecture Stage:** Local Multimodal MVP (Milestones A–E Complete)  
**Target Environment:** Local Development (`http://localhost:3000`)

---

## 1. Project Introduction

AISTA is a minimalist, high-speed multimodal AI assistant built as a modular Next.js App Router web application. It combines real-time conversational AI streaming (powered by **Groq** through the **Vercel AI SDK**) with integrated natural-language and dedicated studio image generation (powered by **Cloudflare Workers AI**) inside a privacy-respecting local workspace backed by browser **IndexedDB** storage.

## 2. Project Objectives

1. Deliver a responsive, restrained dark-and-light web interface inspired by modern AI assistants without visual clutter.
2. Provide fast, token-streamed conversational AI responses with multi-turn context management, syntax-highlighted programming examples, GFM tables, and KaTeX mathematical typesetting.
3. Integrate AI image generation seamlessly into the same conversational thread via an automatic multimodal intent router (`chat` vs. `image_generation` vs. `clarify`), alongside a dedicated **AI Images** creation studio (`/images`) and personal **My Creations** gallery (`/creations`).
4. Enforce strict server-side API secret isolation, request schema validation, model allowlisting, binary image verification, and zero-budget free-tier protections.

## 3. Implemented Features vs. Future Scope

### Implemented & Available Today (Local MVP)
- **Conversational AI Engine (`/api/chat`):** Token-by-token streaming over SSE (`streamText` + `toUIMessageStreamResponse`), chronological context budgeting (`src/lib/ai/context/context-manager.ts`), isolated system instructions (`src/lib/ai/prompts/system-prompt.ts`), Stop, Regenerate, Retry, Edit & Resubmit, and measured TTFT / throughput telemetry.
- **Rich Message Rendering:** Safe Markdown (`react-markdown`, `remark-gfm`, no raw HTML), lazy-loaded Shiki code highlighting (`codeToTokens` with bounded token cache), KaTeX mathematical equations (`remark-math`, `rehype-katex`), collapsible reasoning disclosure, and responsive tables.
- **Multimodal Intent Router (`/api/intent`):** Explicit Image Mode bypass, sub-millisecond fast-path routing, contextual/ambiguous routing via Groq `openai/gpt-oss-20b` + heuristic fallback, and interactive inline clarification cards (*Generate image* / *Answer in text*).
- **AI Image Generation Engine (`/api/images`, `/images`, `/creations`):** Server-side Cloudflare Workers AI REST adapter supporting `@cf/black-forest-labs/flux-1-schnell` (default) and guarded `@cf/leonardo/lucid-origin`, 9 prompt style presets, model-locked aspect ratio and step controls, PNG/JPEG/WebP magic-byte validation, cancellation (`AbortController`), full-screen lightbox preview, and sanitized local downloads.
- **Local IndexedDB v2 Persistence (`aista_workspace`):** Stores conversations (`threads`), unsent drafts (`drafts`), inline conversation images (`thread_images` Blobs), and gallery items (`creations` Blobs) with `URL.createObjectURL` rendering, `QuotaExceededError` handling, and isolated deletion semantics.
- **Security & Local Protection:** Zod validation, 128 KB JSON cap, Origin verification, single-process sliding-window RPM & concurrency limiters, prompt safety guard, daily local image cap (`25/day`), and fail-closed `AISTA_ENABLE_PUBLIC_AI=false`.

### Future Scope (Not Implemented in Current Submission)
- Multi-user authentication, PostgreSQL cloud synchronization, and private cloud object storage (planned for Milestone F with Supabase).
- Distributed multi-instance rate limiting and Neuron quota tracking (planned for Milestone F with Upstash Redis).
- File attachments, document upload/RAG, web search, and voice input (currently disabled and honestly labeled in the UI).

## 4. Technologies Used

| Layer | Technologies |
| :--- | :--- |
| **Framework & UI** | Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, TypeScript `5` (`strict: true`) |
| **Styling & Components** | Tailwind CSS `4.3.3`, `shadcn/ui`, `@base-ui/react`, `lucide-react`, `next-themes` |
| **AI & Multimodal SDKs** | Vercel AI SDK (`ai@^7.0.187`, `@ai-sdk/react@^4.0.192`, `@ai-sdk/groq@^4.0.90`), Cloudflare Workers AI REST API |
| **Rendering & State** | `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`, `shiki`, `zustand`, `zod` |
| **Local Persistence** | Browser IndexedDB v2 (Blobs + `URL.createObjectURL`), `localStorage` UI preferences |
| **Quality & Testing** | ESLint `9`, Vitest `5.1.2`, Testing Library, `fake-indexeddb`, Playwright `1.65.2` (Chromium) |

## 5. System Architecture

```text
Browser UI (React Client Components)
  ├── WorkspaceShell, AppSidebar, RightPanel, Settings & Help Modals
  ├── ChatWorkspace (WelcomeScreen, ActiveChatSession, Memoized MessageItem, GeneratedImageMessage)
  └── ImageStudio (/images) & MasonryGallery (/creations, ImageLightbox)
          │
          ▼  (DefaultChatTransport & multimodal-client.ts)
Next.js Route Handlers (Server-Only)
  ├── POST /api/intent        -> MultimodalIntentRouter (40 RPM limit)
  ├── POST /api/chat          -> GroqChatAdapter via Vercel AI SDK (20 RPM, 3 concurrent)
  ├── POST /api/images        -> CloudflareImageAdapter + Magic-Byte Validator (10 RPM, 25/day cap)
  └── GET  /api/health/models -> Non-secret model readiness & local quota status
          │
          ▼
Browser IndexedDB v2 (`aista_workspace`: threads, drafts, thread_images, creations)
```

## 6. Working Methodology

1. **Prompt Submission:** The user submits text from the Welcome screen or active chat composer (with optional Image Mode toggle).
2. **Intent Classification:** If Image Mode is active, `/api/intent` is bypassed and the request dispatches directly to `/api/images`. Otherwise, `/api/intent` inspects fast-path cues or uses contextual classification to route between conversational text, visual generation, or inline clarification.
3. **Provider Execution:** Conversational turns stream live tokens from Groq via `/api/chat` with chronological context trimming; image requests call Cloudflare Workers AI via `/api/images` and validate binary image headers before returning base64 PNG/JPEG/WebP payloads.
4. **Blob Persistence:** Client state converts validated binaries into native `Blob`s stored separately in IndexedDB (`thread_images` and `creations`) and displays them through cached ephemeral Object URLs (`URL.createObjectURL`) without bloating JSON thread history.

## 7. AI Provider Integration

- **Groq (Conversational AI):**
  - *AISTA Advanced:* `openai/gpt-oss-120b` (`131,072` context window, reasoning & coding).
  - *AISTA Fast:* `openai/gpt-oss-20b` (`131,072` context window, ultra-low-latency chat & fast routing classifier).
- **Cloudflare Workers AI (Image Generation — `10,000` free Neurons/day pool):**
  - `@cf/black-forest-labs/flux-1-schnell` *(Default)*: Apache 2.0, `1024×1024` (`1:1`), `1–8` steps (default `4`), low Neuron usage, Zero Data Retention.
  - `@cf/leonardo/lucid-origin` *(Optional)*: Custom aspect ratios (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), `1–40` steps, protected behind an explicit high-Neuron warning and checkbox confirmation.

## 8. Application Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env.local` from the template:**
   ```bash
   cp .env.example .env.local
   ```
3. **Add API keys in `.env.local` (never commit `.env.local`):**
   - `GROQ_API_KEY=<your-groq-key>`
   - `CLOUDFLARE_ACCOUNT_ID=<your-cloudflare-account-id>`
   - `CLOUDFLARE_API_TOKEN=<your-cloudflare-workers-ai-token>`
4. **Start the local development server:**
   ```bash
   npm run dev
   ```
   Access the running application at **`http://localhost:3000`**.

## 9. Demonstration Prompts

### Conversational AI (Groq)
1. `Hello, introduce yourself and explain your capabilities.`
2. `Explain artificial intelligence in simple terms.`
3. `Write a C++ program to implement binary search and explain its time complexity.`
4. `What is the difference between linear search and binary search?` *(follow-up context test)*
5. `Explain the quadratic formula with a solved example.`

### Image Generation (Cloudflare Workers AI — Chat & `/images`)
1. `A futuristic smart city at sunset.`
2. `An astronaut standing on the moon with Earth visible in the background.`
3. `A cinematic mountain landscape with a beautiful lake.`

### Unified Multimodal Intelligence (Single Conversation)
1. Turn 1: `Explain what a black hole is.` *(streams Groq explanation)*
2. Turn 2: `Now generate a cinematic image of it.` *(auto-routes to Cloudflare image generation with preserved subject context)*

## 10. Actual Testing Results

- **Static Verification (`npm run lint`, `npm run typecheck`):** Passed (`0` ESLint errors/warnings, `0` TypeScript errors).
- **Automated Unit & Integration Tests (`npm test`):** **9 test files, 39/39 tests passed** (`storage-migration-v2`, `intent-router`, `image-validator`, `cloudflare-adapter-and-images-route`, `security-and-errors`, `persistence`, `context-and-system-prompt`, `composer-and-markdown`, `milestone-e-audit`).
- **Production Build (`npm run build`):** Next.js `16.4.6` Turbopack built **13/13** static & dynamic routes cleanly.
- **Browser E2E & Responsive Verification (`npm run test:e2e`):** **9/9 Playwright Chromium tests passed** across 6 responsive viewports (`1920px` down to `390px`) using mocked API routes and unmocked route security checks (`homeInitialLoadMs: 627 ms`, `userMessageRenderMs: 45 ms`, `pngBlobDecodeMs: 4.7 ms`).
- **Live Provider Verification Status:** **Pending `.env.local` Credentials.** Because `.env.local` is not yet populated in the workspace, live Groq streaming and live Cloudflare image generation have not yet been executed against upstream APIs.

## 11. Current Limitations

- **Credentials Required:** Both `GROQ_API_KEY` and Cloudflare Workers AI credentials (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) must be set in `.env.local` before live AI chat and live image generation work.
- **Local-Only Storage & Single-Process Quotas:** Data persists locally in each browser's IndexedDB (`aista_workspace`); rate/daily limits reset on server restart.
- **No Vision Input:** AISTA remembers generated image prompts as text context, without visual pixel analysis of images.
- **Disabled Unimplemented Controls:** File upload, microphone voice input, web search, and document analysis are intentionally disabled.

## 12. Future Scope

- Multi-user authentication, cloud database synchronization, and private object storage (**Milestone F — Supabase**).
- Distributed multi-instance rate limiting and budget accounting (**Upstash Redis**).
- Document upload intelligence and Retrieval-Augmented Generation (**Milestone G**).

## 13. Screenshot References (`docs/demo/screenshots/`)

### Captured Live UI Screenshots (No Mocked AI Data)
- `docs/demo/screenshots/01-home-dark-mode.png` — AISTA home page in dark mode (`1440×900`)
- `docs/demo/screenshots/02-home-light-mode.png` — AISTA home page in light mode (`1440×900`)
- `docs/demo/screenshots/12-mobile-responsive-home.png` — Responsive mobile home interface (`390×844`)

### Remaining Live Screenshots (Capture After Adding `.env.local` Credentials)
- `03-real-ai-conversation.png` — Live streamed Groq Q&A
- `04-code-cpp-binary-search.png` — C++ binary search response with syntax highlighting
- `05-math-quadratic-formula.png` — Quadratic formula response with KaTeX rendering
- `06-multi-turn-conversation.png` — Multi-turn follow-up (`linear search vs binary search`)
- `07-image-generation-progress.png` — Active image generation status card
- `08-real-inline-generated-image.png` — Live Cloudflare image rendered inside chat
- `09-ai-images-workspace.png` — `/images` studio populated with a real generated output
- `10-my-creations-gallery.png` — `/creations` masonry gallery populated with real generated images
- `11-conversation-history.png` — Sidebar populated with real saved conversations
