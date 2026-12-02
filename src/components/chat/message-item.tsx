"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Maximize2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { extractMessagePlainText } from "@/lib/persistence/thread-helpers";
import type { ImagePart, UnifiedMessage } from "@/types/ai";

interface MessageItemProps {
  message: UnifiedMessage;
  isFixture?: boolean;
  onEditUserMessage?: (messageId: string, nextText: string) => void;
  onRegenerate?: () => void;
  onRetry?: () => void;
  onStop?: () => void;
}

function ImageAttachmentCard({
  part,
  onRegenerate,
}: {
  part: ImagePart;
  onRegenerate?: () => void;
}) {
  const [lightboxOpen, setLightboxOpen] = React.useState(false);

  if (part.status === "pending") {
    return (
      <div className="my-3 max-w-md rounded-xl border border-border bg-surface-elevated p-4">
        <div className="flex aspect-video w-full animate-pulse items-center justify-center rounded-lg bg-surface-main text-xs text-muted-foreground">
          Generating image...
        </div>
        <p className="mt-2 truncate text-xs text-muted-foreground">
          {part.prompt}
        </p>
      </div>
    );
  }

  if (part.status === "error") {
    return (
      <div className="my-3 flex max-w-md items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <div>
          <p className="font-medium">Image generation failed</p>
          <p className="mt-0.5 text-muted-foreground">
            {part.errorMessage ?? "Unable to complete image generation."}
          </p>
        </div>
      </div>
    );
  }

  if (!part.url) {
    return null;
  }

  return (
    <>
      <div className="my-3 max-w-lg overflow-hidden rounded-xl border border-border bg-surface-elevated">
        <div className="relative bg-surface-main">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={part.url}
            alt={part.prompt}
            className="h-auto w-full object-cover"
          />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-2 text-xs">
          <p className="min-w-0 truncate text-muted-foreground">{part.prompt}</p>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Preview image"
              title="Full-screen preview"
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
            </button>
            <a
              href={part.url}
              download="aista-image.png"
              aria-label="Download image"
              title="Download"
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Download className="size-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onRegenerate}
              disabled={!onRegenerate}
              aria-label="Regenerate image"
              title={
                onRegenerate
                  ? "Regenerate image"
                  : "Image regeneration activates in Milestone D"
              }
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <ImageLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        src={part.url}
        prompt={part.prompt}
        modelLabel={part.modelId}
        aspectRatio={part.aspectRatio}
      />
    </>
  );
}

export function MessageItem({
  message,
  isFixture = false,
  onEditUserMessage,
  onRegenerate,
  onRetry,
  onStop,
}: MessageItemProps) {
  const [copied, setCopied] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  const plainText = React.useMemo(
    () => extractMessagePlainText(message),
    [message]
  );
  const [editValue, setEditValue] = React.useState(plainText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  if (message.role === "user") {
    return (
      <article
        aria-label="User message"
        className="group flex flex-col items-end"
      >
        {editing ? (
          <div className="w-full max-w-xl rounded-2xl border border-ring/70 bg-surface-elevated p-3">
            <textarea
              rows={3}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              aria-label="Edit user message"
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground focus:outline-none"
              autoFocus
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditValue(plainText);
                  setEditing(false);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={!editValue.trim()}
                onClick={() => {
                  onEditUserMessage?.(message.id, editValue.trim());
                  setEditing(false);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                <Check className="size-3" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-[85%] rounded-2xl border border-border/80 bg-surface-elevated px-4 py-2.5 text-[15px] leading-relaxed text-foreground whitespace-pre-wrap sm:max-w-[75%]">
            {plainText}
          </div>
        )}

        <div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy message"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {copied ? (
              <Check className="size-3 text-brand-accent" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          {onEditUserMessage && !isFixture ? (
            <button
              type="button"
              onClick={() => {
                setEditValue(plainText);
                setEditing(true);
              }}
              aria-label="Edit message"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Pencil className="size-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <article aria-label="Assistant message" className="group flex gap-3.5">
      <div className="mt-0.5 shrink-0">
        <AistaLogo size={24} showWordmark={false} />
      </div>

      <div className="min-w-0 flex-1">
        {message.status === "routing" || message.status === "streaming" ? (
          <div className="mb-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-brand-accent" />
            <span>
              {message.status === "routing" ? "Routing request..." : "Streaming response..."}
            </span>
          </div>
        ) : null}

        {message.parts.map((part, idx) => {
          if (part.kind === "text") {
            return <MarkdownRenderer key={idx} content={part.text} />;
          }
          if (part.kind === "code") {
            return (
              <MarkdownRenderer
                key={idx}
                content={`\`\`\`${part.language}\n${part.code}\n\`\`\``}
              />
            );
          }
          if (part.kind === "image") {
            return (
              <ImageAttachmentCard
                key={part.imageId}
                part={part}
                onRegenerate={onRegenerate}
              />
            );
          }
          return null;
        })}

        {message.status === "error" && message.error ? (
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-foreground">
            <span className="inline-flex items-center gap-2">
              <AlertCircle
                className="size-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <span>{message.error.message}</span>
            </span>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-elevated px-2.5 text-xs font-medium hover:bg-accent"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Assistant Action Bar */}
        <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy response"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {copied ? (
              <Check className="size-3 text-brand-accent" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          <button
            type="button"
            onClick={onRegenerate}
            disabled={!onRegenerate}
            title={
              onRegenerate
                ? "Regenerate response"
                : "Regenerate activates with live streaming in Milestone C"
            }
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            <span>Regenerate</span>
          </button>

          {message.status === "streaming" && onStop ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-foreground hover:bg-accent"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
