"use client";

import * as React from "react";
import { Check, Copy, Download, Maximize2, RefreshCw, Trash2 } from "lucide-react";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import type { SampleGalleryItem } from "@/lib/persistence/fixtures";

interface MasonryGalleryProps {
  items: readonly SampleGalleryItem[];
  onDelete?: (id: string) => void;
  onRegenerate?: (prompt: string) => void;
}

export function MasonryGallery({
  items,
  onDelete,
  onRegenerate,
}: MasonryGalleryProps) {
  const [previewItem, setPreviewItem] = React.useState<SampleGalleryItem | null>(
    null
  );
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyPrompt = async (item: SampleGalleryItem) => {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <>
      <div className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3">
        {items.map((item) => (
          <figure
            key={item.id}
            className="group break-inside-avoid overflow-hidden rounded-xl border border-border bg-surface-elevated"
          >
            <div className="relative bg-surface-main">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.dataUrl}
                alt={item.prompt}
                className="block h-auto w-full object-cover"
              />
              <span className="absolute top-2.5 left-2.5 rounded-md border border-border bg-surface-main/90 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {item.label} · {item.aspectRatio}
              </span>
            </div>

            <figcaption className="border-t border-border/70 p-3">
              <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
                {item.prompt}
              </p>

              <div className="mt-2.5 flex items-center justify-between gap-1 text-muted-foreground">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {item.title}
                </span>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    aria-label={`Preview ${item.title}`}
                    title="Full-screen preview"
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Maximize2 className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(item)}
                    aria-label={`Copy prompt for ${item.title}`}
                    title="Copy prompt"
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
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
                  <a
                    href={item.dataUrl}
                    download={`${item.id}.svg`}
                    aria-label={`Download ${item.title}`}
                    title="Download"
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    disabled={!onRegenerate}
                    onClick={() => onRegenerate?.(item.prompt)}
                    aria-label={`Regenerate ${item.title}`}
                    title={
                      onRegenerate
                        ? "Regenerate"
                        : "Regenerate activates in Milestone D"
                    }
                    className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  </button>
                  {onDelete ? (
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      title="Delete"
                      className="inline-flex size-7 items-center justify-center rounded-md hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>

      {previewItem ? (
        <ImageLightbox
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          src={previewItem.dataUrl}
          prompt={previewItem.prompt}
          modelLabel={previewItem.label}
          aspectRatio={previewItem.aspectRatio}
        />
      ) : null}
    </>
  );
}
