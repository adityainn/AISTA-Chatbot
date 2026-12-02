"use client";

import * as React from "react";
import { Download, X } from "lucide-react";

interface ImageLightboxProps {
  open: boolean;
  onClose: () => void;
  src: string;
  prompt: string;
  modelLabel?: string;
  aspectRatio?: string;
}

export function ImageLightbox({
  open,
  onClose,
  src,
  prompt,
  modelLabel,
  aspectRatio,
}: ImageLightboxProps) {
  React.useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image full-screen preview"
      className="fixed inset-0 z-50 flex flex-col bg-black/85 p-4 sm:p-6"
    >
      <div className="flex items-center justify-between gap-4 text-xs text-zinc-200">
        <div className="min-w-0">
          <p className="truncate font-medium text-white">{prompt}</p>
          {modelLabel || aspectRatio ? (
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {[modelLabel, aspectRatio].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={src}
            download="aista-creation.png"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>Download</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="mt-4 flex min-h-0 flex-1 items-center justify-center"
        onClick={onClose}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={prompt}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-xl border border-zinc-800 object-contain"
        />
      </div>
    </div>
  );
}
