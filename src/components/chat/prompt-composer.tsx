"use client";

import * as React from "react";
import {
  ArrowUp,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { ModelSelector } from "@/components/chat/model-selector";
import { IMAGE_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface PromptComposerProps {
  scopeKey: string;
  onSubmit: (promptText: string) => void | Promise<void>;
  onStop?: () => void;
  isGenerating?: boolean;
  variant?: "centered" | "docked";
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

/**
 * Reusable auto-expanding multimodal prompt composer.
 * Preserves per-thread drafts, handles Enter/Shift+Enter, and labels unsupported tools honestly.
 */
export function PromptComposer({
  scopeKey,
  onSubmit,
  onStop,
  isGenerating = false,
  variant = "docked",
  textareaRef: externalRef,
}: PromptComposerProps) {
  const internalRef = React.useRef<HTMLTextAreaElement>(null);
  const resolvedRef = externalRef ?? internalRef;
  const toolsMenuRef = React.useRef<HTMLDivElement>(null);

  const [toolsOpen, setToolsOpen] = React.useState(false);

  const draftText = useWorkspaceStore((s) => s.drafts[scopeKey] ?? "");
  const setDraft = useWorkspaceStore((s) => s.setDraft);
  const imageMode = useWorkspaceStore((s) => s.imageMode);
  const setImageMode = useWorkspaceStore((s) => s.setImageMode);
  const toggleImageMode = useWorkspaceStore((s) => s.toggleImageMode);
  const selectedImageModelId = useWorkspaceStore((s) => s.selectedImageModelId);
  const imageStyle = useWorkspaceStore((s) => s.imageStyle);
  const imageAspectRatio = useWorkspaceStore((s) => s.imageAspectRatio);
  const openRightPanel = useWorkspaceStore((s) => s.openRightPanel);

  const activeImageModelLabel =
    IMAGE_MODEL_CATALOG.find((m) => m.id === selectedImageModelId)?.displayName ??
    "FLUX.1 [schnell]";

  // Auto-expand textarea cleanly up to 200px height.
  React.useLayoutEffect(() => {
    const el = resolvedRef.current;
    if (!el) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draftText, resolvedRef]);

  React.useEffect(() => {
    if (!toolsOpen) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (
        toolsMenuRef.current &&
        !toolsMenuRef.current.contains(event.target as Node)
      ) {
        setToolsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setToolsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [toolsOpen]);

  const canSubmit = draftText.trim().length > 0 && !isGenerating;

  const triggerSubmit = () => {
    const trimmed = draftText.trim();
    if (!trimmed || isGenerating) {
      return;
    }
    void onSubmit(trimmed);
  };

  return (
    <div
      className={cn(
        "w-full rounded-2xl border border-border bg-surface-elevated transition-colors focus-within:border-ring/80",
        variant === "centered" ? "shadow-sm" : "shadow-md"
      )}
    >
      {imageMode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-brand-accent">
            <ImageIcon className="size-3.5" aria-hidden="true" />
            <span>
              Image mode · {activeImageModelLabel}
              {imageStyle !== "None" ? ` · ${imageStyle}` : ""} ·{" "}
              {imageAspectRatio}
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openRightPanel("image-settings")}
              className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              Options
            </button>
            <button
              type="button"
              onClick={() => setImageMode(false)}
              aria-label="Disable image generation mode"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="px-3.5 pt-3 pb-1.5">
        <textarea
          ref={resolvedRef}
          rows={variant === "centered" ? 2 : 1}
          value={draftText}
          onChange={(e) => setDraft(scopeKey, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              triggerSubmit();
            }
          }}
          placeholder={
            imageMode
              ? "Describe the image you want to create..."
              : "Ask AISTA anything..."
          }
          aria-label="Message prompt"
          className="max-h-[200px] min-h-[44px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {/* Attachment button — honestly disabled until backend exists */}
          <button
            type="button"
            disabled
            aria-label="Attachments unavailable"
            title="File attachments are not implemented yet"
            className="inline-flex size-8 cursor-not-allowed items-center justify-center rounded-lg text-muted-foreground/50"
          >
            <Paperclip className="size-4" aria-hidden="true" />
          </button>

          {/* Image Generation Mode toggle */}
          <button
            type="button"
            onClick={toggleImageMode}
            aria-pressed={imageMode}
            title="Toggle image generation mode"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              imageMode
                ? "border border-brand-accent/50 bg-surface-main text-brand-accent"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <ImageIcon className="size-3.5" aria-hidden="true" />
            <span>Image</span>
          </button>

          {/* Tools Menu */}
          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-expanded={toolsOpen}
              aria-haspopup="menu"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Wrench className="size-3.5" aria-hidden="true" />
              <span>Tools</span>
            </button>

            {toolsOpen ? (
              <div
                role="menu"
                className={cn(
                  "absolute left-0 z-40 w-64 rounded-xl border border-border bg-surface-elevated p-1.5 shadow-lg",
                  variant === "centered" ? "top-full mt-2" : "bottom-full mb-2"
                )}
              >
                <p className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  Multimodal Tools
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    toggleImageMode();
                    setToolsOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-foreground hover:bg-accent"
                >
                  <span>Image generation mode</span>
                  <span className="text-[10px] text-brand-accent">
                    {imageMode ? "On" : "Off"}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled
                  className="flex w-full cursor-not-allowed items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-muted-foreground/60"
                >
                  <span>Web search</span>
                  <span className="text-[10px]">Planned</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled
                  className="flex w-full cursor-not-allowed items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-muted-foreground/60"
                >
                  <span>Document analysis</span>
                  <span className="text-[10px]">Planned</span>
                </button>
              </div>
            ) : null}
          </div>

          <ModelSelector
            compact
            placement={variant === "centered" ? "bottom" : "top"}
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Microphone control — honestly disabled until voice input is implemented */}
          <button
            type="button"
            disabled
            aria-label="Voice input unavailable"
            title="Voice input is not implemented yet"
            className="inline-flex size-8 cursor-not-allowed items-center justify-center rounded-lg text-muted-foreground/50"
          >
            <Mic className="size-4" aria-hidden="true" />
          </button>

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generation"
              title="Stop generation"
              className="inline-flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Square className="size-3.5 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerSubmit}
              disabled={!canSubmit}
              aria-label="Send message"
              title="Send (Enter)"
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                canSubmit
                  ? "bg-primary text-primary-foreground hover:opacity-90"
                  : "cursor-not-allowed bg-surface-main text-muted-foreground/50"
              )}
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
