"use client";

import * as React from "react";
import { Eye, EyeOff, Image as ImageIcon, Lock, Sliders, Sparkles } from "lucide-react";
import { MasonryGallery } from "@/components/images/masonry-gallery";
import { Button } from "@/components/ui/button";
import { IMAGE_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { SAMPLE_IMAGE_GALLERY_FIXTURES } from "@/lib/persistence/fixtures";
import { cn } from "@/lib/utils";
import type { ImageAspectRatio } from "@/types/ai";

const ASPECT_RATIOS: readonly ImageAspectRatio[] = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
];

const STYLES = [
  "Natural",
  "Architectural",
  "Cinematic",
  "Editorial",
  "Minimalist",
] as const;

export function ImageStudio() {
  const [prompt, setPrompt] = React.useState("");
  const [selectedModelId, setSelectedModelId] = React.useState<string>(
    IMAGE_MODEL_CATALOG[0]?.id ?? "@cf/black-forest-labs/flux-1-schnell"
  );
  const [aspectRatio, setAspectRatio] = React.useState<ImageAspectRatio>("1:1");
  const [style, setStyle] = React.useState<string>("Natural");
  const [showSamplePreview, setShowSamplePreview] = React.useState(false);

  const selectedModel =
    IMAGE_MODEL_CATALOG.find((m) => m.id === selectedModelId) ??
    IMAGE_MODEL_CATALOG[0];

  const supportsAspect = (ratio: ImageAspectRatio) =>
    selectedModel?.supportedAspectRatios.includes(ratio) ?? ratio === "1:1";

  return (
    <div className="h-full overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Heading */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Create with AISTA
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Dedicated image workspace · Real Cloudflare Workers AI generation
              activates in Milestone D.
            </p>
          </div>

          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface-elevated px-3 py-1 text-xs text-muted-foreground">
            <Lock className="size-3 text-brand-accent" aria-hidden="true" />
            <span>UI Foundation · Milestone B</span>
          </span>
        </div>

        {/* Image Prompt Composer */}
        <section
          aria-label="Image prompt composer"
          className="rounded-2xl border border-border bg-surface-elevated p-4 sm:p-5"
        >
          <label
            htmlFor="aista-image-prompt"
            className="block text-xs font-medium text-muted-foreground"
          >
            Image prompt
          </label>
          <textarea
            id="aista-image-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the scene, lighting, subject, and composition..."
            className="mt-2 w-full resize-none rounded-xl border border-border bg-surface-main px-3.5 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />

          <div className="mt-4 grid gap-4 md:grid-cols-4">
            {/* Model */}
            <div>
              <label
                htmlFor="aista-image-model"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Image model
              </label>
              <select
                id="aista-image-model"
                value={selectedModelId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedModelId(nextId);
                  const nextSpec = IMAGE_MODEL_CATALOG.find(
                    (m) => m.id === nextId
                  );
                  if (
                    nextSpec &&
                    !nextSpec.supportedAspectRatios.includes(aspectRatio)
                  ) {
                    setAspectRatio(nextSpec.supportedAspectRatios[0] ?? "1:1");
                  }
                }}
                className="mt-1.5 h-9 w-full rounded-lg border border-border bg-surface-main px-2.5 text-xs text-foreground focus:border-ring focus:outline-none"
              >
                {IMAGE_MODEL_CATALOG.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.displayName}
                  </option>
                ))}
              </select>
            </div>

            {/* Aspect Ratio */}
            <div>
              <span className="block text-[11px] font-medium text-muted-foreground">
                Aspect ratio
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {ASPECT_RATIOS.map((ratio) => {
                  const allowed = supportsAspect(ratio);
                  return (
                    <button
                      key={ratio}
                      type="button"
                      disabled={!allowed}
                      onClick={() => setAspectRatio(ratio)}
                      title={
                        allowed
                          ? `Select ${ratio}`
                          : `${selectedModel?.displayName ?? "Selected model"} uses preset 1:1 dimensions`
                      }
                      className={cn(
                        "h-8 rounded-lg border px-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        aspectRatio === ratio
                          ? "border-brand-accent bg-surface-main text-foreground"
                          : "border-border bg-surface-main/60 text-muted-foreground hover:text-foreground",
                        !allowed && "cursor-not-allowed opacity-40"
                      )}
                    >
                      {ratio}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style */}
            <div>
              <label
                htmlFor="aista-image-style"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Style direction
              </label>
              <select
                id="aista-image-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-border bg-surface-main px-2.5 text-xs text-foreground focus:border-ring focus:outline-none"
              >
                {STYLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            {/* Future Quality Setting */}
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Sliders className="size-3" aria-hidden="true" />
                <span>Quality / Steps</span>
              </span>
              <div
                aria-disabled="true"
                className="mt-1.5 flex h-9 items-center justify-between rounded-lg border border-border/70 bg-surface-main/50 px-3 text-xs text-muted-foreground/70"
              >
                <span>Provider default</span>
                <span className="text-[10px]">Milestone D</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <p className="text-xs text-muted-foreground">
              {selectedModel?.freeTierNotes}
            </p>
            <Button
              disabled
              title="Real Cloudflare Workers AI generation activates in Milestone D"
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Generate · Milestone D</span>
            </Button>
          </div>
        </section>

        {/* My Creations Section */}
        <section aria-label="My Creations gallery" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                My Creations
              </h2>
              <p className="text-xs text-muted-foreground">
                Personal AI-generated images saved locally will appear here.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSamplePreview((prev) => !prev)}
            >
              {showSamplePreview ? (
                <>
                  <EyeOff className="size-3.5" aria-hidden="true" />
                  <span>Hide sample layout</span>
                </>
              ) : (
                <>
                  <Eye className="size-3.5" aria-hidden="true" />
                  <span>Preview sample gallery layout</span>
                </>
              )}
            </Button>
          </div>

          {showSamplePreview ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-surface-elevated/70 px-3.5 py-2 text-xs text-muted-foreground">
                Showing clearly labeled geometric layout previews to verify the
                responsive masonry grid and full-screen lightbox. These are{" "}
                <strong className="text-foreground">not</strong> AI-generated
                images.
              </div>
              <MasonryGallery items={SAMPLE_IMAGE_GALLERY_FIXTURES} />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-14 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-brand-accent">
                <ImageIcon className="size-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-sm font-medium text-foreground">
                No creations saved yet
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                Your generated images will appear here once Cloudflare Workers AI
                image generation is connected in Milestone D. No stock images or
                placeholder creations are shown as user artwork.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
