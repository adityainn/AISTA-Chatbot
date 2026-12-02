import type { ImageCreationRecord } from "@/types/ai";

export type CreationMetadataInput = Omit<ImageCreationRecord, "dataUrl">;

/**
 * Asset storage contract for user-generated images.
 * Implemented locally via Blob-backed IndexedDB in Milestone D and extensible to Supabase Storage later.
 */
export interface CreationStorage {
  listCreations(): Promise<ImageCreationRecord[]>;
  saveCreation(creation: ImageCreationRecord): Promise<void>;
  saveCreationBlob(
    metadata: CreationMetadataInput,
    blob: Blob
  ): Promise<ImageCreationRecord>;
  getCreationBlob(id: string): Promise<Blob | null>;
  deleteCreation(id: string): Promise<void>;
  clearAllCreations(): Promise<void>;
}
