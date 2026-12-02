import type { ConversationRepository } from "@/lib/persistence/types";
import {
  DRAFTS_STORE,
  PersistenceError,
  THREADS_STORE,
  runWorkspaceTransaction,
} from "@/lib/persistence/workspace-db";
import {
  clearAllThreadImageBlobs,
  deleteThreadImagesForThread,
  hydrateThreadImageUrls,
  stripEphemeralThreadImageUrls,
} from "@/lib/persistence/thread-images";
import type { ConversationThread } from "@/types/ai";

export { PersistenceError };

interface DraftRecord {
  key: string;
  text: string;
  value?: string;
  updatedAt?: string;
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

/**
 * IndexedDB implementation of `ConversationRepository` backed by the v2
 * `aista_workspace` database (with Blob-backed thread image hydration).
 */
export class IndexedDbConversationRepository implements ConversationRepository {
  public async listThreads(): Promise<ConversationThread[]> {
    const raw = await runWorkspaceTransaction<unknown[]>(
      THREADS_STORE,
      "readonly",
      (store) => store.getAll()
    );

    const valid = Array.isArray(raw) ? raw.filter(isValidThread) : [];
    valid.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return hydrateThreadImageUrls(valid);
  }

  public async getThread(id: string): Promise<ConversationThread | null> {
    const record = await runWorkspaceTransaction<unknown>(
      THREADS_STORE,
      "readonly",
      (store) => store.get(id)
    );

    if (!isValidThread(record)) {
      return null;
    }

    const [hydrated] = await hydrateThreadImageUrls([record]);
    return hydrated ?? record;
  }

  public async saveThread(thread: ConversationThread): Promise<void> {
    const cleanThread = stripEphemeralThreadImageUrls(thread);
    await runWorkspaceTransaction(THREADS_STORE, "readwrite", (store) =>
      store.put(cleanThread)
    );
  }

  public async deleteThread(id: string): Promise<void> {
    await runWorkspaceTransaction(THREADS_STORE, "readwrite", (store) =>
      store.delete(id)
    );
    await deleteThreadImagesForThread(id);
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
      updatedAt: new Date().toISOString(),
    });
  }

  public async clearAllThreads(): Promise<void> {
    await runWorkspaceTransaction(THREADS_STORE, "readwrite", (store) =>
      store.clear()
    );
    await clearAllThreadImageBlobs();
  }

  public async listDrafts(): Promise<Record<string, string>> {
    const rows = await runWorkspaceTransaction<DraftRecord[]>(
      DRAFTS_STORE,
      "readonly",
      (store) => store.getAll()
    );

    const map: Record<string, string> = {};
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row || typeof row.key !== "string") {
        continue;
      }
      const content =
        typeof row.text === "string"
          ? row.text
          : typeof row.value === "string"
            ? row.value
            : null;
      if (content !== null) {
        map[row.key] = content;
      }
    }
    return map;
  }

  public async saveDraft(key: string, text: string): Promise<void> {
    const record: DraftRecord = {
      key,
      text,
      updatedAt: new Date().toISOString(),
    };
    await runWorkspaceTransaction(DRAFTS_STORE, "readwrite", (store) =>
      store.put(record)
    );
  }

  public async deleteDraft(key: string): Promise<void> {
    await runWorkspaceTransaction(DRAFTS_STORE, "readwrite", (store) =>
      store.delete(key)
    );
  }
}

export const conversationRepository = new IndexedDbConversationRepository();
