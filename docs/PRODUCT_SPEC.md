# AISTA — Product Specification

## 1. Identity & Vision

- **Name:** AISTA
- **Tagline:** Think. Create. Explore.
- **Audience:** General public, students, developers, professionals, and creators.
- **Core Premise:** A calm, high-speed conversational AI workspace that natively integrates real AI image generation within the same conversation thread alongside a dedicated creative image gallery.

## 2. Primary Experiences

### A. Intelligent AI Conversations (Primary)
- Context-aware multi-turn chat with real-time token streaming.
- Markdown rendering, syntax-highlighted code blocks, LaTeX math, and structured tables.
- Thread management: search, rename, pin, delete, and date grouping (*Today*, *Yesterday*, *Previous 7 days*, *Older*).
- User controls: edit prompt, stop generation, copy response, regenerate, and retry on error.

### B. Multimodal AI Image Generation
- **In-chat generation:** Automatic intent routing (or explicit image mode toggle) detects image requests inside an ongoing chat thread, invokes the image backend, displays an honest indeterminate status card, and renders the resulting image with preview, download, and regenerate actions.
- **Dedicated Image Studio (`/images`):** *"Create with AISTA"* composer, supported aspect ratio/style controls, responsive masonry *My Creations* gallery, full-screen preview, prompt copy, regeneration, and deletion.

## 3. Non-Negotiable Product Principles

1. **No Fake Intelligence:** Never simulate responses, fake typing delays, or substitute stock images for generated assets.
2. **Honest Capabilities:** Unsupported tools remain visibly disabled until a real backend supports them.
3. **Zero Fabricated Metrics:** Telemetry (TTFT, duration, tokens/sec) is shown only when genuinely measured.
4. **Minimalist Aesthetics:** Neutral graphite and paper surfaces without violet/neon styling or visual clutter.
