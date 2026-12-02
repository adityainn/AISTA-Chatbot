import type { ConversationThread, ImagePart } from "@/types/ai";
import {
  THREAD_IMAGES_STORE,
  base64ToBlob,
  getRegisteredObjectUrl,
  openWorkspaceDb,
  registerObjectUrl,
  revokeAllObjectUrls,
  revokeObjectUrl,
  runWorkspaceTransaction,
} from "@/lib/persistence/workspace-db";

export interface ThreadImageAssetInput {
  imageId: string;
  threadId: string;
  mimeType: NonNullable<ImagePart["mimeType"]>;
  blob: Blob;
  createdAt: string;
}

interface StoredThreadImageRow {
  imageId: string;
  threadId: string;
  mimeType: NonNullable<ImagePart["mimeType"]>;
  blob: Blob;
  createdAt: string;
}

function isStoredThreadImageRow(value: unknown): value is StoredThreadImageRow {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<StoredThreadImageRow>;
  return (
    typeof candidate.imageId === "string" &&
    typeof candidate.threadId === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof Blob !== "undefined" &&
    candidate.blob instanceof Blob
  );
}

/**
 * Persists a conversation image Blob in the dedicated `thread_images` object store
 * and returns a cached Object URL for immediate UI rendering.
 */
export async function saveThreadImageBlob(
  input: ThreadImageAssetInput
): Promise<string> {
  const row: StoredThreadImageRow = {
    imageId: input.imageId,
    threadId: input.threadId,
    mimeType: input.mimeType,
    blob: input.blob,
    createdAt: input.createdAt,
  };

  await runWorkspaceTransaction(THREAD_IMAGES_STORE, "readwrite", (store) =>
    store.put(row)
  );

  return registerObjectUrl("thread", input.imageId, input.blob);
}

export async function saveThreadImageFromBase64(options: {
  imageId: string;
  threadId: string;
  mimeType: NonNullable<ImagePart["mimeType"]>;
  base64Data: string;
  createdAt: string;
}): Promise<{ blob: Blob; url: string }> {
  const blob = base64ToBlob(options.base64Data, options.mimeType);
  const url = await saveThreadImageBlob({
    imageId: options.imageId,
    threadId: options.threadId,
    mimeType: options.mimeType,
    blob,
    createdAt: options.createdAt,
  });
  return { blob, url };
}

export async function getThreadImageBlob(imageId: string): Promise<Blob | null> {
  const raw = await runWorkspaceTransaction<unknown>(
    THREAD_IMAGES_STORE,
    "readonly",
    (store) => store.get(imageId)
  );
  if (!isStoredThreadImageRow(raw)) {
    return null;
  }
  return raw.blob;
}

export async function deleteThreadImagesForThread(
  threadId: string
): Promise<void> {
  const db = await openWorkspaceDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(THREAD_IMAGES_STORE, "readwrite");
    const store = tx.objectStore(THREAD_IMAGES_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const rows = Array.isArray(request.result)
        ? request.result.filter(isStoredThreadImageRow)
        : [];
      for (const row of rows) {
        if (row.threadId === threadId) {
          store.delete(row.imageId);
          revokeObjectUrl("thread", row.imageId);
        }
      }
    };

    request.onerror = () => {
      reject(request.error);
    };

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearAllThreadImageBlobs(): Promise<void> {
  await runWorkspaceTransaction(THREAD_IMAGES_STORE, "readwrite", (store) =>
    store.clear()
  );
  revokeAllObjectUrls("thread");
}

/**
 * Removes ephemeral `blob:` URLs before saving threads to IndexedDB so stale
 * Object URLs never survive across sessions and large binaries stay out of `threads`.
 */
export function stripEphemeralThreadImageUrls(
  thread: ConversationThread
): ConversationThread {
  let changed = false;

  const nextMessages = thread.messages.map((message) => {
    let messageChanged = false;
    const nextParts = message.parts.map((part) => {
      if (part.kind !== "image" || !part.url) {
        return part;
      }
      if (
        part.url.startsWith("blob:") ||
        (part.url.startsWith("data:") && part.status === "ready")
      ) {
        messageChanged = true;
        changed = true;
        return {
          ...part,
          url: undefined,
        };
      }
      return part;
    });

    return messageChanged ? { ...message, parts: nextParts } : message;
  });

  return changed ? { ...thread, messages: nextMessages } : thread;
}

/**
 * Rehydrates missing Object URLs on thread `ImagePart`s from the `thread_images`
 * Blob store so inline conversation images render cleanly after full reloads.
 */
export async function hydrateThreadImageUrls(
  threads: ConversationThread[]
): Promise<ConversationThread[]> {
  const needsLookup = threads.some((thread) =>
    thread.messages.some((message) =>
      message.parts.some(
        (part) =>
          part.kind === "image" &&
          part.status === "ready" &&
          (!part.url || part.url.startsWith("blob:"))
      )
    )
  );

  if (!needsLookup) {
    return threads;
  }

  const rawRows = await runWorkspaceTransaction<unknown[]>(
    THREAD_IMAGES_STORE,
    "readonly",
    (store) => store.getAll()
  );
  const blobByImageId = new Map<string, Blob>();
  for (const row of Array.isArray(rawRows) ? rawRows : []) {
    if (isStoredThreadImageRow(row)) {
      blobByImageId.set(row.imageId, row.blob);
    }
  }

  return threads.map((thread) => {
    let threadChanged = false;
    const nextMessages = thread.messages.map((message) => {
      let msgChanged = false;
      const nextParts = message.parts.map((part) => {
        if (part.kind !== "image" || part.status !== "ready") {
          return part;
        }
        const cached = getRegisteredObjectUrl("thread", part.imageId);
        if (cached) {
          if (part.url !== cached) {
            msgChanged = true;
            threadChanged = true;
            return { ...part, url: cached };
          }
          return part;
        }

        const blob = blobByImageId.get(part.imageId);
        if (blob) {
          const url = registerObjectUrl("thread", part.imageId, blob);
          msgChanged = true;
          threadChanged = true;
          return { ...part, url };
        }
        return part;
      });

      return msgChanged ? { ...message, parts: nextParts } : message;
    });

    return threadChanged ? { ...thread, messages: nextMessages } : thread;
  });
}
