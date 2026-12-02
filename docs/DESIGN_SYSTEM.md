# AISTA — Design System

## 1. Visual Philosophy

Minimalist, classic, calm, and spacious. Inspired by modern conversational interfaces and restrained creative workspaces. Neutral architectural tones let typography, code blocks, and generated artwork carry the visual focus.

**Explicitly Forbidden:** Violet/purple hues, neon lighting, glowing borders, heavy glassmorphism, distracting gradients, and generic dashboard clutter.

## 2. Semantic Color Tokens (`src/app/globals.css`)

### Dark Theme (Default)

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--surface-main` / `--background` | `#141517` | Primary workspace canvas |
| `--surface-sidebar` / `--sidebar` | `#1C1D20` | Left navigation & footer rails |
| `--surface-elevated` / `--card` | `#25272B` | Composer, cards, popovers |
| `--border` / `--input` | `#35373D` | `1px` structural hairlines |
| `--foreground` | `#F1F1EF` | Primary headings & prose |
| `--muted-foreground` | `#A1A1AA` | Secondary metadata & placeholders |
| `--brand-accent` / `--ring` | `#8FA5BA` | Subtle slate-blue focus & active accents |
| `--primary` / `--primary-foreground` | `#F1F1EF` / `#141517` | Primary CTA contrast pair |

### Light Theme

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--surface-main` / `--background` | `#FAFAF8` | Warm off-white paper canvas |
| `--surface-sidebar` / `--sidebar` | `#F0F0EE` | Left navigation rail |
| `--surface-elevated` / `--card` | `#FFFFFF` | Composer, cards, popovers |
| `--border` / `--input` | `#E2E2DF` | Subtle structural borders |
| `--foreground` | `#18191B` | Primary headings & prose |
| `--muted-foreground` | `#71717A` | Secondary metadata |
| `--brand-accent` / `--ring` | `#526D85` | Muted slate accent |
| `--primary` / `--primary-foreground` | `#18191B` / `#FAFAF8` | Primary CTA contrast pair |

## 3. Typography & Icons

- **Sans:** Geist (`--font-geist-sans`) via `next/font/google`
- **Mono:** Geist Mono (`--font-geist-mono`) for code, tokens, and telemetry
- **Icons:** Lucide React (`lucide-react`) consistently sized (`14px–20px`)

## 4. Accessibility & Motion

- Target **WCAG 2.2 AA** contrast across all text/surface pairs (note: `--brand-accent` uses dark `#141517` foreground in dark mode and white `#FFFFFF` in light mode whenever used as a badge fill).
- All interactive controls include visible `:focus-visible` rings (`--ring`) and keyboard navigation support.
- `@media (prefers-reduced-motion: reduce)` collapses transition and animation durations to `0.01ms`.
