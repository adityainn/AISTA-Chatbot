# Changelog

All notable milestone changes to AISTA are documented in this file.

## [0.2.0] - 2026-12-02 (Milestone B — Premium Conversational Interface)

### Added
- Implemented three-area responsive workspace shell (`WorkspaceShell`, `AppSidebar`, `RightPanel`, `SettingsModal`, `HelpModal`) integrated in `src/app/layout.tsx`.
- Implemented IndexedDB-backed `IndexedDbConversationRepository` (`src/lib/persistence/indexeddb-repository.ts`), date-bucket grouping (`Pinned`, `Today`, `Yesterday`, `Previous 7 days`, `Older`), search/pin/rename/delete/draft helpers, and Zustand workspace store (`src/stores/workspace-store.ts`).
- Built centered Welcome Screen (`What can I help you with?`) with compact suggested prompt actions transitioning smoothly to active conversations (`ChatWorkspace`).
- Built reusable auto-expanding `PromptComposer` (`Enter` submit, `Shift + Enter` newline, draft retention, `ModelSelector`, Image mode toggle, and disabled labels for unimplemented tools).
- Built `MarkdownRenderer` (`react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, safe URL filtering), lazy-loaded `DynamicCodeBlock` using `shiki/bundle/web` `codeToTokens` (no `dangerouslySetInnerHTML`), `MessageItem` with user inline edit/copy, and `ImageLightbox`.
- Built `/images` (*Create with AISTA*), `/creations`, `/explore`, and `/library` pages plus clearly labeled UI fixtures (`/?fixture=active` and optional sample masonry layout preview).
- Added Vitest unit tests (`tests/unit/`) and Playwright E2E/responsive/visual-audit tests (`tests/e2e/milestone-b.spec.ts`).

### Fixed
- Resolved React 19 `react-hooks/set-state-in-effect` rules across `ThemeToggle`, `CodeBlock`, `MessageItem`, and `AppSidebar`.
- Deferred date-grouping reference timestamps until client hydration so Next.js 16 `cacheComponents` static prerendering succeeds cleanly across all 9 routes.
- Improved dark-mode destructive text contrast (`#F87171`) and mobile conversation action button visibility.

## [0.1.0] - 2026-12-02 (Milestone A — Foundation)

### Added
- Initialized Next.js 16.4.6 App Router application with React 19, strict TypeScript, Tailwind CSS v4, `shadcn/ui`, semantic dark/light theme tokens, AISTA branding, server-only Zod env checks, provider boundaries, `.env.example`, and `docs/*.md`.
