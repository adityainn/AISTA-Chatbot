"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BookOpen, MessageSquare, Pin, Search, Trash2 } from "lucide-react";
import { searchThreadsByQuery } from "@/lib/persistence/thread-helpers";
import { useWorkspaceStore } from "@/stores/workspace-store";

export default function LibraryPage() {
  const router = useRouter();
  const [query, setQuery] = React.useState("");

  const threads = useWorkspaceStore((s) => s.threads);
  const setActiveThreadId = useWorkspaceStore((s) => s.setActiveThreadId);
  const deleteThread = useWorkspaceStore((s) => s.deleteThread);

  const filtered = React.useMemo(
    () => searchThreadsByQuery(threads, query),
    [threads, query]
  );

  return (
    <div className="h-full overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Library
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Conversations saved locally in your browser&apos;s IndexedDB store.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter library..."
              aria-label="Filter saved conversations"
              className="h-9 w-full rounded-lg border border-border bg-surface-elevated pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-16 text-center">
            <div className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-brand-accent">
              <BookOpen className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-sm font-medium text-foreground">
              {query ? "No matching threads" : "No saved threads yet"}
            </h2>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {query
                ? "Try a different keyword."
                : "Start a chat on the home screen to save threads locally."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface-elevated">
            {filtered.map((thread) => (
              <div
                key={thread.id}
                className="flex items-center justify-between gap-4 px-4 py-3.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    router.push("/");
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <MessageSquare
                    className="size-4 shrink-0 text-brand-accent"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {thread.pinned ? (
                        <Pin
                          className="size-3 shrink-0 text-brand-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <p className="truncate text-sm font-medium text-foreground">
                        {thread.title}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {thread.messages.length}{" "}
                      {thread.messages.length === 1 ? "message" : "messages"} ·{" "}
                      {new Date(thread.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void deleteThread(thread.id)}
                  aria-label={`Delete ${thread.title}`}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
