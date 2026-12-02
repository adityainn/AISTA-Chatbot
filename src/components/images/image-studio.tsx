"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Download,
  ImageIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
} from "lucide-react";
import { ImageLightbox } from "@/components/chat/image-lightbox";
import { MasonryGallery } from "@/components/images/masonry-gallery";
import { generateImageRequest } from "@/lib/ai/multimodal-client";
import {
  IMAGE_MODEL_CATALOG,
  IMAGE_STYLE_PRESETS,
  applyImageStylePreset,
} from "@/lib/ai/registry/models";
import {
  buildSanitizedImageFilename,
  triggerImageDownload,
} from "@/lib/image/download";
import { createStableId } from "@/lib/persistence/thread-helpers";
import { useWorkspaceStore } from "@/stores/workspace-store";
import type { ImageAspectRatio, ImageCreationRecord } from "@/types/ai";

const ALL_ASPECT_RATIOS: readonly ImageAspectRatio[] = [
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
];

export function ImageStudio() {
  const readiness = useWorkspaceStore((s) => s.readiness);
  const selectedImageModelId = useWorkspaceStore((s) => s.selectedImageModelId);
  const setSelectedImageModelId = useWorkspaceStore(
    (s) => s.setSelectedImageModelId
  );
  const imageStyle = useWorkspaceStore((s) => s.imageStyle);
  const setImageStyle = useWorkspaceStore((s) => s.setImageStyle);
  const imageAspectRatio = useWorkspaceStore((s) => s.imageAspectRatio);
  const setImageAspectRatio = useWorkspaceStore((s) => s.setImageAspectRatio);
  const creations = useWorkspaceStore((s) => s.creations);
  const addCreationFromBase64 = useWorkspaceStore(
    (s) => s.addCreationFromBase64
  );
  const deleteCreation = useWorkspaceStore((s) => s.deleteCreation);
  const dailyImageLocalUsage = useWorkspaceStore((s) => s.dailyImageLocalUsage);
  const setImageHealthMetadata = useWorkspaceStore(
    (s) => s.setImageHealthMetadata
  );

  const selectedSpec = React.useMemo(
    () =>
      IMAGE_MODEL_CATALOG.find((m) => m.id === selectedImageModelId) ??
      IMAGE_MODEL_CATALOG[0],
    [selectedImageModelId]
  );

  const [prompt, setPrompt] = React.useState("");
  const [steps, setSteps] = React.useState<number>(selectedSpec.defaultSteps);
  const [lucidConfirmed, setLucidConfirmed] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [latestCreation, setLatestCreation] =
    React.useState<ImageCreationRecord | null>(null);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);

  const abortRef = React.useRef<AbortController | null>(null);
  const submittingLockRef = React.useRef(false);

  const effectiveAspectRatio: ImageAspectRatio =
    selectedSpec.supportedAspectRatios.includes(imageAspectRatio)
      ? imageAspectRatio
      : selectedSpec.supportedAspectRatios[0] ?? "1:1";

  const clampedSteps = Math.max(
    selectedSpec.minSteps,
    Math.min(selectedSpec.maxSteps, steps)
  );

  const targetDims = selectedSpec.dimensionsByAspectRatio[
    effectiveAspectRatio
  ] ?? { width: 1024, height: 1024 };

  const estimatedNeurons = selectedSpec.estimatedNeuronsPerRun({
    width: targetDims.width,
    height: targetDims.height,
    steps: clampedSteps,
  });

  const effectivePromptPreview = applyImageStylePreset(
    prompt || "Your subject",
    imageStyle
  );

  const handleModelChange = (nextModelId: string) => {
    setSelectedImageModelId(nextModelId);
    const nextSpec =
      IMAGE_MODEL_CATALOG.find((m) => m.id === nextModelId) ??
      IMAGE_MODEL_CATALOG[0];
    setSteps(nextSpec.defaultSteps);
    setLucidConfirmed(false);
    if (!nextSpec.supportedAspectRatios.includes(imageAspectRatio)) {
      setImageAspectRatio(nextSpec.supportedAspectRatios[0] ?? "1:1");
    }
  };

  const runGeneration = async (overridePrompt?: string) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    if (!cleanPrompt || isGenerating || submittingLockRef.current) {
      return;
    }
    if (selectedSpec.isHighNeuronCost && !lucidConfirmed) {
      setErrorMessage(
        "Confirm high Neuron usage for Lucid Origin before generating, or switch to FLUX.1 [schnell]."
      );
      return;
    }

    submittingLockRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);
    setErrorMessage(null);
    setStatusMessage("Preparing your image...");

    const stageTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setStatusMessage("Generating with Cloudflare Workers AI...");
      }
    }, 320);

    try {
      const result = await generateImageRequest({
        prompt: cleanPrompt,
        modelId: selectedSpec.id,
        style: imageStyle,
        aspectRatio: effectiveAspectRatio,
        steps: clampedSteps,
        signal: controller.signal,
      });

      window.clearTimeout(stageTimer);

      if (result.dailyImageLocalUsage) {
        setImageHealthMetadata({
          dailyImageLocalUsage: result.dailyImageLocalUsage,
        });
      }

      const creationId = createStableId("cre");
      const saved = await addCreationFromBase64(
        {
          id: creationId,
          prompt: result.originalPrompt,
          effectivePrompt: result.effectivePrompt,
          style: result.style,
          aspectRatio: result.aspectRatio,
          width: result.width,
          height: result.height,
          steps: result.steps,
          seed: result.seed,
          modelId: result.modelId,
          providerId: result.providerId,
          mimeType: result.mimeType,
          durationMs: result.durationMs,
          estimatedNeurons: result.estimatedNeurons,
          createdAt: result.createdAt,
        },
        result.base64Data
      );

      if (saved) {
        setLatestCreation(saved);
      }
      setStatusMessage(null);
    } catch (err) {
      window.clearTimeout(stageTimer);
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        setErrorMessage("Image generation cancelled.");
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Image generation failed."
        );
      }
      setStatusMessage(null);
    } finally {
      window.clearTimeout(stageTimer);
      submittingLockRef.current = false;
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGenerating(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleRegenerateCreation = async (item: ImageCreationRecord) => {
    setPrompt(item.prompt);
    if (item.modelId) {
      handleModelChange(item.modelId);
    }
    if (item.style) {
      setImageStyle(item.style);
    }
    setImageAspectRatio(item.aspectRatio);
    await runGeneration(item.prompt);
  };

  const canSubmit =
    prompt.trim().length > 0 &&
    !isGenerating &&
    (!selectedSpec.isHighNeuronCost || lucidConfirmed);

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Create with AISTA
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Generate real AI images with Cloudflare Workers AI and save them
              automatically to My Creations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 py-1 text-muted-foreground">
              <Sparkles
                className="size-3.5 text-brand-accent"
                aria-hidden="true"
              />
              <span>
                {readiness.cloudflareImageConfigured
                  ? "Cloudflare Workers AI · Ready"
                  : "Credentials not configured in .env.local"}
              </span>
            </span>

            {dailyImageLocalUsage ? (
              <span className="rounded-full border border-border bg-surface-sidebar px-3 py-1 text-muted-foreground">
                Local cap: {dailyImageLocalUsage.localCountToday}/
                {dailyImageLocalUsage.configuredLocalCap} today
              </span>
            ) : null}
          </div>
        </div>

        <section className="rounded-2xl border border-border bg-surface-elevated p-4 sm:p-5">
          <label
            htmlFor="aista-studio-prompt"
            className="text-xs font-medium text-muted-foreground"
          >
            Image prompt
          </label>
          <textarea
            id="aista-studio-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void runGeneration();
              }
            }}
            placeholder="Describe the scene, lighting, subject, and composition..."
            className="mt-2 w-full resize-none rounded-xl border border-border bg-surface-main px-3.5 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />

          {imageStyle !== "None" && prompt.trim().length > 0 ? (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Enhanced prompt:{" "}
              <span className="text-foreground/85">
                {effectivePromptPreview}
              </span>
            </p>
          ) : null}

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="aista-image-model"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Image model
              </label>
              <select
                id="aista-image-model"
                value={selectedSpec.id}
                onChange={(e) => handleModelChange(e.target.value)}
                disabled={isGenerating}
                className="mt-1.5 h-9 w-full rounded-lg border border-border bg-surface-main px-2.5 text-xs text-foreground focus:border-ring focus:outline-none disabled:opacity-60"
              >
                {IMAGE_MODEL_CATALOG.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-muted-foreground">
                Aspect ratio ({targetDims.width}×{targetDims.height})
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {ALL_ASPECT_RATIOS.map((ratio) => {
                  const supported =
                    selectedSpec.supportedAspectRatios.includes(ratio);
                  const active = effectiveAspectRatio === ratio;
                  return (
                    <button
                      key={ratio}
                      type="button"
                      disabled={!supported || isGenerating}
                      onClick={() => setImageAspectRatio(ratio)}
                      title={
                        supported
                          ? `Use ${ratio} aspect ratio`
                          : "Select Lucid Origin for custom aspect ratios"
                      }
                      className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-brand-accent bg-surface-main text-brand-accent"
                          : "border-border bg-surface-main/60 text-muted-foreground hover:text-foreground"
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      {ratio}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="aista-image-style"
                className="block text-[11px] font-medium text-muted-foreground"
              >
                Style preset
              </label>
              <select
                id="aista-image-style"
                value={imageStyle}
                onChange={(e) =>
                  setImageStyle(e.target.value as (typeof imageStyle))
                }
                disabled={isGenerating}
                className="mt-1.5 h-9 w-full rounded-lg border border-border bg-surface-main px-2.5 text-xs text-foreground focus:border-ring focus:outline-none disabled:opacity-60"
              >
                {IMAGE_STYLE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                <label htmlFor="aista-image-steps">
                  Inference steps: {clampedSteps}
                </label>
                <span>~{estimatedNeurons} Neurons</span>
              </div>
              <input
                id="aista-image-steps"
                type="range"
                min={selectedSpec.minSteps}
                max={selectedSpec.maxSteps}
                value={clampedSteps}
                onChange={(e) => setSteps(Number(e.target.value))}
                disabled={isGenerating}
                className="mt-3 w-full accent-[var(--brand-accent)]"
              />
            </div>
          </div>

          {selectedSpec.isHighNeuronCost ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-main px-3.5 py-2.5 text-xs">
              <div className="flex items-start gap-2 text-muted-foreground">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-brand-accent"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground">High Neuron cost:</strong>{" "}
                  Lucid Origin estimates ~{estimatedNeurons} Neurons for{" "}
                  {targetDims.width}×{targetDims.height} ({clampedSteps} steps)
                  out of Cloudflare&apos;s 10,000 free Neurons/day pool.
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={lucidConfirmed}
                  onChange={(e) => setLucidConfirmed(e.target.checked)}
                  className="size-3.5 rounded accent-[var(--brand-accent)]"
                />
                <span>Confirm Lucid Origin run</span>
              </label>
            </div>
          ) : (
            <p className="mt-3 text-[11px] text-muted-foreground">
              {selectedSpec.freeTierNotes} Zero data retention enabled by
              Cloudflare Workers AI.
            </p>
          )}

          {errorMessage ? (
            <div
              role="alert"
              className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-foreground"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle
                  className="size-4 shrink-0 text-destructive"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </span>
              {!isGenerating && prompt.trim() ? (
                <button
                  type="button"
                  onClick={() => void runGeneration()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-elevated px-2.5 text-xs font-medium hover:bg-accent"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>{selectedSpec.license}</span>
            </span>

            <div className="flex items-center gap-2">
              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  aria-label="Cancel image generation"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-main px-4 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Square className="size-3 fill-current" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void runGeneration()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ImageIcon className="size-3.5" aria-hidden="true" />
                  <span>Generate image</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {isGenerating || latestCreation ? (
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">
              {isGenerating ? "Active generation" : "Latest output"}
            </h2>

            {isGenerating ? (
              <div
                data-testid="studio-generation-pending"
                className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface-elevated p-6 text-center"
              >
                <Loader2
                  className="size-6 animate-spin text-brand-accent"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-foreground">
                  {statusMessage ?? "Generating your image..."}
                </p>
                <p className="max-w-md text-xs text-muted-foreground">
                  {selectedSpec.displayName} · {targetDims.width}×
                  {targetDims.height} · {clampedSteps} steps
                </p>
              </div>
            ) : latestCreation ? (
              <div
                data-testid="studio-latest-creation"
                className="overflow-hidden rounded-2xl border border-border bg-surface-elevated"
              >
                <div className="bg-surface-main p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={latestCreation.dataUrl}
                    alt={latestCreation.prompt}
                    className="mx-auto max-h-[520px] w-auto rounded-lg object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-medium text-foreground">
                      {latestCreation.prompt}
                    </p>
                    <p className="text-muted-foreground">
                      {latestCreation.width}×{latestCreation.height} ·{" "}
                      {latestCreation.steps ?? "-"} steps ·{" "}
                      {latestCreation.durationMs
                        ? `${(latestCreation.durationMs / 1000).toFixed(2)}s`
                        : "Measured"}{" "}
                      · ~{latestCreation.estimatedNeurons ?? "-"} Neurons
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="Preview latest image"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-foreground hover:bg-accent"
                    >
                      <Maximize2 className="size-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerImageDownload(
                          latestCreation.dataUrl,
                          buildSanitizedImageFilename(
                            latestCreation.prompt,
                            latestCreation.mimeType,
                            latestCreation.id
                          )
                        )
                      }
                      aria-label="Download latest image"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-foreground hover:bg-accent"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleRegenerateCreation(latestCreation)
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-foreground hover:bg-accent"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      <span>Regenerate</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-foreground">
                Recent creations
              </h2>
              <p className="text-xs text-muted-foreground">
                {creations.length === 0
                  ? "No images generated in local IndexedDB storage yet."
                  : `${creations.length} saved locally in IndexedDB`}
              </p>
            </div>
            <Link
              href="/creations"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-accent hover:underline"
            >
              <span>View My Creations</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {creations.length > 0 ? (
            <MasonryGallery
              items={creations.slice(0, 12)}
              onDelete={(id) => void deleteCreation(id)}
              onRegenerate={(item) => void handleRegenerateCreation(item)}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-10 text-center">
              <p className="text-xs text-muted-foreground">
                Your generated images will appear here and in My Creations once
                created.
              </p>
            </div>
          )}
        </section>
      </div>

      {latestCreation ? (
        <ImageLightbox
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          src={latestCreation.dataUrl}
          prompt={latestCreation.prompt}
          effectivePrompt={latestCreation.effectivePrompt}
          modelLabel={selectedSpec.displayName}
          aspectRatio={latestCreation.aspectRatio}
          mimeType={latestCreation.mimeType}
          width={latestCreation.width}
          height={latestCreation.height}
          style={latestCreation.style}
          durationMs={latestCreation.durationMs}
          seed={latestCreation.seed}
          estimatedNeurons={latestCreation.estimatedNeurons}
          imageId={latestCreation.id}
          onRegenerate={() => void handleRegenerateCreation(latestCreation)}
        />
      ) : null}
    </div>
  );
}
