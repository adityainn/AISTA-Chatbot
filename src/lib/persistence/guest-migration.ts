"use client";

import { conversationRepository } from "@/lib/persistence/indexeddb-repository";
import { supabaseConversationRepository } from "@/lib/persistence/supabase-repository";
import { getThreadImageBlob } from "@/lib/persistence/thread-images";
import { creationStorage } from "@/lib/storage/indexeddb-creations";
import { supabaseCreationStorage } from "@/lib/storage/supabase-creations";
import type { ConversationThread, ImageCreationRecord } from "@/types/ai";

export interface GuestImportCandidateSummary {
  schemaReady: boolean;
  threads: ConversationThread[];
  creations: ImageCreationRecord[];
  idempotencyKey: string;
}

export interface GuestImportProgress {
  completed: number;
  total: number;
  currentStepLabel: string;
}

export interface GuestImportResult {
  status: "completed" | "partial_failed" | "already_completed" | "failed";
  threadsImported: number;
  creationsImported: number;
  failures: string[];
}

const DISMISS_STORAGE_PREFIX = "aista-guest-import-dismissed:";

export function isGuestImportDismissedForUser(userId: string): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${userId}`) === "true"
    );
  } catch {
    return false;
  }
}

export function setGuestImportDismissedForUser(
  userId: string,
  dismissed: boolean
): void {
  try {
    if (typeof window === "undefined") return;
    if (dismissed) {
      window.localStorage.setItem(`${DISMISS_STORAGE_PREFIX}${userId}`, "true");
    } else {
      window.localStorage.removeItem(`${DISMISS_STORAGE_PREFIX}${userId}`);
    }
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function buildDeterministicBatchKey(
  userId: string,
  threads: ConversationThread[],
  creations: ImageCreationRecord[]
): string {
  const ids = [
    ...threads.map((t) => t.id),
    ...creations.map((c) => c.id),
  ].sort();
  const raw = `${userId}:${ids.join(",")}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `import_${userId.slice(0, 8)}_${(hash >>> 0).toString(16)}_${ids.length}`;
}

/**
 * Inspects IndexedDB guest conversations & creations and compares with cloud IDs
 * without deleting or modifying local guest data.
 */
export async function detectEligibleGuestMigration(
  userId: string
): Promise<GuestImportCandidateSummary> {
  const [localThreads, localCreations, cloudState] = await Promise.all([
    conversationRepository.listThreads(),
    creationStorage.listCreations(),
    fetch("/api/import", { method: "GET", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null),
  ]);

  const schemaReady = cloudState?.schemaReady !== false;
  const existingThreadSet = new Set<string>(
    Array.isArray(cloudState?.existingThreadIds)
      ? cloudState.existingThreadIds
      : []
  );
  const existingCreationSet = new Set<string>(
    Array.isArray(cloudState?.existingCreationIds)
      ? cloudState.existingCreationIds
      : []
  );

  const eligibleThreads = localThreads.filter(
    (t) => t.id && !existingThreadSet.has(t.id)
  );
  const eligibleCreations = localCreations.filter(
    (c) => c.id && !existingCreationSet.has(c.id)
  );

  return {
    schemaReady,
    threads: eligibleThreads,
    creations: eligibleCreations,
    idempotencyKey: buildDeterministicBatchKey(
      userId,
      eligibleThreads,
      eligibleCreations
    ),
  };
}

/**
 * Safely uploads approved local guest threads & image Blobs into user's private cloud account.
 * Preserves timestamps, uses idempotent keys, never deletes local IndexedDB data,
 * and allows safe partial retries.
 */
export async function executeGuestImport(options: {
  candidates: GuestImportCandidateSummary;
  onProgress?: (progress: GuestImportProgress) => void;
}): Promise<GuestImportResult> {
  const { candidates, onProgress } = options;
  const totalInlineImages = candidates.threads.reduce((sum, thread) => {
    return (
      sum +
      thread.messages.reduce(
        (mSum, msg) =>
          mSum +
          msg.parts.filter((p) => p.kind === "image" && p.status === "ready")
            .length,
        0
      )
    );
  }, 0);

  const totalSteps =
    candidates.threads.length + candidates.creations.length + totalInlineImages;

  let completedSteps = 0;
  let threadsImported = 0;
  let creationsImported = 0;
  const failures: string[] = [];

  const startRes = await fetch("/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "start",
      idempotencyKey: candidates.idempotencyKey,
      threadsTotal: candidates.threads.length,
      creationsTotal: candidates.creations.length,
    }),
  });

  if (!startRes.ok) {
    const errJson = (await startRes.json().catch(() => null)) as {
      message?: string;
    } | null;
    return {
      status: "failed",
      threadsImported: 0,
      creationsImported: 0,
      failures: [
        errJson?.message ?? "Unable to initialize import batch in Supabase.",
      ],
    };
  }

  const startData = (await startRes.json()) as { alreadyCompleted?: boolean };
  if (startData.alreadyCompleted) {
    return {
      status: "already_completed",
      threadsImported: candidates.threads.length,
      creationsImported: candidates.creations.length,
      failures: [],
    };
  }

  // 1. Migrate conversations first so thread-scoped image FKs link cleanly.
  for (const thread of candidates.threads) {
    onProgress?.({
      completed: completedSteps,
      total: Math.max(1, totalSteps),
      currentStepLabel: `Migrating conversation "${thread.title.slice(0, 32)}"...`,
    });
    try {
      await supabaseConversationRepository.saveThread(thread);
      threadsImported += 1;
    } catch (error) {
      failures.push(
        `Conversation "${thread.title}": ${error instanceof Error ? error.message : "upload failed"}`
      );
    }
    completedSteps += 1;
  }

  // 2. Migrate inline thread image Blobs cleanly so reloaded cloud threads show images.
  for (const thread of candidates.threads) {
    for (const msg of thread.messages) {
      for (const part of msg.parts) {
        if (part.kind !== "image" || part.status !== "ready") continue;
        onProgress?.({
          completed: completedSteps,
          total: Math.max(1, totalSteps),
          currentStepLabel: `Uploading inline image for "${thread.title.slice(0, 24)}"...`,
        });
        try {
          const blob = await getThreadImageBlob(part.imageId);
          if (blob) {
            const base64Data = await blobToBase64(blob);
            await supabaseCreationStorage.saveThreadImageBase64(
              {
                id: part.imageId,
                threadId: thread.id,
                prompt: part.prompt,
                effectivePrompt: part.effectivePrompt,
                style: part.style,
                aspectRatio: part.aspectRatio ?? "1:1",
                width: part.width ?? 1024,
                height: part.height ?? 1024,
                steps: part.steps,
                seed: part.seed,
                modelId: part.modelId ?? "@cf/black-forest-labs/flux-1-schnell",
                providerId: part.providerId ?? "cloudflare",
                mimeType: part.mimeType ?? "image/png",
                durationMs: part.durationMs,
                estimatedNeurons: part.estimatedNeurons,
                createdAt: part.createdAt ?? thread.createdAt,
              },
              base64Data
            );
          }
        } catch (error) {
          failures.push(
            `Inline image ${part.imageId}: ${error instanceof Error ? error.message : "upload failed"}`
          );
        }
        completedSteps += 1;
      }
    }
  }

  // 3. Migrate My Creations Blobs cleanly with preserved timestamps.
  for (const creation of candidates.creations) {
    onProgress?.({
      completed: completedSteps,
      total: Math.max(1, totalSteps),
      currentStepLabel: `Uploading artwork "${creation.prompt.slice(0, 32)}"...`,
    });
    try {
      const blob = await creationStorage.getCreationBlob(creation.id);
      if (blob) {
        await supabaseCreationStorage.saveCreationBlob(
          {
            id: creation.id,
            threadId: creation.threadId,
            prompt: creation.prompt,
            effectivePrompt: creation.effectivePrompt,
            style: creation.style,
            aspectRatio: creation.aspectRatio,
            width: creation.width,
            height: creation.height,
            steps: creation.steps,
            seed: creation.seed,
            modelId: creation.modelId,
            providerId: creation.providerId,
            mimeType: creation.mimeType,
            durationMs: creation.durationMs,
            estimatedNeurons: creation.estimatedNeurons,
            createdAt: creation.createdAt,
          },
          blob
        );
        creationsImported += 1;
      }
    } catch (error) {
      failures.push(
        `Creation "${creation.prompt.slice(0, 28)}": ${error instanceof Error ? error.message : "upload failed"}`
      );
    }
    completedSteps += 1;
  }

  onProgress?.({
    completed: Math.max(1, totalSteps),
    total: Math.max(1, totalSteps),
    currentStepLabel: "Finalizing cloud sync...",
  });

  const finalStatus =
    failures.length === 0
      ? "completed"
      : threadsImported > 0 || creationsImported > 0
        ? "partial_failed"
        : "failed";

  await fetch("/api/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "finish",
      idempotencyKey: candidates.idempotencyKey,
      status: finalStatus,
      threadsImported,
      creationsImported,
      errorSummary: failures.length > 0 ? failures.join(" | ").slice(0, 950) : null,
    }),
  }).catch(() => {});

  return {
    status: finalStatus,
    threadsImported,
    creationsImported,
    failures,
  };
}
