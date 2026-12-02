"use client";

import type { ConversationRepository } from "@/lib/persistence/types";
import { PersistenceError } from "@/lib/persistence/workspace-db";
import { sanitizeMessagesForCloud } from "@/lib/validation/cloud";
import type { ConversationThread } from "@/types/ai";

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { message?: string };
    return json.message || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Cloud implementation of ConversationRepository routed through authenticated
 * Next.js handlers backed by Supabase PostgreSQL and strict RLS ownership policies.
 */
export class SupabaseConversationRepository implements ConversationRepository {
  public async listThreads(searchQuery?: string): Promise<ConversationThread[]> {
    const qs =
      searchQuery && searchQuery.trim().length > 0
        ? `?q=${encodeURIComponent(searchQuery.trim())}`
        : "";
    const res = await fetch(`/api/conversations${qs}`, {
      method: "GET",
      cache: "no-store",
    });

    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to load cloud conversations.")
      );
    }

    const data = (await res.json()) as { threads?: ConversationThread[] };
    return Array.isArray(data.threads) ? data.threads : [];
  }

  public async getThread(id: string): Promise<ConversationThread | null> {
    const res = await fetch(
      `/api/conversations/${encodeURIComponent(id)}`,
      { method: "GET", cache: "no-store" }
    );
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to read cloud conversation.")
      );
    }
    const data = (await res.json()) as { thread?: ConversationThread | null };
    return data.thread ?? null;
  }

  public async saveThread(thread: ConversationThread): Promise<void> {
    const payload: ConversationThread = {
      ...thread,
      messages: sanitizeMessagesForCloud(thread.messages),
    };

    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to sync conversation to cloud.")
      );
    }
  }

  public async deleteThread(id: string): Promise<void> {
    const res = await fetch(
      `/api/conversations/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to delete cloud conversation.")
      );
    }
  }

  public async renameThread(id: string, title: string): Promise<void> {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const res = await fetch(
      `/api/conversations/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleanTitle }),
      }
    );
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to rename cloud conversation.")
      );
    }
  }

  public async togglePinThread(id: string, pinned: boolean): Promise<void> {
    const res = await fetch(
      `/api/conversations/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned }),
      }
    );
    if (!res.ok) {
      throw new PersistenceError(
        await parseErrorMessage(res, "Unable to update conversation pin state.")
      );
    }
  }
}

export const supabaseConversationRepository =
  new SupabaseConversationRepository();
