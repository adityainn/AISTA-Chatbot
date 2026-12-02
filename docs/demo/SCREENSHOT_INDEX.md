# AISTA Application Screenshot Index

This index documents the visual demonstration figures prepared for the **AISTA** (*Think. Create. Explore.*) project report and repository documentation.

- **Application URL (Local):** `http://localhost:3000`
- **Runtime Verified:** Next.js `16.4.6` (Turbopack), headless Chromium via Playwright
- **Capture Resolution:** `1440 × 900` desktop (`13-mobile-interface.png` captured at `390 × 844` CSS mobile viewport, `780 × 1688` `@2x`)
- **Integrity Policy:** Zero fabricated AI replies, stock placeholders, or mocked outputs. Provider-dependent figures remain skipped until valid credentials are configured in `.env.local`.
- **Current Capture Summary:** **4 captured live**, **10 skipped/blocked** (`ENV_LOCAL_EXISTS=false` — missing `GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`).

---

## Status Overview

| Figure | Filename | Viewport | Verification Status | Blocker / Notes |
| --- | --- | --- | --- | --- |
| Fig. 1 | [`01-homepage-dark.png`](./screenshots/01-homepage-dark.png) | `1440 × 900` | Captured Live | Default dark workspace shell and prompt composer (`No key configured` badge shown accurately) |
| Fig. 2 | [`02-homepage-light.png`](./screenshots/02-homepage-light.png) | `1440 × 900` | Captured Live | Light theme switched via live sidebar theme control |
| Fig. 3 | `03-ai-conversation.png` | `1440 × 900` | Skipped / Blocked | Requires `GROQ_API_KEY` in `.env.local` for live Groq streaming reply |
| Fig. 4 | `04-code-generation.png` | `1440 × 900` | Skipped / Blocked | Requires `GROQ_API_KEY` in `.env.local` for live C++ binary search code generation |
| Fig. 5 | `05-context-awareness.png` | `1440 × 900` | Skipped / Blocked | Requires `GROQ_API_KEY` in `.env.local` for multi-turn follow-up context |
| Fig. 6 | `06-mathematical-reasoning.png` | `1440 × 900` | Skipped / Blocked | Requires `GROQ_API_KEY` in `.env.local` for step-by-step quadratic formula solution |
| Fig. 7 | `07-image-generation-progress.png` | `1440 × 900` | Skipped / Blocked | Requires `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in `.env.local` |
| Fig. 8 | `08-generated-image.png` | `1440 × 900` | Skipped / Blocked | Requires Cloudflare Workers AI credentials in `.env.local` |
| Fig. 9 | `09-multimodal-conversation.png` | `1440 × 900` | Skipped / Blocked | Requires both Groq (`GROQ_API_KEY`) and Cloudflare Workers AI credentials in `.env.local` |
| Fig. 10 | [`10-ai-images-workspace.png`](./screenshots/10-ai-images-workspace.png) | `1440 × 900` | Captured Live | Dedicated `/images` studio interface showing `FLUX.1 [schnell]` controls and credential status |
| Fig. 11 | `11-my-creations-gallery.png` | `1440 × 900` | Skipped / Blocked | Requires at least one real Cloudflare-generated image stored in IndexedDB |
| Fig. 12 | `12-conversation-history.png` | `1440 × 900` | Skipped / Blocked | Requires saved live AI conversations in the sidebar from Groq/Cloudflare sessions |
| Fig. 13 | [`13-mobile-interface.png`](./screenshots/13-mobile-interface.png) | `390 × 844` (`@2x`) | Captured Live | Responsive mobile layout verified with zero horizontal overflow (`scrollWidth = 390px`) |
| Fig. 14 | `14-image-preview.png` | `1440 × 900` | Skipped / Blocked | Requires a real generated image to open the full-screen preview lightbox |

---

## Detailed Figure Catalogue

### Figure 1 — Homepage Dark Theme
- **Filename:** `01-homepage-dark.png` ([View screenshot](./screenshots/01-homepage-dark.png))
- **Figure Caption:** *Figure 1: AISTA conversational welcome workspace in default dark charcoal theme with expanded navigation sidebar and prompt composer.*
- **Feature Description:** Shows the primary landing workspace (`/`), including the expanded left sidebar (`New Chat`, conversation search, `Chat`, `Explore`, `AI Images`, `My Creations`, `Library`, theme switcher, and local guest indicator), centered welcome greeting, prompt composer, starter chips, and honest `No key configured` model status.
- **Technology Used:** Next.js App Router (`16.4.6`), React (`19.3.0`), Tailwind CSS semantic charcoal/steel-blue design tokens, `next-themes`, Lucide React.
- **Verification Status:** Captured live from `http://localhost:3000` at `1440 × 900`.

### Figure 2 — Homepage Light Theme
- **Filename:** `02-homepage-light.png` ([View screenshot](./screenshots/02-homepage-light.png))
- **Figure Caption:** *Figure 2: AISTA conversational workspace switched to warm off-white light theme via the sidebar theme switcher.*
- **Feature Description:** Demonstrates instant client-side switching from dark charcoal (`#141517`) to the warm off-white palette (`#FAFAF8`) while preserving high-contrast readability and minimalist layout spacing.
- **Technology Used:** CSS custom properties in `src/app/globals.css`, `next-themes` class switching, Tailwind CSS.
- **Verification Status:** Captured live from `http://localhost:3000` at `1440 × 900` after clicking the live Light theme button.

### Figure 3 — Real AI Conversation (Groq Streaming)
- **Filename:** `03-ai-conversation.png`
- **Figure Caption:** *Figure 3: Real-time Groq conversational response explaining artificial intelligence and its applications.*
- **Feature Description:** Intended to show the prompt *"Explain artificial intelligence and its applications."* along with the streamed markdown response, structured headings, and model metadata from Groq.
- **Technology Used:** Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`), Groq API, `/api/chat`, `/api/intent`.
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`GROQ_API_KEY` missing).

### Figure 4 — Syntax-Highlighted Code Generation
- **Filename:** `04-code-generation.png`
- **Figure Caption:** *Figure 4: C++ binary search program and time-complexity explanation generated live via Groq.*
- **Feature Description:** Intended to showcase Markdown code block rendering, syntax highlighting, copy button controls, and technical complexity explanation for *"Write a C++ program to implement binary search and explain its time complexity."*
- **Technology Used:** Groq API, Vercel AI SDK, sanitized Markdown + fenced code block renderer (`react-markdown`, `rehype-sanitize`).
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`GROQ_API_KEY` missing).

### Figure 5 — Multi-Turn Context Awareness
- **Filename:** `05-context-awareness.png`
- **Figure Caption:** *Figure 5: Follow-up conversation demonstrating multi-turn context retention on the binary search implementation.*
- **Feature Description:** Intended to capture the follow-up prompt *"What are its advantages and limitations?"* within the same conversation thread while maintaining context from Figure 4.
- **Technology Used:** Multi-turn conversation state in React + IndexedDB persistence + Groq `/api/chat`.
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`GROQ_API_KEY` missing).

### Figure 6 — Mathematical Problem Solving
- **Filename:** `06-mathematical-reasoning.png`
- **Figure Caption:** *Figure 6: Step-by-step quadratic equation solution using the quadratic formula generated by Groq.*
- **Feature Description:** Intended to demonstrate structured mathematical reasoning for *"Solve the quadratic equation 2x^2 + 5x - 3 = 0 step by step using the quadratic formula."*
- **Technology Used:** Groq API, Vercel AI SDK, Markdown formatting.
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`GROQ_API_KEY` missing).

### Figure 7 — Image Generation in Progress
- **Filename:** `07-image-generation-progress.png`
- **Figure Caption:** *Figure 7: Active image generation progress state triggered from chat for a futuristic smart city prompt.*
- **Feature Description:** Intended to show AISTA's multimodal intent routing switching a prompt (*"Generate an image of a serene futuristic smart city at sunset, minimalist editorial architectural photography"*) into the live Cloudflare image generation progress indicator.
- **Technology Used:** Multimodal router (`/api/intent`), Cloudflare Workers AI image route (`/api/images`), `FLUX.1 [schnell]`.
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` missing).

### Figure 8 — Inline Generated Image in Chat
- **Filename:** `08-generated-image.png`
- **Figure Caption:** *Figure 8: Completed Cloudflare Workers AI image rendered inline inside the conversation thread.*
- **Feature Description:** Intended to display the completed futuristic smart city image rendered inline inside chat with metadata and download controls.
- **Technology Used:** Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`), `/api/images`, IndexedDB local media storage.
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` missing).

### Figure 9 — Unified Multimodal Conversation
- **Filename:** `09-multimodal-conversation.png`
- **Figure Caption:** *Figure 9: Unified multimodal thread combining a Groq black hole explanation with a generated black hole illustration.*
- **Feature Description:** Intended to demonstrate AISTA's single-thread multimodal workflow: a text explanation of black holes followed immediately by a generated visual illustration in the same conversation.
- **Technology Used:** Groq API (`/api/chat`) + Cloudflare Workers AI (`/api/images`) + multimodal router (`/api/intent`).
- **Verification Status:** Skipped / Blocked — `.env.local` is not configured (`GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` missing).

### Figure 10 — Dedicated AI Images Workspace
- **Filename:** `10-ai-images-workspace.png` ([View screenshot](./screenshots/10-ai-images-workspace.png))
- **Figure Caption:** *Figure 10: Dedicated `/images` studio workspace displaying image prompt input, aspect ratio presets, style presets, and Neuron quota transparency.*
- **Feature Description:** Shows the `/images` creative studio page with `FLUX.1 [schnell]` selected, aspect ratio presets (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`), style preset menu, inference step slider (`~57.6 Neurons` estimate), `Local cap: 0/25 today`, honest `Credentials not configured in .env.local` badge, and empty `Recent creations` section.
- **Technology Used:** Next.js App Router (`/images`), Cloudflare adapter metadata, IndexedDB creations store.
- **Verification Status:** Captured live from `http://localhost:3000/images` at `1440 × 900`.

### Figure 11 — My Creations Gallery
- **Filename:** `11-my-creations-gallery.png`
- **Figure Caption:** *Figure 11: My Creations gallery displaying generated AI artworks stored locally in IndexedDB.*
- **Feature Description:** Intended to showcase `/creations` populated with genuine Cloudflare-generated images, prompt metadata, timestamps, and download actions.
- **Technology Used:** Next.js App Router (`/creations`), browser IndexedDB storage.
- **Verification Status:** Skipped / Blocked — requires actual generated images (`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` missing in `.env.local`).

### Figure 12 — Local Conversation History
- **Filename:** `12-conversation-history.png`
- **Figure Caption:** *Figure 12: Persistent sidebar conversation history populated with saved local AI threads.*
- **Feature Description:** Intended to display real completed conversations saved in IndexedDB and listed in the collapsible left sidebar with search and thread management.
- **Technology Used:** IndexedDB local persistence, React conversation repository hooks, sidebar navigation.
- **Verification Status:** Skipped / Blocked — requires completed live Groq/Cloudflare conversations (`GROQ_API_KEY` missing in `.env.local`).

### Figure 13 — Responsive Mobile Workspace
- **Filename:** `13-mobile-interface.png` ([View screenshot](./screenshots/13-mobile-interface.png))
- **Figure Caption:** *Figure 13: Mobile viewport (`390 × 844`) displaying AISTA's compact header, welcome hero, adaptive composer, and starter chips.*
- **Feature Description:** Verifies responsive mobile adaptation with collapsed drawer toggle, clean composer alignment, wrapped starter action pills, and zero horizontal scrolling (`scrollWidth === 390`).
- **Technology Used:** Responsive Tailwind CSS breakpoints, mobile sidebar drawer, Next.js App Router.
- **Verification Status:** Captured live from `http://localhost:3000` at `390 × 844` CSS (`780 × 1688` `@2x`).

### Figure 14 — Full-Screen Image Preview Lightbox
- **Filename:** `14-image-preview.png`
- **Figure Caption:** *Figure 14: Full-screen preview lightbox displaying a generated image with prompt metadata and download action.*
- **Feature Description:** Intended to capture the accessible modal lightbox inspecting a real AI-generated image from chat or My Creations.
- **Technology Used:** Accessible React dialog/lightbox component, IndexedDB image blob/data URI, download trigger.
- **Verification Status:** Skipped / Blocked — requires an actual generated image (`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` missing in `.env.local`).

---

## How to Capture the Remaining 10 Live Figures

1. Copy `.env.example` to `.env.local` in the repository root and set valid credentials:
   - `GROQ_API_KEY` (required for Figures 3–6, 9, 12)
   - `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (required for Figures 7–9, 11, 14)
2. Restart `npm run dev` so Next.js loads the updated environment variables.
3. Run the exact live conversation and image-studio scenarios in a browser at `1440 × 900` against `http://localhost:3000` and save each PNG under `docs/demo/screenshots/` using the matching filename above.
