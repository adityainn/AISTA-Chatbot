import type { ImagePart } from "@/types/ai";

export const WORKSPACE_DB_NAME = "aista_workspace";
export const WORKSPACE_DB_VERSION = 2;

export const THREADS_STORE = "threads";
export const DRAFTS_STORE = "drafts";
export const CREATIONS_STORE = "creations";
export const THREAD_IMAGES_STORE = "thread_images";

export type WorkspaceStoreName =
  | typeof THREADS_STORE
  | typeof DRAFTS_STORE
  | typeof CREATIONS_STORE
  | typeof THREAD_IMAGES_STORE;

export type ObjectUrlScope = "thread" | "creation";

const activeObjectUrls = new Map<string, string>();

export class PersistenceError extends Error {
  constructor(message: string, public readonly causeError?: unknown) {
    super(message);
    this.name = "PersistenceError";
  }
}

export function assertIndexedDbAvailable(): IDBFactory {
  if (typeof globalThis === "undefined" || !("indexedDB" in globalThis)) {
    throw new PersistenceError(
      "IndexedDB is unavailable in this environment."
    );
  }
  return globalThis.indexedDB;
}

/**
 * Idempotently upgrades the workspace database from v1 (threads + drafts)
 * to v2 (adds Blob-backed `creations` and `thread_images` stores).
 */
export function ensureWorkspaceSchema(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(THREADS_STORE)) {
    const store = db.createObjectStore(THREADS_STORE, { keyPath: "id" });
    store.createIndex("updatedAt", "updatedAt", { unique: false });
  }

  if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
    db.createObjectStore(DRAFTS_STORE, { keyPath: "key" });
  }

  if (!db.objectStoreNames.contains(CREATIONS_STORE)) {
    const creationsStore = db.createObjectStore(CREATIONS_STORE, {
      keyPath: "id",
    });
    creationsStore.createIndex("createdAt", "createdAt", { unique: false });
    creationsStore.createIndex("threadId", "threadId", { unique: false });
  }

  if (!db.objectStoreNames.contains(THREAD_IMAGES_STORE)) {
    const threadImagesStore = db.createObjectStore(THREAD_IMAGES_STORE, {
      keyPath: "imageId",
    });
    threadImagesStore.createIndex("threadId", "threadId", { unique: false });
    threadImagesStore.createIndex("createdAt", "createdAt", { unique: false });
  }
}

export function openWorkspaceDb(): Promise<IDBDatabase> {
  const factory = assertIndexedDbAvailable();

  return new Promise((resolve, reject) => {
    const request = factory.open(WORKSPACE_DB_NAME, WORKSPACE_DB_VERSION);

    request.onupgradeneeded = () => {
      ensureWorkspaceSchema(request.result);
    };

    request.onblocked = () => {
      reject(
        new PersistenceError(
          "Workspace storage upgrade is blocked by another open tab."
        )
      );
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };

    request.onerror = () => {
      reject(
        new PersistenceError(
          "Failed to open IndexedDB workspace storage.",
          request.error
        )
      );
    };
  });
}

function normalizeIndexedDbError(
  storeName: WorkspaceStoreName,
  fallbackMessage: string,
  error: unknown
): PersistenceError {
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    (error as { name?: unknown }).name === "QuotaExceededError"
  ) {
    return new PersistenceError(
      "Browser storage quota exceeded. Remove older conversations or creations in Settings or My Creations to free space.",
      error
    );
  }
  return new PersistenceError(`${fallbackMessage} (${storeName}).`, error);
}

export async function runWorkspaceTransaction<T>(
  storeName: WorkspaceStoreName,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openWorkspaceDb();

  return new Promise<T>((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = executor(store);
      let requestResult: T | undefined;
      let hasResult = false;

      request.onsuccess = () => {
        requestResult = request.result;
        hasResult = true;
      };

      request.onerror = () => {
        reject(
          normalizeIndexedDbError(
            storeName,
            "IndexedDB operation failed",
            request.error
          )
        );
      };

      tx.oncomplete = () => {
        db.close();
        if (hasResult) {
          resolve(requestResult as T);
        } else {
          resolve(undefined as T);
        }
      };

      tx.onerror = () => {
        db.close();
        reject(
          normalizeIndexedDbError(
            storeName,
            "IndexedDB transaction failed",
            tx.error
          )
        );
      };

      tx.onabort = () => {
        db.close();
        reject(
          normalizeIndexedDbError(
            storeName,
            "IndexedDB transaction aborted",
            tx.error
          )
        );
      };
    } catch (error) {
      db.close();
      reject(
        normalizeIndexedDbError(
          storeName,
          "Unexpected IndexedDB failure",
          error
        )
      );
    }
  });
}

export function base64ToBlob(
  base64Data: string,
  mimeType: ImagePart["mimeType"] = "image/png"
): Blob {
  const cleanBase64 = base64Data.includes(",")
    ? base64Data.slice(base64Data.indexOf(",") + 1)
    : base64Data;

  if (typeof globalThis.atob === "function") {
    const binary = globalThis.atob(cleanBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mimeType });
  }

  const buffer = Buffer.from(cleanBase64, "base64");
  return new Blob([buffer], { type: mimeType });
}

export function parseDataUrlToBlob(
  dataUrl: string,
  fallbackMime: ImagePart["mimeType"] = "image/png"
): Blob {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new PersistenceError(
      "Creation storage requires a Blob or valid base64 image data URL."
    );
  }
  const mime = match[1].toLowerCase() as NonNullable<ImagePart["mimeType"]>;
  return base64ToBlob(match[2], mime || fallbackMime);
}

function makeObjectUrlCacheKey(scope: ObjectUrlScope, id: string): string {
  return `${scope}:${id}`;
}

export function registerObjectUrl(
  scope: ObjectUrlScope,
  id: string,
  blob: Blob
): string {
  const key = makeObjectUrlCacheKey(scope, id);
  const existing = activeObjectUrls.get(key);
  if (existing) {
    return existing;
  }

  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const created = URL.createObjectURL(blob);
    activeObjectUrls.set(key, created);
    return created;
  }

  const fallbackUrl = `blob:aista-local/${scope}/${id}`;
  activeObjectUrls.set(key, fallbackUrl);
  return fallbackUrl;
}

export function getRegisteredObjectUrl(
  scope: ObjectUrlScope,
  id: string
): string | undefined {
  return activeObjectUrls.get(makeObjectUrlCacheKey(scope, id));
}

export function revokeObjectUrl(scope: ObjectUrlScope, id: string): void {
  const key = makeObjectUrlCacheKey(scope, id);
  const existing = activeObjectUrls.get(key);
  if (!existing) {
    return;
  }
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // Ignore invalid/already-revoked object URLs.
    }
  }
  activeObjectUrls.delete(key);
}

export function revokeAllObjectUrls(scope?: ObjectUrlScope): void {
  for (const [key, url] of activeObjectUrls.entries()) {
    if (scope && !key.startsWith(`${scope}:`)) {
      continue;
    }
    if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore invalid/already-revoked object URLs.
      }
    }
    activeObjectUrls.delete(key);
  }
}
