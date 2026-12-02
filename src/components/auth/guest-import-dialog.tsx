"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, CloudUpload, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  executeGuestImport,
  setGuestImportDismissedForUser,
  type GuestImportCandidateSummary,
  type GuestImportProgress,
  type GuestImportResult,
} from "@/lib/persistence/guest-migration";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface GuestImportDialogProps {
  open: boolean;
  userId: string;
  candidates: GuestImportCandidateSummary | null;
  onClose: () => void;
}

export function GuestImportDialog({
  open,
  userId,
  candidates,
  onClose,
}: GuestImportDialogProps) {
  const refreshCloudWorkspace = useWorkspaceStore(
    (s) => s.refreshCloudWorkspace
  );
  const [importing, setImporting] = React.useState(false);
  const [progress, setProgress] = React.useState<GuestImportProgress | null>(
    null
  );
  const [result, setResult] = React.useState<GuestImportResult | null>(null);

  if (!candidates) {
    return null;
  }

  const threadCount = candidates.threads.length;
  const creationCount = candidates.creations.length;
  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  const handleImport = async () => {
    setImporting(true);
    setResult(null);
    try {
      const outcome = await executeGuestImport({
        candidates,
        onProgress: (p) => setProgress(p),
      });
      setResult(outcome);
      if (
        outcome.status === "completed" ||
        outcome.status === "already_completed"
      ) {
        setGuestImportDismissedForUser(userId, true);
      }
      await refreshCloudWorkspace();
    } finally {
      setImporting(false);
    }
  };

  const handleSkip = () => {
    setGuestImportDismissedForUser(userId, true);
    setProgress(null);
    setResult(null);
    onClose();
  };

  const handleCloseClean = () => {
    if (importing) return;
    setProgress(null);
    setResult(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleCloseClean}
      title="Import local guest workspace"
      description="Copy existing conversations and generated artwork saved on this browser into your private cloud account."
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-surface-main/70 p-3.5 text-xs leading-relaxed text-muted-foreground">
          <p className="font-medium text-foreground">
            Found {threadCount}{" "}
            {threadCount === 1 ? "conversation" : "conversations"} and{" "}
            {creationCount} {creationCount === 1 ? "image" : "images"} in local
            IndexedDB storage.
          </p>
          <p className="mt-1.5">
            Importing uploads private copies to your Supabase account with
            idempotent duplicate protection. Your local IndexedDB guest history
            remains untouched on this device and will not be deleted.
          </p>
        </div>

        {progress && importing ? (
          <div className="space-y-2" aria-live="polite">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate text-muted-foreground">
                {progress.currentStepLabel}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-brand-accent">
                {pct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-main">
              <div
                className="h-full bg-brand-accent transition-[width] duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : null}

        {result ? (
          <div
            role={result.failures.length > 0 ? "alert" : "status"}
            className="rounded-xl border border-border bg-surface-main/70 p-3.5 text-xs"
          >
            <div className="flex items-start gap-2.5">
              {result.failures.length === 0 ? (
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-brand-accent"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-destructive"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium text-foreground">
                  {result.status === "already_completed"
                    ? "These local items were already imported cleanly."
                    : result.failures.length === 0
                      ? `Imported ${result.threadsImported} conversations and ${result.creationsImported} creations cleanly.`
                      : `Imported ${result.threadsImported} conversations and ${result.creationsImported} creations with ${result.failures.length} partial error(s).`}
                </p>
                {result.failures.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                    {result.failures.slice(0, 4).map((msg, idx) => (
                      <li key={idx}>{msg}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {!result || result.failures.length > 0 ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleSkip}
                disabled={importing}
              >
                Skip for now
              </Button>
              <Button
                type="button"
                onClick={() => void handleImport()}
                disabled={importing}
              >
                {importing ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    <span>Importing...</span>
                  </>
                ) : result?.failures.length ? (
                  <>
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    <span>Retry failed items</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="size-3.5" aria-hidden="true" />
                    <span>Import to account</span>
                  </>
                )}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
