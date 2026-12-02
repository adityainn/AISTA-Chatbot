"use client";

import * as React from "react";
import { Cpu, Database, Gauge, Image as ImageIcon, Info, X } from "lucide-react";
import {
  CHAT_MODEL_CATALOG,
  IMAGE_MODEL_CATALOG,
  IMAGE_STYLE_PRESETS,
  getConfiguredChatModels,
} from "@/lib/ai/registry/models";
import { RICH_CONVERSATION_FIXTURE } from "@/lib/persistence/fixtures";
import { useWorkspaceStore } from "@/stores/workspace-store";
import type { ImageAspectRatio, ImageStylePreset } from "@/types/ai";

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function RightPanel() {
  const rightPanelOpen = useWorkspaceStore((s) => s.rightPanelOpen);
  const rightPanelMode = useWorkspaceStore((s) => s.rightPanelMode);
  const closeRightPanel = useWorkspaceStore((s) => s.closeRightPanel);
  const threads = useWorkspaceStore((s) => s.threads);
  const activeThreadId = useWorkspaceStore((s) => s.activeThreadId);
  const viewingFixture = useWorkspaceStore((s) => s.viewingFixture);
  const selectedModelId = useWorkspaceStore((s) => s.selectedModelId);
  const selectedImageModelId = useWorkspaceStore((s) => s.selectedImageModelId);
  const setSelectedImageModelId = useWorkspaceStore(
    (s) => s.setSelectedImageModelId
  );
  const imageStyle = useWorkspaceStore((s) => s.imageStyle);
  const setImageStyle = useWorkspaceStore((s) => s.setImageStyle);
  const imageAspectRatio = useWorkspaceStore((s) => s.imageAspectRatio);
  const setImageAspectRatio = useWorkspaceStore((s) => s.setImageAspectRatio);
  const dailyImageLocalUsage = useWorkspaceStore((s) => s.dailyImageLocalUsage);
  const readiness = useWorkspaceStore((s) => s.readiness);

  React.useEffect(() => {
    if (!rightPanelOpen) {
      return;
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRightPanel();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [rightPanelOpen, closeRightPanel]);

  if (!rightPanelOpen) {
    return null;
  }

  const activeThread = viewingFixture
    ? RICH_CONVERSATION_FIXTURE
    : threads.find((t) => t.id === activeThreadId) ?? null;

  const availableModels = getConfiguredChatModels(readiness);
  const modelCatalog =
    availableModels.length > 0 ? availableModels : CHAT_MODEL_CATALOG;

  const modelSpec =
    modelCatalog.find((m) => m.id === selectedModelId) ?? modelCatalog[0];

  const latestMeasuredUsage = activeThread?.messages
    .slice()
    .reverse()
    .find((m) => m.role === "assistant" && m.usage?.measured)?.usage;

  const content = (
    <div className="flex h-full w-80 flex-col border-l border-border bg-surface-sidebar/95 text-foreground lg:bg-surface-sidebar/60">
      <div className="flex h-13 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-foreground">
          {rightPanelMode === "image-settings" ? (
            <>
              <ImageIcon
                className="size-3.5 text-brand-accent"
                aria-hidden="true"
              />
              <span>Image Engine Specs</span>
            </>
          ) : (
            <>
              <Info className="size-3.5 text-brand-accent" aria-hidden="true" />
              <span>Conversation Details</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={closeRightPanel}
          aria-label="Close contextual panel"
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {rightPanelMode === "image-settings" ? (
          <>
            <div className="space-y-3 rounded-xl border border-border bg-surface-elevated p-3.5">
              <div>
                <p className="font-medium text-foreground">
                  Active Chat & Studio Defaults
                </p>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  Cloudflare Workers AI generates images inside conversations
                  and the studio (10,000 free Neurons/day pool).
                </p>
              </div>

              <div className="space-y-2 border-t border-border/60 pt-2.5">
                <label className="block text-[11px] font-medium text-muted-foreground">
                  Image model
                  <select
                    value={selectedImageModelId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedImageModelId(nextId);
                      const spec = IMAGE_MODEL_CATALOG.find(
                        (m) => m.id === nextId
                      );
                      if (
                        spec &&
                        !spec.supportedAspectRatios.includes(imageAspectRatio)
                      ) {
                        setImageAspectRatio(
                          spec.supportedAspectRatios[0] ?? "1:1"
                        );
                      }
                    }}
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-surface-main px-2 text-xs text-foreground"
                  >
                    {IMAGE_MODEL_CATALOG.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.displayName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[11px] font-medium text-muted-foreground">
                  Style preset
                  <select
                    value={imageStyle}
                    onChange={(e) =>
                      setImageStyle(e.target.value as ImageStylePreset)
                    }
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-surface-main px-2 text-xs text-foreground"
                  >
                    {IMAGE_STYLE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Aspect ratio
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(["1:1", "16:9", "9:16", "4:3", "3:4"] as ImageAspectRatio[]).map(
                      (ratio) => {
                        const activeSpec =
                          IMAGE_MODEL_CATALOG.find(
                            (m) => m.id === selectedImageModelId
                          ) ?? IMAGE_MODEL_CATALOG[0];
                        const supported =
                          activeSpec.supportedAspectRatios.includes(ratio);
                        return (
                          <button
                            key={ratio}
                            type="button"
                            disabled={!supported}
                            onClick={() => setImageAspectRatio(ratio)}
                            className={`h-7 rounded-md border px-2 text-[11px] font-medium ${
                              imageAspectRatio === ratio && supported
                                ? "border-brand-accent bg-surface-main text-brand-accent"
                                : "border-border bg-surface-main text-muted-foreground hover:text-foreground"
                            } disabled:cursor-not-allowed disabled:opacity-40`}
                          >
                            {ratio}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>

              {dailyImageLocalUsage ? (
                <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                  Process-local safety cap: {dailyImageLocalUsage.localCountToday}/
                  {dailyImageLocalUsage.configuredLocalCap} runs today
                </p>
              ) : null}
            </div>

            <div className="space-y-2.5">
              {IMAGE_MODEL_CATALOG.map((model) => (
                <div
                  key={model.id}
                  className="rounded-xl border border-border bg-surface-elevated p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {model.displayName}
                    </span>
                    <span className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-main px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {model.license}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {model.description}
                  </p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Aspect ratios: {model.supportedAspectRatios.join(", ")} ·{" "}
                    {model.minSteps}–{model.maxSteps} steps
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="rounded-xl border border-border bg-surface-elevated p-3.5">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Database
                  className="size-3.5 text-brand-accent"
                  aria-hidden="true"
                />
                <span>Thread Summary</span>
              </div>
              {activeThread ? (
                <dl className="mt-3 space-y-2">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Title</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {activeThread.title}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-border/60 pt-2">
                    <dt className="text-muted-foreground">Messages</dt>
                    <dd className="font-medium">
                      {activeThread.messages.length}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Storage</dt>
                    <dd className="font-medium">
                      {viewingFixture ? "In-memory fixture" : "Local IndexedDB"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      Last updated
                    </dt>
                    <dd className="mt-0.5 text-foreground/90">
                      {formatShortDate(activeThread.updatedAt)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-muted-foreground">
                  No active conversation selected. Submit a prompt to start
                  streaming.
                </p>
              )}
            </div>

            {latestMeasuredUsage ? (
              <div className="rounded-xl border border-border bg-surface-elevated p-3.5">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Gauge
                    className="size-3.5 text-brand-accent"
                    aria-hidden="true"
                  />
                  <span>Latest Turn Telemetry</span>
                </div>
                <dl className="mt-2.5 space-y-1.5 text-[11px] text-muted-foreground">
                  {typeof latestMeasuredUsage.clientVisibleTtftMs ===
                  "number" ? (
                    <div className="flex justify-between gap-2">
                      <dt>Client TTFT</dt>
                      <dd className="font-mono text-foreground">
                        {latestMeasuredUsage.clientVisibleTtftMs} ms
                      </dd>
                    </div>
                  ) : null}
                  {typeof latestMeasuredUsage.providerTtftMs === "number" ? (
                    <div className="flex justify-between gap-2">
                      <dt>Provider TTFT</dt>
                      <dd className="font-mono text-foreground">
                        {latestMeasuredUsage.providerTtftMs} ms
                      </dd>
                    </div>
                  ) : null}
                  {typeof latestMeasuredUsage.totalDurationMs === "number" ? (
                    <div className="flex justify-between gap-2">
                      <dt>Total duration</dt>
                      <dd className="font-mono text-foreground">
                        {latestMeasuredUsage.totalDurationMs} ms
                      </dd>
                    </div>
                  ) : null}
                  {typeof latestMeasuredUsage.tokensPerSecond === "number" ? (
                    <div className="flex justify-between gap-2">
                      <dt>Throughput</dt>
                      <dd className="font-mono text-foreground">
                        {latestMeasuredUsage.tokensPerSecond} tok/s
                      </dd>
                    </div>
                  ) : null}
                  {typeof latestMeasuredUsage.inputTokens === "number" ? (
                    <div className="flex justify-between gap-2">
                      <dt>Input / Output tokens</dt>
                      <dd className="font-mono text-foreground">
                        {latestMeasuredUsage.inputTokens} /{" "}
                        {latestMeasuredUsage.outputTokens ?? "—"}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ) : null}

            {modelSpec ? (
              <div className="rounded-xl border border-border bg-surface-elevated p-3.5">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Cpu
                    className="size-3.5 text-brand-accent"
                    aria-hidden="true"
                  />
                  <span>Selected Model</span>
                </div>
                <p className="mt-2 font-medium text-foreground">
                  {modelSpec.displayName}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {modelSpec.providerName} · {modelSpec.id}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {Math.round(modelSpec.contextWindowTokens / 1024)}K context ·{" "}
                  {modelSpec.defaultOutputCapTokens} max output/turn
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {modelSpec.freeTierNotes}
                </p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Status:{" "}
                  <span className="font-medium text-foreground">
                    {readiness.groqChatConfigured
                      ? "Configured (Groq streaming active)"
                      : "Pending GROQ_API_KEY in .env.local"}
                  </span>
                </p>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        onClick={closeRightPanel}
        aria-hidden="true"
      />
      <aside
        aria-label="Contextual details panel"
        className="fixed inset-y-0 right-0 z-50 h-full bg-surface-main lg:static lg:z-auto lg:bg-transparent"
      >
        {content}
      </aside>
    </>
  );
}
