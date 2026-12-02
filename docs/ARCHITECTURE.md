# AISTA — System Architecture

## 1. Modular Monolith Design

AISTA uses a Next.js App Router modular monolith so frontend UI, server orchestration, provider integrations, security guards, and storage adapters stay strictly decoupled:

```text
Browser UI (Client Components)
  ├── ThemeProvider / ThemeToggle
  ├── Layout Shell (WorkspaceShell, AppSidebar, RightPanel, Modals)
  ├── Chat Workspace (WelcomeScreen, PromptComposer, MessageItem, MarkdownRenderer)
  ├── Lazy DynamicCodeBlock (shiki/bundle/web codeToTokens via next/dynamic)
  └── AI Images Studio & MasonryGallery (/images, /creations, /explore, /library)
          │
          ▼  (Local Persistence via Zustand + IndexedDbConversationRepository)
          │  (Milestone C/D HTTP Streaming & Generation — No Provider SDK types in UI)
Next.js App Router API Routes (Server-Only)
  ├── [Milestone C] POST /api/chat
  └── [Milestone D] POST /api/images
          │
          ▼
AI Orchestration Layer (src/lib/ai/)
  ├── Security Guards & Rate Limiting (src/lib/security/)
  ├── Multimodal Intent Router (src/lib/ai/router/)
  ├── Model & Capability Registry (src/lib/ai/registry/)
  ├── Chat Provider Adapters (src/lib/ai/providers/chat/)
  └── Image Provider Adapters (src/lib/ai/providers/image/)
```

## 2. Unified Multimodal Message Model

Defined in `src/types/ai.ts`, every conversation thread stores ordered `UnifiedMessage` entries containing typed `MessagePart` elements:

- `text`: Markdown conversational prose
- `code`: Language-tagged code blocks
- `math`: Inline or display mathematical expressions
- `image`: Prompt, generation status (`pending | ready | error`), dimensions, aspect ratio, provider/model metadata, and image URI
- `attachment`: Forward-compatible descriptor for future document/reference uploads (`status: "unsupported"` until enabled)

## 3. Persistence & Evolution Path

- **MVP Local Storage:** `ConversationRepository` and `CreationStorage` interfaces will be backed by **IndexedDB** in Milestones B and D to support multi-megabyte generated images and offline thread history cleanly.
- **Future Cloud Persistence:** The repository interfaces allow adding **Supabase Auth**, **Supabase PostgreSQL**, and **Supabase Storage** without changing UI components.

## 4. Next.js 16 Considerations

- `next.config.ts` ships with Next.js 16 `cacheComponents: true` and `partialPrefetching: true`.
- API Route Handlers for `/api/chat` and `/api/images` will exclusively handle `POST` streaming/generation requests (never cached) and enforce `AbortSignal` propagation for clean request cancellation.
