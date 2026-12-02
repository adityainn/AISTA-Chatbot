import { Layers, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { getProviderReadiness } from "@/lib/ai/config";
import {
  CHAT_MODEL_CATALOG,
  IMAGE_MODEL_CATALOG,
} from "@/lib/ai/registry/models";

const MILESTONE_ITEMS = [
  {
    id: "A",
    title: "Foundation & Design System",
    status: "Active",
    detail:
      "Next.js App Router, strict TypeScript, semantic dark/light tokens, and modular provider boundaries.",
  },
  {
    id: "B",
    title: "Conversational Workspace",
    status: "Planned",
    detail:
      "Collapsible sidebar, date-grouped threads, adaptive prompt composer, and local persistence.",
  },
  {
    id: "C",
    title: "Streaming AI Chat",
    status: "Planned",
    detail:
      "Server-side Groq token streaming, conversation context budgeting, stop/retry controls, and real latency telemetry.",
  },
  {
    id: "D",
    title: "Multimodal Image Generation",
    status: "Planned",
    detail:
      "Unified intent router, inline chat image generation, and dedicated Create with AISTA studio.",
  },
] as const;

export default function HomePage() {
  const readiness = getProviderReadiness();

  return (
    <div className="flex min-h-screen flex-col bg-surface-main text-foreground">
      <header className="border-b border-border bg-surface-main/95">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <AistaLogo size={24} />
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-muted-foreground sm:inline-flex">
              Milestone A · Foundation
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
        <section className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface-elevated px-3 py-1 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-brand-accent" aria-hidden="true" />
            <span>Multimodal AI Platform Architecture</span>
          </div>

          <AistaLogo size={40} showWordmark={false} className="mb-5" />

          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Think. Create. Explore.
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
            AISTA is under structured development. The Milestone A foundation is
            active with semantic dark and light theming, strict server-side
            credential isolation, and extensible provider boundaries.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button disabled title="Conversational interface unlocks in Milestone B">
              Chat Workspace · Milestone B
            </Button>
            <Button
              variant="outline"
              disabled
              title="Dedicated image studio unlocks in Milestone D"
            >
              AI Images Studio · Milestone D
            </Button>
          </div>
        </section>

        <section
          aria-label="Architecture and provider readiness"
          className="mt-14 grid gap-4 md:grid-cols-2"
        >
          <div className="rounded-xl border border-border bg-surface-elevated p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Terminal className="size-4 text-brand-accent" aria-hidden="true" />
                <span>Provider Readiness (Server-Side)</span>
              </div>
              <span className="text-xs text-muted-foreground">Zero-cost tier</span>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-3">
                <div>
                  <dt className="font-medium text-foreground">
                    Groq Conversational Engine
                  </dt>
                  <dd className="text-xs text-muted-foreground">
                    Default model: {readiness.configuredChatModel} (
                    {CHAT_MODEL_CATALOG.length} cataloged)
                  </dd>
                </div>
                <span
                  className={
                    readiness.groqChatConfigured
                      ? "rounded-md border border-border bg-surface-main px-2 py-0.5 text-xs font-medium text-brand-accent"
                      : "rounded-md border border-border bg-surface-main px-2 py-0.5 text-xs text-muted-foreground"
                  }
                >
                  {readiness.groqChatConfigured ? "Key detected" : "Pending key"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-3">
                <div>
                  <dt className="font-medium text-foreground">
                    Cloudflare Workers AI Images
                  </dt>
                  <dd className="text-xs text-muted-foreground">
                    Default model: {readiness.configuredImageModel} (
                    {IMAGE_MODEL_CATALOG.length} cataloged)
                  </dd>
                </div>
                <span
                  className={
                    readiness.cloudflareImageConfigured
                      ? "rounded-md border border-border bg-surface-main px-2 py-0.5 text-xs font-medium text-brand-accent"
                      : "rounded-md border border-border bg-surface-main px-2 py-0.5 text-xs text-muted-foreground"
                  }
                >
                  {readiness.cloudflareImageConfigured
                    ? "Credentials detected"
                    : "Pending credentials"}
                </span>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface-elevated p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Layers className="size-4 text-brand-accent" aria-hidden="true" />
                <span>Milestone Sequence</span>
              </div>
              <ShieldCheck
                className="size-4 text-muted-foreground"
                aria-label="Strict server-side key isolation active"
              />
            </div>

            <ul className="mt-4 space-y-2.5">
              {MILESTONE_ITEMS.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 border-t border-border/70 pt-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      Milestone {item.id} — {item.title}
                    </p>
                    <p className="mt-0.5 text-muted-foreground">{item.detail}</p>
                  </div>
                  <span className="shrink-0 rounded border border-border bg-surface-main px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface-sidebar/60">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>AISTA — Original Multimodal AI Platform</span>
          <span>Dark default (#141517) · Light paper (#FAFAF8) · No simulated AI</span>
        </div>
      </footer>
    </div>
  );
}
