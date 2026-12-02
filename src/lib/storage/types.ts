import type { ImageCreationRecord } from "@/types/ai";

/**
 * Asset storage contract for user-generated images.
 * Implemented locally via IndexedDB in Milestone D and extensible to Supabase Storage later.
 */
export interface CreationStorage {
  listCreations(): Promise<ImageCreationRecord[]>;
  saveCreation(creation: ImageCreationRecord): Promise<void>;
  deleteCreation(id: string): Promise<void>;
}
