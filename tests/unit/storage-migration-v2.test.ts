// @vitest-environment node
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { IndexedDbConversationRepository } from "@/lib/persistence/indexeddb-repository";
import {
  getThreadImageBlob,
  saveThreadImageFromBase64,
} from "@/lib/persistence/thread-images";
import {
  CREATIONS_STORE,
  DRAFTS_STORE,
  THREAD_IMAGES_STORE,
  THREADS_STORE,
  WORKSPACE_DB_NAME,
  openWorkspaceDb,
} from "@/lib/persistence/workspace-db";
import { IndexedDbCreationStorage } from "@/lib/storage/indexeddb-creations";
import type { ConversationThread } from "@/types/ai";

const SAMPLE_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x04, 0x00,
]).toString("base64");

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

function seedLegacyV1Database(
  legacyThread: ConversationThread,
  draftText: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(WORKSPACE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tStore = db.createObjectStore(THREADS_STORE, { keyPath: "id" });
      tStore.createIndex("updatedAt", "updatedAt", { unique: false });
      db.createObjectStore(DRAFTS_STORE, { keyPath: "key" });
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction([THREADS_STORE, DRAFTS_STORE], "readwrite");
      tx.objectStore(THREADS_STORE).put(legacyThread);
      tx.objectStore(DRAFTS_STORE).put({
        key: "home",
        text: draftText,
        updatedAt: legacyThread.updatedAt,
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
    req.onerror = () => reject(req.error);
  });
}

describe("IndexedDB v1 -> v2 migration, Blob persistence & deletion isolation", () => {
  const repo = new IndexedDbConversationRepository();
  const creationStorage = new IndexedDbCreationStorage();

  beforeEach(async () => {
    await deleteDatabase(WORKSPACE_DB_NAME);
  });

  it("upgrades existing v1 database without losing legacy threads or drafts", async () => {
    const legacyThread: ConversationThread = {
      id: "thr_legacy_1",
      title: "Legacy Thread",
      pinned: true,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:05:00.000Z",
      messages: [
        {
          id: "msg_legacy_1",
          threadId: "thr_legacy_1",
          role: "user",
          status: "completed",
          createdAt: "2026-12-01T10:00:00.000Z",
          parts: [{ kind: "text", text: "Legacy question" }],
        },
      ],
    };

    await seedLegacyV1Database(legacyThread, "Saved v1 draft");

    const db = await openWorkspaceDb();
    expect(db.version).toBe(2);
    expect(db.objectStoreNames.contains(THREADS_STORE)).toBe(true);
    expect(db.objectStoreNames.contains(DRAFTS_STORE)).toBe(true);
    expect(db.objectStoreNames.contains(CREATIONS_STORE)).toBe(true);
    expect(db.objectStoreNames.contains(THREAD_IMAGES_STORE)).toBe(true);
    db.close();

    const loadedThreads = await repo.listThreads();
    expect(loadedThreads).toHaveLength(1);
    expect(loadedThreads[0]?.title).toBe("Legacy Thread");
    expect((await repo.listDrafts()).home).toBe("Saved v1 draft");
  });

  it("isolates inline thread Blobs from My Creations during deletions", async () => {
    const { url: threadImageUrl } = await saveThreadImageFromBase64({
      imageId: "img_iso_1",
      threadId: "thr_iso_1",
      mimeType: "image/png",
      base64Data: SAMPLE_PNG_BASE64,
      createdAt: "2026-12-02T12:00:00.000Z",
    });

    await creationStorage.saveCreationFromBase64(
      {
        id: "cre_iso_1",
        threadId: "thr_iso_1",
        prompt: "Minimalist glass cube",
        aspectRatio: "1:1",
        width: 1024,
        height: 1024,
        modelId: "@cf/black-forest-labs/flux-1-schnell",
        providerId: "cloudflare",
        mimeType: "image/png",
        createdAt: "2026-12-02T12:00:00.000Z",
      },
      SAMPLE_PNG_BASE64
    );

    await repo.saveThread({
      id: "thr_iso_1",
      title: "Glass Cube",
      pinned: false,
      createdAt: "2026-12-02T12:00:00.000Z",
      updatedAt: "2026-12-02T12:00:00.000Z",
      messages: [
        {
          id: "msg_iso_1",
          threadId: "thr_iso_1",
          role: "assistant",
          status: "completed",
          createdAt: "2026-12-02T12:00:00.000Z",
          parts: [
            {
              kind: "image",
              imageId: "img_iso_1",
              creationId: "cre_iso_1",
              prompt: "Minimalist glass cube",
              status: "ready",
              url: threadImageUrl,
              mimeType: "image/png",
              width: 1024,
              height: 1024,
              aspectRatio: "1:1",
            },
          ],
        },
      ],
    });

    // Deleting from My Creations preserves the conversation's inline image Blob
    await creationStorage.deleteCreation("cre_iso_1");
    expect(await creationStorage.listCreations()).toHaveLength(0);
    expect(await getThreadImageBlob("img_iso_1")).toBeInstanceOf(Blob);
    const rehydratedThread = await repo.getThread("thr_iso_1");
    const restoredPart = rehydratedThread?.messages[0]?.parts[0];
    expect(restoredPart?.kind).toBe("image");
    if (restoredPart?.kind === "image") {
      expect(restoredPart.url).toBeTruthy();
    }

    // Conversely, deleting a conversation cleans up thread_images while preserving My Creations
    await creationStorage.saveCreationFromBase64(
      {
        id: "cre_iso_2",
        threadId: "thr_iso_1",
        prompt: "Minimalist glass cube",
        aspectRatio: "1:1",
        width: 1024,
        height: 1024,
        modelId: "@cf/black-forest-labs/flux-1-schnell",
        providerId: "cloudflare",
        mimeType: "image/png",
        createdAt: "2026-12-02T12:01:00.000Z",
      },
      SAMPLE_PNG_BASE64
    );
    await repo.deleteThread("thr_iso_1");
    expect(await repo.listThreads()).toHaveLength(0);
    expect(await getThreadImageBlob("img_iso_1")).toBeNull();
    expect(await creationStorage.listCreations()).toHaveLength(1);
    const survivingBlob = await creationStorage.getCreationBlob("cre_iso_2");
    expect(survivingBlob).toBeInstanceOf(Blob);
    expect(survivingBlob?.size).toBeGreaterThan(0);
  });
});
