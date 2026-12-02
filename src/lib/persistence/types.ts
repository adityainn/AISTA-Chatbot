import type { ConversationThread } from "@/types/ai";

/**
 * Persistence contract for conversational history.
 * Implemented locally via IndexedDB in Milestone B and extensible to Supabase PostgreSQL later.
 */
export interface ConversationRepository {
  listThreads(): Promise<ConversationThread[]>;
  getThread(id: string): Promise<ConversationThread | null>;
  saveThread(thread: ConversationThread): Promise<void>;
  deleteThread(id: string): Promise<void>;
  renameThread(id: string, title: string): Promise<void>;
  togglePinThread(id: string, pinned: boolean): Promise<void>;
}
