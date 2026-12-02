import Link from "next/link";
import { ArrowRight, FolderHeart } from "lucide-react";

export default function CreationsPage() {
  return (
    <div className="h-full overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            My Creations
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your saved visual creations from conversations and the AI Images
            studio.
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-sidebar/40 px-6 py-16 text-center">
          <div className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-brand-accent">
            <FolderHeart className="size-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-medium text-foreground">
            Personal gallery is empty
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            Generated images will be stored locally in IndexedDB once real image
            generation activates in Milestone D.
          </p>
          <Link
            href="/images"
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Open AI Images Studio</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
