"use client";

import * as React from "react";
import {
  Check,
  Copy,
  Download,
  Maximize2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import { ResilientImage } from "@/components/ui/resilient-image";
import {
  buildSanitizedImageFilename,
  triggerImageDownload,
} from "@/lib/image/download";
import type { ImageCreationRecord } from "@/types/ai";

interface MasonryGalleryProps {
  items: readonly ImageCreationRecord[];
  onDelete?: (id: string) => void | Promise<void>;
  onRegenerate?: (item: ImageCreationRecord) => void | Promise<void>;
}

function getFriendlyModelLabel(modelId: string): string {
  if (modelId === "@cf/black-forest-labs/flux-1-schnell") {
    return "FLUX.1 [schnell]";
  }
  if (modelId === "@cf/leonardo/lucid-origin") {
    return "Lucid Origin";
  }
  return modelId;
}

export function MasonryGallery({
  items,
  onDelete,
  onRegenerate,
}: MasonryGalleryProps) {
  const [previewItem, setPreviewItem] =
    React.useState<ImageCreationRecord | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyPrompt = async (item: ImageCreationRecord) => {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <>
      <div
        data-testid="creations-masonry-gallery"
        className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3"
      >
        {items.map((item) => {
          const filename = buildSanitizedImageFilename(
            item.prompt,
            item.mimeType,
            item.id
          );
          const modelLabel = getFriendlyModelLabel(item.modelId);

          return (
            <figure
              key={item.id}
              data-testid="creation-card"
              className="group break-inside-avoid overflow-hidden rounded-xl border border-border bg-surface-elevated transition-colors hover:border-ring/50"
            >
              <button
                type="button"
                onClick={() => setPreviewItem(item)}
                aria-label={`Preview creation: ${item.prompt}`}
                className="relative block w-full overflow-hidden bg-surface-main text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ResilientImage
                  src={item.dataUrl}
                  alt={item.prompt}
                  creationId={item.id}
                  className="block h-auto w-full object-contain"
                />
                <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/70 px-2 py-0.5 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 className="size-3" aria-hidden="true" />
                  <span>Preview</span>
                </span>
              </button>

              <figcaption className="space-y-2 border-t border-border/80 p-3">
                <p className="line-clamp-2 text-xs leading-relaxed text-foreground">
                  {item.prompt}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="rounded bg-surface-sidebar px-1.5 py-0.5 font-medium text-foreground">
                      {modelLabel}
                    </span>
                    <span>{item.aspectRatio}</span>
                    {item.style && item.style !== "None" ? (
                      <span>· {item.style}</span>
                    ) : null}
                    {typeof item.durationMs === "number" ? (
                      <span>· {(item.durationMs / 1000).toFixed(2)}s</span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      aria-label="Preview image"
                      title="Full-screen preview"
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Maximize2 className="size-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        triggerImageDownload(item.dataUrl, filename)
                      }
                      aria-label="Download image"
                      title="Download image"
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(item)}
                      aria-label="Copy prompt"
                      title="Copy prompt"
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {copiedId === item.id ? (
                        <Check
                          className="size-3.5 text-brand-accent"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {onRegenerate ? (
                      <button
                        type="button"
                        onClick={() => void onRegenerate(item)}
                        aria-label="Regenerate creation"
                        title="Regenerate with this prompt"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}

                    {onDelete ? (
                      <button
                        type="button"
                        onClick={() => void onDelete(item.id)}
                        aria-label="Delete creation"
                        title="Remove from My Creations"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {previewItem ? (
        <ImageLightbox
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          src={previewItem.dataUrl}
          prompt={previewItem.prompt}
          effectivePrompt={previewItem.effectivePrompt}
          modelLabel={getFriendlyModelLabel(previewItem.modelId)}
          aspectRatio={previewItem.aspectRatio}
          mimeType={previewItem.mimeType}
          width={previewItem.width}
          height={previewItem.height}
          style={previewItem.style}
          durationMs={previewItem.durationMs}
          seed={previewItem.seed}
          estimatedNeurons={previewItem.estimatedNeurons}
          imageId={previewItem.id}
          onRegenerate={
            onRegenerate ? () => void onRegenerate(previewItem) : undefined
          }
          onDelete={onDelete ? () => void onDelete(previewItem.id) : undefined}
        />
      ) : null}
    </>
  );
}
