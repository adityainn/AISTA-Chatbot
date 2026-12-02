"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, FolderHeart, Search } from "lucide-react";
import { MasonryGallery } from "@/components/images/masonry-gallery";
import { IMAGE_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { useWorkspaceStore } from "@/stores/workspace-store";

export default function CreationsPage() {
  const creations = useWorkspaceStore((s) => s.creations);
  const initialized = useWorkspaceStore((s) => s.initialized);
  const deleteCreation = useWorkspaceStore((s) => s.deleteCreation);

  const [query, setQuery] = React.useState("");
  const [modelFilter, setModelFilter] = React.useState<string>("all");

  const filtered = React.useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    return creations.filter((item) => {
      if (modelFilter !== "all" && item.modelId !== modelFilter) {
        return false;
      }
      if (!cleanQuery) {
        return true;
      }
      return (
        item.prompt.toLowerCase().includes(cleanQuery) ||
        (item.effectivePrompt ?? "").toLowerCase().includes(cleanQuery) ||
        (item.style ?? "").toLowerCase().includes(cleanQuery)
      );
    });
  }, [creations, modelFilter, query]);

  return (
    <div className="h-full overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              My Creations
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Personal visual creations saved in local IndexedDB storage across
              conversations and the AI Images studio.
            </p>
          </div>

          <Link
            href="/images"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Open AI Images Studio</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {creations.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated p-3">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search prompts or styles..."
                  aria-label="Search creations"
                  className="h-8 w-full rounded-lg border border-border bg-surface-main pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter creations by model"
                  value={modelFilter}
                  onChange={(e) => setModelFilter(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-surface-main px-2.5 text-xs text-foreground focus:border-ring focus:outline-none"
                >
                  <option value="all">All models ({creations.length})</option>
                  {IMAGE_MODEL_CATALOG.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filtered.length > 0 ? (
              <MasonryGallery
                items={filtered}
                onDelete={(id) => void deleteCreation(id)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-12 text-center">
                <p className="text-xs text-muted-foreground">
                  No saved creations match &ldquo;{query.trim()}&rdquo;.
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-16 text-center">
            <div className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-brand-accent">
              <FolderHeart className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-sm font-medium text-foreground">
              {initialized
                ? "Personal gallery is empty"
                : "Loading personal gallery..."}
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
              Images you generate in conversations or the AI Images studio are
              stored locally in your browser&apos;s IndexedDB gallery.
            </p>
            <Link
              href="/images"
              className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>Create your first image</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
