# AISTA — System Architecture

## 1. Modular Monolith Design

AISTA separates browser UI, HTTP boundaries, multimodal orchestration, providers, security, and local Blob storage:

```text
Browser UI (Client Components)
  ├── ThemeProvider / ThemeToggle
  ├── Layout Shell (WorkspaceShell, AppSidebar, RightPanel, Modals)
  ├── Chat Workspace (WelcomeScreen, ActiveChatSession, memoized MessageItem, GeneratedImageMessage, ImageLightbox)
  ├── Lazy DynamicCodeBlock (shiki/bundle/web codeToTokens via next/dynamic + bounded token cache)
  └── AI Images Studio & MasonryGallery (/images, /creations, /explore, /library)
          │
          ▼  (multimodal-client.ts & DefaultChatTransport)
Next.js App Router Route Handlers (Server-Only)
  ├── POST /api/intent        (MultimodalIntentRouter + 40 RPM limiter)
  ├── POST /api/chat          (Vercel AI SDK streamText + toUIMessageStreamResponse)
  ├── POST /api/images        (CloudflareImageAdapter + strict image signature validator)
  └── GET  /api/health/models (Dynamic non-secret readiness & quota status via connection())
          │
          ▼
AI Orchestration, Persistence & Security Layer (src/lib/)
  ├── Security Guards, Shared Route Helpers, Image Safety & Rate Limiters (src/lib/security/)
  ├── AISTA System Intelligence (src/lib/ai/prompts/system-prompt.ts)
  ├── Chronological Context Budget Manager (src/lib/ai/context/context-manager.ts)
  ├── Model & Style Registry (src/lib/ai/registry/models.ts)
  ├── Providers (GroqChatAdapter via @ai-sdk/groq, CloudflareImageAdapter via Workers AI REST)
  └── IndexedDB v2 Workspace Storage (`threads`, `drafts`, `thread_images`, `creations`)
```

## 2. Multimodal Routing & Blob Storage Lifecycle

1. **Intent Routing:** Explicit Image Mode bypasses `/api/intent` cleanly and invokes `POST /api/images`. In standard mode, `POST /api/intent` resolves obvious queries in `<1ms` fast-path and uses Groq (`openai/gpt-oss-20b`) or heuristic fallback for contextual/ambiguous requests.
2. **Inline Chat vs. Studio Image Generation:** Both `ActiveChatSession` and `ImageStudio` share `generateImageRequest()` (`src/lib/ai/multimodal-client.ts`) calling `POST /api/images` with an `AbortController` and honest status progression (*Preparing your image...* -> *Generating...* -> *Ready*).
3. **Storage & Deletion Isolation (IndexedDB `aista_workspace` v2):**
   - `threads` stores lightweight message metadata; ephemeral `blob:` URLs are stripped prior to persistence and base64 blobs are never duplicated inside JSON thread records.
   - `thread_images` stores native `Blob` binaries for inline chat images, hydrated on startup into cached `URL.createObjectURL` handles (`thread` scope).
   - `creations` stores independent `Blob` binaries and creation metadata for `/creations` (`creation` scope). Deleting a creation from *My Creations* revokes only the `creation` Object URL and preserves `thread_images`; deleting a conversation cleans up `thread_images` while preserving *My Creations*.
4. **Conversational Continuity Without Binary Bloat:** When follow-up turns route to Groq `/api/chat`, `toAiSdkUiMessages` transmits concise prompt/style summaries (`[AISTA Image Context]`) instead of image binaries.
