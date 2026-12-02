"use client";

import * as React from "react";
import { Check, ChevronDown, Cpu } from "lucide-react";
import {
  CHAT_MODEL_CATALOG,
  getConfiguredChatModels,
} from "@/lib/ai/registry/models";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface ModelSelectorProps {
  compact?: boolean;
  placement?: "top" | "bottom";
  className?: string;
}

/**
 * Displays configured models with factual provider & underlying model identity.
 * When GROQ_API_KEY is not configured, shows an honest pending-configuration state.
 */
export function ModelSelector({
  compact = false,
  placement = "top",
  className,
}: ModelSelectorProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const selectedModelId = useWorkspaceStore((s) => s.selectedModelId);
  const setSelectedModelId = useWorkspaceStore((s) => s.setSelectedModelId);
  const readiness = useWorkspaceStore((s) => s.readiness);

  const configuredModels = React.useMemo(
    () => getConfiguredChatModels(readiness),
    [readiness]
  );

  const displayList =
    configuredModels.length > 0 ? configuredModels : CHAT_MODEL_CATALOG;

  const selectedModel =
    displayList.find((m) => m.id === selectedModelId) ?? displayList[0];

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select AI model"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-transparent text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
          compact
            ? "h-8 px-2.5"
            : "h-9 border-border bg-surface-elevated px-3 text-foreground"
        )}
      >
        <Cpu className="size-3.5 shrink-0 text-brand-accent" aria-hidden="true" />
        <span className="max-w-[160px] truncate sm:max-w-[230px]">
          {readiness.groqChatConfigured
            ? (selectedModel?.displayName ?? "Select model")
            : "No key configured"}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 transition-transform",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Available models"
          className={cn(
            "absolute left-0 z-40 w-76 rounded-xl border border-border bg-surface-elevated p-1.5 shadow-lg sm:w-84",
            placement === "bottom" ? "top-full mt-2" : "bottom-full mb-2"
          )}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground">
            <span>Groq Language Models</span>
            <span className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-main px-1.5 py-0.5 text-[10px]">
              {readiness.groqChatConfigured
                ? `${configuredModels.length} configured`
                : "Pending GROQ_API_KEY"}
            </span>
          </div>

          {!readiness.groqChatConfigured ? (
            <p className="mx-2 my-1.5 rounded-lg border border-border/70 bg-surface-main px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
              Add <code className="font-mono text-foreground">GROQ_API_KEY</code>{" "}
              to <code className="font-mono text-foreground">.env.local</code>{" "}
              and restart the server to activate live streaming.
            </p>
          ) : null}

          <div className="mt-1 space-y-0.5">
            {displayList.map((model) => {
              const isSelected = model.id === selectedModel?.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedModelId(model.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    isSelected
                      ? "bg-surface-main text-foreground"
                      : "text-foreground/90 hover:bg-accent"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span className="truncate">{model.displayName}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {model.description}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground/85">
                      {model.providerName} · {model.id} ·{" "}
                      {Math.round(model.contextWindowTokens / 1024)}K ctx
                    </p>
                  </div>
                  {isSelected ? (
                    <Check
                      className="mt-0.5 size-3.5 shrink-0 text-brand-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
