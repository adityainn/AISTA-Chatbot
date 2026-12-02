"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FolderHeart,
  ImageIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  Square,
} from "lucide-react";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import { ResilientImage } from "@/components/ui/resilient-image";
import {
  buildSanitizedImageFilename,
  triggerImageDownload,
} from "@/lib/image/download";
import { useWorkspaceStore } from "@/stores/workspace-store";
import type { ImageAspectRatio, ImagePart } from "@/types/ai";

interface GeneratedImageMessageProps {
  part: ImagePart;
  onCancel?: () => void;
  onRegenerate?: (part: ImagePart) => void;
  onRetry?: (part: ImagePart) => void;
}

function getAspectClass(aspectRatio?: ImageAspectRatio): string {
  switch (aspectRatio) {
    case "16:9":
      return "aspect-video";
    case "9:16":
      return "aspect-[9/16]";
    case "4:3":
      return "aspect-[4/3]";
    case "3:4":
      return "aspect-[3/4]";
    case "1:1":
    default:
      return "aspect-square";
  }
}

function getFriendlyModelLabel(modelId?: string): string {
  if (!modelId) {
    return "Cloudflare Workers AI";
  }
  if (modelId === "@cf/black-forest-labs/flux-1-schnell") {
    return "FLUX.1 [schnell]";
  }
  if (modelId === "@cf/leonardo/lucid-origin") {
    return "Lucid Origin";
  }
  return modelId;
}

export function GeneratedImageMessage({
  part,
  onCancel,
  onRegenerate,
  onRetry,
}: GeneratedImageMessageProps) {
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [copiedPrompt, setCopiedPrompt] = React.useState(false);

  const creations = useWorkspaceStore((s) => s.creations);
  const isSavedToCreations = Boolean(
    part.creationId && creations.some((item) => item.id === part.creationId)
  );

  const aspectClass = getAspectClass(part.aspectRatio);
  const modelLabel = getFriendlyModelLabel(part.modelId);
  const filename = buildSanitizedImageFilename(
    part.prompt,
    part.mimeType,
    part.imageId
  );

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(part.prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    } catch {
      setCopiedPrompt(false);
    }
  };

  if (part.status === "pending") {
    return (
      <div
        data-testid="inline-image-pending"
        className={`my-3 flex w-full max-w-[440px] flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface-elevated p-4 ${aspectClass}`}
      >
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <Loader2
              className="size-3.5 animate-spin text-brand-accent"
              aria-hidden="true"
            />
            <span>{part.statusMessage ?? "Generating your image..."}</span>
          </span>
          <span className="rounded-md border border-border bg-surface-sidebar px-2 py-0.5 text-[11px] text-muted-foreground">
            {modelLabel}
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center py-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-surface-main text-muted-foreground">
              <ImageIcon className="size-4" aria-hidden="true" />
            </div>
            <p className="line-clamp-3 max-w-[280px] text-xs leading-relaxed text-muted-foreground">
              {part.prompt}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            {part.aspectRatio ? <span>{part.aspectRatio}</span> : null}
            {part.style && part.style !== "None" ? (
              <span>· {part.style}</span>
            ) : null}
          </div>

          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel image generation"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface-main px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (part.status === "error" || part.status === "aborted") {
    const isAborted = part.status === "aborted";
    return (
      <div
        data-testid={isAborted ? "inline-image-aborted" : "inline-image-error"}
        className="my-3 w-full max-w-[460px] rounded-xl border border-border bg-surface-elevated p-4"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle
            className={`mt-0.5 size-4 shrink-0 ${
              isAborted ? "text-muted-foreground" : "text-destructive"
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-medium text-foreground">
              {isAborted
                ? "Image generation stopped"
                : "Image generation failed"}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {part.errorMessage ??
                (isAborted
                  ? "Generation was cancelled before completion."
                  : "Unable to complete image generation.")}
            </p>
            <p className="line-clamp-2 text-[11px] text-muted-foreground/80">
              Prompt: {part.prompt}
            </p>
          </div>
        </div>

        {onRetry ? (
          <div className="mt-3 flex items-center justify-end">
            <button
              type="button"
              onClick={() => onRetry(part)}
              aria-label="Retry image generation"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface-main px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <div
        data-testid="inline-image-ready"
        className="my-3 w-full max-w-[480px] overflow-hidden rounded-xl border border-border bg-surface-elevated"
      >
        <div
          className={`relative w-full overflow-hidden bg-surface-main ${
            part.url ? "" : aspectClass
          }`}
        >
          {part.url ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Open full-screen image preview"
              className="group relative block w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ResilientImage
                src={part.url}
                alt={part.prompt}
                creationId={part.imageId}
                className="block max-h-[520px] w-full bg-surface-main object-contain"
              />
              <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/70 px-2 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize2 className="size-3" aria-hidden="true" />
                <span>Preview</span>
              </span>
            </button>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <ImageIcon className="size-6 text-muted-foreground" />
              <p className="max-w-xs text-xs text-muted-foreground">
                Image preview unavailable in storage. Use Regenerate to create
                a fresh render.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-border/80 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="rounded bg-surface-sidebar px-1.5 py-0.5 font-medium text-foreground">
                {modelLabel}
              </span>
              {part.aspectRatio ? <span>{part.aspectRatio}</span> : null}
              {part.style && part.style !== "None" ? (
                <span>· {part.style}</span>
              ) : null}
              {typeof part.durationMs === "number" ? (
                <span>· {(part.durationMs / 1000).toFixed(2)}s</span>
              ) : null}
              {isSavedToCreations ? (
                <Link
                  href="/creations"
                  className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-foreground/85 transition-colors hover:bg-accent hover:text-foreground"
                >
                  <FolderHeart
                    className="size-2.5 text-brand-accent"
                    aria-hidden="true"
                  />
                  <span>Saved to My Creations</span>
                </Link>
              ) : null}
            </div>

            <div className="flex items-center gap-1">
              {part.url ? (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Preview image"
                  title="Preview full-screen"
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}

              {part.url ? (
                <button
                  type="button"
                  onClick={() => triggerImageDownload(part.url!, filename)}
                  aria-label="Download image"
                  title="Download image"
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={onRegenerate ? () => onRegenerate(part) : undefined}
                disabled={!onRegenerate}
                aria-label="Regenerate image"
                title={
                  onRegenerate
                    ? "Regenerate image"
                    : "Regenerate is unavailable for fixtures"
                }
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                aria-label="Copy image prompt"
                title="Copy prompt"
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {copiedPrompt ? (
                  <Check
                    className="size-3.5 text-brand-accent"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setDetailsOpen((prev) => !prev)}
                aria-label="Image details"
                aria-expanded={detailsOpen}
                title="Toggle image details"
                className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span>Details</span>
                {detailsOpen ? (
                  <ChevronUp className="size-3" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {detailsOpen ? (
            <div className="space-y-1.5 rounded-lg border border-border bg-surface-main p-2.5 text-[11px] text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">Prompt: </span>
                <span>{part.prompt}</span>
              </div>
              {part.effectivePrompt && part.effectivePrompt !== part.prompt ? (
                <div>
                  <span className="font-medium text-foreground">
                    Effective prompt:{" "}
                  </span>
                  <span>{part.effectivePrompt}</span>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {part.width && part.height ? (
                  <span>
                    Size: {part.width}×{part.height}
                  </span>
                ) : null}
                {typeof part.steps === "number" ? (
                  <span>Steps: {part.steps}</span>
                ) : null}
                {typeof part.seed === "number" ? (
                  <span>Seed: {part.seed}</span>
                ) : null}
                {typeof part.estimatedNeurons === "number" ? (
                  <span>Est. compute: ~{part.estimatedNeurons} Neurons</span>
                ) : null}
                {part.providerId ? (
                  <span>Provider: {part.providerId}</span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {part.url ? (
        <ImageLightbox
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          src={part.url}
          prompt={part.prompt}
          effectivePrompt={part.effectivePrompt}
          modelLabel={modelLabel}
          aspectRatio={part.aspectRatio}
          mimeType={part.mimeType}
          width={part.width}
          height={part.height}
          style={part.style}
          durationMs={part.durationMs}
          seed={part.seed}
          estimatedNeurons={part.estimatedNeurons}
          imageId={part.imageId}
          onRegenerate={onRegenerate ? () => onRegenerate(part) : undefined}
        />
      ) : null}
    </>
  );
}
