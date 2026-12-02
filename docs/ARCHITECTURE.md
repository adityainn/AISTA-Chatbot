# AISTA — System Architecture

## 1. Modular Monolith Design

AISTA separates browser UI, HTTP streaming boundaries, orchestration, providers, security, and storage:

```text
Browser UI (Client Components)
  ├── ThemeProvider / ThemeToggle
  ├── Layout Shell (WorkspaceShell, AppSidebar, RightPanel, Modals)
  ├── Chat Workspace (WelcomeScreen, ActiveChatSession via @ai-sdk/react useChat)
  ├── Lazy DynamicCodeBlock (shiki/bundle/web codeToTokens via next/dynamic)
  └── AI Images Studio & MasonryGallery (/images, /creations, /explore, /library)
          │
          ▼  (DefaultChatTransport -> POST /api/chat & GET /api/health/models)
Next.js App Router Route Handlers (Server-Only)
  ├── POST /api/chat          (Vercel AI SDK toUIMessageStreamResponse)
  ├── GET  /api/health/models (Dynamic non-secret readiness check via connection())
  └── [Milestone D] POST /api/images
          │
          ▼
AI Orchestration & Security Layer (src/lib/)
  ├── Security Guards & Sliding-Window Rate Limiter (src/lib/security/)
  ├── AISTA System Intelligence (src/lib/ai/prompts/system-prompt.ts)
  ├── Chronological Context Budget Manager (src/lib/ai/context/context-manager.ts)
  ├── Model & Capability Registry (src/lib/ai/registry/models.ts)
  ├── Chat Provider Adapters (GroqChatAdapter via @ai-sdk/groq)
  └── [Milestone D] Intent Router & CloudflareImageAdapter
```

## 2. Streaming & Persistence Lifecycle

1. User submits a prompt via `WelcomeScreen` or `ActiveChatSession`.
2. `useWorkspaceStore` creates/updates the local thread in IndexedDB immediately so page reloads never drop user messages.
3. `useChat` streams tokens over `DefaultChatTransport` from `POST /api/chat` (`Cache-Control: no-store, no-transform`).
4. Server captures provider first-token timing and token usage via `messageMetadata`; client records visible TTFT and saves the finished or stopped thread to IndexedDB.
5. `registerActiveStreamStopper` cleanly aborts active streams and preserves partial output when switching conversations mid-stream.
