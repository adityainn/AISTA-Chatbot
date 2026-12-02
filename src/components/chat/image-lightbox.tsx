"use client";

import React from "react";
import { Check, Copy, Download, RefreshCw, Trash2, X } from "lucide-react";
import {
  buildSanitizedImageFilename,
  triggerImageDownload,
} from "@/lib/image/download";
import type {
  ImageAspectRatio,
  ImagePart,
  ImageStylePreset,
} from "@/types/ai";

interface ImageLightboxProps {
  open: boolean;
  onClose: () => void;
  src: string;
  prompt: string;
  effectivePrompt?: string;
  modelLabel?: string;
  aspectRatio?: ImageAspectRatio;
  mimeType?: ImagePart["mimeType"];
  width?: number;
  height?: number;
  style?: ImageStylePreset;
  durationMs?: number;
  seed?: number;
  estimatedNeurons?: number;
  imageId?: string;
  onRegenerate?: () => void;
  onDelete?: () => void;
}

export function ImageLightbox({
  open,
  onClose,
  src,
  prompt,
  effectivePrompt,
  modelLabel,
  aspectRatio,
  mimeType,
  width,
  height,
  style,
  durationMs,
  seed,
  estimatedNeurons,
  imageId,
  onRegenerate,
  onDelete,
}: ImageLightboxProps) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !src) {
    return null;
  }

  const filename = buildSanitizedImageFilename(prompt, mimeType, imageId);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image full-screen preview"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-surface-elevated text-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {modelLabel ? (
              <span className="rounded-md border border-border bg-surface-sidebar px-2 py-0.5 font-medium text-foreground">
                {modelLabel}
              </span>
            ) : null}
            {style && style !== "None" ? (
              <span className="rounded-md border border-border px-2 py-0.5">
                {style}
              </span>
            ) : null}
            {aspectRatio ? (
              <span className="rounded-md border border-border px-2 py-0.5">
                {aspectRatio}
              </span>
            ) : null}
            {width && height ? (
              <span>
                {width} × {height}
              </span>
            ) : null}
            {typeof durationMs === "number" ? (
              <span>{(durationMs / 1000).toFixed(2)}s</span>
            ) : null}
            {typeof estimatedNeurons === "number" ? (
              <span>~{estimatedNeurons} Neurons</span>
            ) : null}
            {typeof seed === "number" ? <span>Seed {seed}</span> : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-surface-main p-4 sm:p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={prompt}
            className="max-h-[68vh] w-auto max-w-full rounded-lg border border-border object-contain"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-border bg-surface-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs leading-relaxed text-foreground">{prompt}</p>
            {effectivePrompt && effectivePrompt !== prompt ? (
              <p className="truncate text-[11px] text-muted-foreground">
                Enhanced prompt: {effectivePrompt}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {copied ? (
                <>
                  <Check className="size-3.5 text-brand-accent" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>Copy prompt</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => triggerImageDownload(src, filename)}
              aria-label="Download previewed image"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Download className="size-3.5" />
              <span>Download</span>
            </button>

            {onRegenerate ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRegenerate();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <RefreshCw className="size-3.5" />
                <span>Regenerate</span>
              </button>
            ) : null}

            {onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete();
                }}
                aria-label="Delete creation"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/40 px-2.5 text-xs text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Trash2 className="size-3.5" />
                <span>Delete</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
