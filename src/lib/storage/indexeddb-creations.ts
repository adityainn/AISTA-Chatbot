import type {
  CreationMetadataInput,
  CreationStorage,
} from "@/lib/storage/types";
import type { ImageCreationRecord } from "@/types/ai";
import {
  CREATIONS_STORE,
  PersistenceError,
  base64ToBlob,
  parseDataUrlToBlob,
  registerObjectUrl,
  revokeAllObjectUrls,
  revokeObjectUrl,
  runWorkspaceTransaction,
} from "@/lib/persistence/workspace-db";

interface StoredCreationRow extends CreationMetadataInput {
  blob: Blob;
}

function isValidStoredCreation(value: unknown): value is StoredCreationRow {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<StoredCreationRow>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.prompt === "string" &&
    typeof candidate.modelId === "string" &&
    typeof candidate.providerId === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.width === "number" &&
    typeof candidate.height === "number" &&
    typeof Blob !== "undefined" &&
    candidate.blob instanceof Blob
  );
}

function hydrateCreationRow(row: StoredCreationRow): ImageCreationRecord {
  const { blob, ...metadata } = row;
  return {
    ...metadata,
    dataUrl: registerObjectUrl("creation", row.id, blob),
  };
}

/**
 * Blob-backed IndexedDB implementation of `CreationStorage`.
 * Keeps full image binaries as native Blobs in the `creations` object store
 * and serves ephemeral `blob:` Object URLs for the UI without duplicating base64 strings.
 */
export class IndexedDbCreationStorage implements CreationStorage {
  public async listCreations(): Promise<ImageCreationRecord[]> {
    const raw = await runWorkspaceTransaction<unknown[]>(
      CREATIONS_STORE,
      "readonly",
      (store) => store.getAll()
    );

    const rows = Array.isArray(raw) ? raw.filter(isValidStoredCreation) : [];
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return rows.map(hydrateCreationRow);
  }

  public async saveCreation(creation: ImageCreationRecord): Promise<void> {
    const { dataUrl, ...metadata } = creation;
    const blob = parseDataUrlToBlob(dataUrl, creation.mimeType);
    await this.saveCreationBlob(metadata, blob);
  }

  public async saveCreationBlob(
    metadata: CreationMetadataInput,
    blob: Blob
  ): Promise<ImageCreationRecord> {
    if (!(blob instanceof Blob) || blob.size === 0) {
      throw new PersistenceError("Cannot save an empty image blob to creations.");
    }

    const row: StoredCreationRow = {
      ...metadata,
      blob,
    };

    await runWorkspaceTransaction(CREATIONS_STORE, "readwrite", (store) =>
      store.put(row)
    );

    return hydrateCreationRow(row);
  }

  public async saveCreationFromBase64(
    metadata: CreationMetadataInput,
    base64Data: string
  ): Promise<ImageCreationRecord> {
    const blob = base64ToBlob(base64Data, metadata.mimeType);
    return this.saveCreationBlob(metadata, blob);
  }

  public async getCreationBlob(id: string): Promise<Blob | null> {
    const raw = await runWorkspaceTransaction<unknown>(
      CREATIONS_STORE,
      "readonly",
      (store) => store.get(id)
    );

    if (!isValidStoredCreation(raw)) {
      return null;
    }
    return raw.blob;
  }

  public async deleteCreation(id: string): Promise<void> {
    await runWorkspaceTransaction(CREATIONS_STORE, "readwrite", (store) =>
      store.delete(id)
    );
    revokeObjectUrl("creation", id);
  }

  public async clearAllCreations(): Promise<void> {
    await runWorkspaceTransaction(CREATIONS_STORE, "readwrite", (store) =>
      store.clear()
    );
    revokeAllObjectUrls("creation");
  }
}

export const creationStorage = new IndexedDbCreationStorage();
