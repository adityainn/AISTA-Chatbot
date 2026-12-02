"use client";

import { PersistenceError } from "@/lib/persistence/workspace-db";
import type { CreationMetadataInput, CreationStorage } from "@/lib/storage/types";
import type { ImageCreationRecord } from "@/types/ai";

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { message?: string };
    return json.message || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Private Supabase Storage implementation of CreationStorage backed by
 * user-scoped /api/creations routes, signed URLs, and database metadata.
 */
export class SupabaseCreationStorage implements CreationStorage {
  public async listCreations(
    scope: "creation" | "all" = "creation"
  ): Promise<ImageCreationRecord[]> {
    const res = await fetch(
      `/api/creations?scope=${encodeURIComponent(scope)}`,
      { method: "GET", cache: "no-store" }
    );
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to load cloud creations.")
      );
    }
    const data = (await res.json()) as { creations?: ImageCreationRecord[] };
    return Array.isArray(data.creations) ? data.creations : [];
  }

  public async saveCreation(creation: ImageCreationRecord): Promise<void> {
    const base64Data = creation.dataUrl.includes(";base64,")
      ? (creation.dataUrl.split(";base64,")[1] ?? "")
      : "";
    if (!base64Data) {
      throw new PersistenceError(
        "Cloud upload requires base64 or Blob image data."
      );
    }
    const { dataUrl: _omit, ...meta } = creation;
    void _omit;
    await this.uploadCreationWithBase64(meta, base64Data, "creation");
  }

  public async saveCreationBlob(
    metadata: CreationMetadataInput,
    blob: Blob
  ): Promise<ImageCreationRecord> {
    const base64Data = await blobToBase64(blob);
    return this.uploadCreationWithBase64(metadata, base64Data, "creation");
  }

  public async saveThreadImageBase64(
    metadata: CreationMetadataInput,
    base64Data: string
  ): Promise<ImageCreationRecord> {
    return this.uploadCreationWithBase64(metadata, base64Data, "thread");
  }

  public async uploadCreationWithBase64(
    metadata: CreationMetadataInput,
    base64Data: string,
    scope: "creation" | "thread" = "creation"
  ): Promise<ImageCreationRecord> {
    const res = await fetch("/api/creations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...metadata,
        scope,
        base64Data,
      }),
    });

    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to upload image to cloud storage.")
      );
    }

    const data = (await res.json()) as { creation: ImageCreationRecord };
    return data.creation;
  }

  public async getCreationBlob(id: string): Promise<Blob | null> {
    const res = await fetch(
      `/api/creations/${encodeURIComponent(id)}/download`,
      { method: "GET", cache: "no-store" }
    );
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to fetch image bytes.")
      );
    }
    return res.blob();
  }

  public async renewSignedUrl(id: string): Promise<string | null> {
    const res = await fetch(
      `/api/creations/${encodeURIComponent(id)}`,
      { method: "POST" }
    );
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { signedUrl?: string };
    return data.signedUrl ?? null;
  }

  public async deleteCreation(id: string): Promise<void> {
    const res = await fetch(
      `/api/creations/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to delete cloud creation.")
      );
    }
  }

  public async clearAllCreations(): Promise<void> {
    const list = await this.listCreations("all");
    for (const item of list) {
      await this.deleteCreation(item.id);
    }
  }
}

export const supabaseCreationStorage = new SupabaseCreationStorage();
