"use client";

import * as React from "react";
import { Cpu, Database, Image as ImageIcon, Info, X } from "lucide-react";
import {
  CHAT_MODEL_CATALOG,
  IMAGE_MODEL_CATALOG,
} from "@/lib/ai/registry/models";
import { RICH_CONVERSATION_FIXTURE } from "@/lib/persistence/fixtures";
import { useWorkspaceStore } from "@/stores/workspace-store";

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

  const modelSpec =
    CHAT_MODEL_CATALOG.find((m) => m.id === selectedModelId) ??
    CHAT_MODEL_CATALOG[0];

  const content = (
    <div className="flex h-full w-80 flex-col border-l border-border bg-surface-sidebar/60 text-foreground">
      <div className="flex h-13 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-foreground">
          {rightPanelMode === "image-settings" ? (
            <>
              <ImageIcon className="size-3.5 text-brand-accent" aria-hidden="true" />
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
            <div className="space-y-2">
              <p className="font-medium text-foreground">
                Cloudflare Workers AI Catalog
              </p>
              <p className="leading-relaxed text-muted-foreground">
                Image generation activates in Milestone D using verified
                zero-cost Workers AI models (10,000 free Neurons/day).
              </p>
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
                    Aspect ratios: {model.supportedAspectRatios.join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="rounded-xl border border-border bg-surface-elevated p-3.5">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Database className="size-3.5 text-brand-accent" aria-hidden="true" />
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
                  No active conversation selected. Submit a prompt to create a
                  local thread.
                </p>
              )}
            </div>

            {modelSpec ? (
              <div className="rounded-xl border border-border bg-surface-elevated p-3.5">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Cpu className="size-3.5 text-brand-accent" aria-hidden="true" />
                  <span>Selected Model</span>
                </div>
                <p className="mt-2 font-medium text-foreground">
                  {modelSpec.displayName}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {modelSpec.providerName} ·{" "}
                  {Math.round(modelSpec.contextWindowTokens / 1024)}K context
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {modelSpec.freeTierNotes}
                </p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Backend status:{" "}
                  <span className="font-medium text-foreground">
                    {readiness.groqChatConfigured
                      ? "Key detected (activates Milestone C)"
                      : "Pending key (Milestone C)"}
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
