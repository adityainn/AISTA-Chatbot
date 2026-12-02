import type { ConversationRepository } from "@/lib/persistence/types";
import type { ConversationThread } from "@/types/ai";

/**
 * Versioned IndexedDB persistence for local conversations and composer drafts.
 * Stores user conversations only (never stores API keys or credentials).
 */

const DB_NAME = "aista_workspace";
const DB_VERSION = 1;
const THREADS_STORE = "threads";
const DRAFTS_STORE = "drafts";

interface DraftRecord {
  key: string;
  text: string;
  updatedAt: string;
}

export class PersistenceError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "PersistenceError";
  }
}

function assertIndexedDbAvailable(): IDBFactory {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    throw new PersistenceError("IndexedDB is unavailable in this environment.");
  }
  return window.indexedDB;
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let factory: IDBFactory;
    try {
      factory = assertIndexedDbAvailable();
    } catch (error) {
      reject(error);
      return;
    }

    const request = factory.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(THREADS_STORE)) {
        const store = db.createObjectStore(THREADS_STORE, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new PersistenceError(
          "Failed to open local IndexedDB workspace database.",
          request.error
        )
      );
  });
}

function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openWorkspaceDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const request = executor(store);

        let resultValue: T;
        request.onsuccess = () => {
          resultValue = request.result;
        };
        request.onerror = () => {
          reject(
            new PersistenceError(
              `IndexedDB operation failed on store "${storeName}".`,
              request.error
            )
          );
        };
        tx.oncomplete = () => {
          db.close();
          resolve(resultValue);
        };
        tx.onerror = () => {
          db.close();
          reject(
            new PersistenceError(
              `IndexedDB transaction failed on store "${storeName}".`,
              tx.error
            )
          );
        };
      })
  );
}

function isValidThread(value: unknown): value is ConversationThread {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<ConversationThread>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.pinned === "boolean" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string" &&
    Array.isArray(candidate.messages)
  );
}

export class IndexedDbConversationRepository implements ConversationRepository {
  public async listThreads(): Promise<ConversationThread[]> {
    const raw = await runTransaction<unknown[]>(
      THREADS_STORE,
      "readonly",
      (store) => store.getAll()
    );
    return raw
      .filter(isValidThread)
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }

  public async getThread(id: string): Promise<ConversationThread | null> {
    const record = await runTransaction<unknown>(
      THREADS_STORE,
      "readonly",
      (store) => store.get(id)
    );
    return isValidThread(record) ? record : null;
  }

  public async saveThread(thread: ConversationThread): Promise<void> {
    await runTransaction(THREADS_STORE, "readwrite", (store) =>
      store.put(thread)
    );
  }

  public async deleteThread(id: string): Promise<void> {
    await runTransaction(THREADS_STORE, "readwrite", (store) =>
      store.delete(id)
    );
  }

  public async renameThread(id: string, title: string): Promise<void> {
    const existing = await this.getThread(id);
    if (!existing) {
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      return;
    }
    await this.saveThread({
      ...existing,
      title: cleanTitle,
      updatedAt: new Date().toISOString(),
    });
  }

  public async togglePinThread(id: string, pinned: boolean): Promise<void> {
    const existing = await this.getThread(id);
    if (!existing) {
      return;
    }
    await this.saveThread({
      ...existing,
      pinned,
    });
  }

  public async clearAllThreads(): Promise<void> {
    await runTransaction(THREADS_STORE, "readwrite", (store) => store.clear());
  }

  public async listDrafts(): Promise<Record<string, string>> {
    const rows = await runTransaction<DraftRecord[]>(
      DRAFTS_STORE,
      "readonly",
      (store) => store.getAll()
    );
    const map: Record<string, string> = {};
    for (const row of rows) {
      if (row && typeof row.key === "string" && typeof row.text === "string") {
        map[row.key] = row.text;
      }
    }
    return map;
  }

  public async saveDraft(key: string, text: string): Promise<void> {
    if (!text) {
      await this.deleteDraft(key);
      return;
    }
    const record: DraftRecord = {
      key,
      text,
      updatedAt: new Date().toISOString(),
    };
    await runTransaction(DRAFTS_STORE, "readwrite", (store) =>
      store.put(record)
    );
  }

  public async deleteDraft(key: string): Promise<void> {
    await runTransaction(DRAFTS_STORE, "readwrite", (store) =>
      store.delete(key)
    );
  }
}

export const conversationRepository = new IndexedDbConversationRepository();
