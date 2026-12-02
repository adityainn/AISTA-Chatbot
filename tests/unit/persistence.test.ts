import { beforeEach, describe, expect, it } from "vitest";
import { groupConversationsByDate } from "@/lib/persistence/date-grouping";
import { IndexedDbConversationRepository } from "@/lib/persistence/indexeddb-repository";
import {
  appendUserMessageToThread,
  createConversationThread,
  deriveThreadTitle,
  searchThreadsByQuery,
} from "@/lib/persistence/thread-helpers";
import type { ConversationThread } from "@/types/ai";

describe("date-grouping and thread helpers", () => {
  it("groups pinned, today, yesterday, previous 7 days, and older threads accurately", () => {
    const now = new Date("2026-12-10T15:00:00.000Z");

    const makeThread = (
      id: string,
      updatedAt: string,
      pinned = false
    ): ConversationThread => ({
      id,
      title: id,
      pinned,
      createdAt: updatedAt,
      updatedAt,
      messages: [],
    });

    const threads: ConversationThread[] = [
      makeThread("old", "2026-11-15T10:00:00.000Z"),
      makeThread("week", "2026-12-06T10:00:00.000Z"),
      makeThread("yesterday", "2026-12-09T10:00:00.000Z"),
      makeThread("today", "2026-12-10T10:00:00.000Z"),
      makeThread("pinned_old", "2026-10-01T10:00:00.000Z", true),
    ];

    const groups = groupConversationsByDate(threads, now);
    expect(groups.map((g) => g.key)).toEqual([
      "pinned",
      "today",
      "yesterday",
      "previous7Days",
      "older",
    ]);
    expect(groups[0]?.threads[0]?.id).toBe("pinned_old");
    expect(groups[1]?.threads[0]?.id).toBe("today");
    expect(groups[2]?.threads[0]?.id).toBe("yesterday");
    expect(groups[3]?.threads[0]?.id).toBe("week");
    expect(groups[4]?.threads[0]?.id).toBe("old");
  });

  it("derives concise titles and filters threads by title or message content", () => {
    expect(deriveThreadTitle("  Explain   binary   search  ")).toBe(
      "Explain binary search"
    );
    expect(deriveThreadTitle("a".repeat(80)).length).toBeLessThanOrEqual(52);

    const { thread } = createConversationThread({
      initialPrompt: "Explain quicksort in Rust",
    });
    const updated = appendUserMessageToThread(
      thread,
      "Compare pivot strategies"
    );

    expect(searchThreadsByQuery([updated], "pivot")).toHaveLength(1);
    expect(searchThreadsByQuery([updated], "rust")).toHaveLength(1);
    expect(searchThreadsByQuery([updated], "unrelated")).toHaveLength(0);
  });
});

describe("IndexedDbConversationRepository", () => {
  const repo = new IndexedDbConversationRepository();

  beforeEach(async () => {
    await repo.clearAllThreads();
  });

  it("saves, lists, renames, pins, deletes threads and persists drafts", async () => {
    const { thread } = createConversationThread({
      initialPrompt: "How do B-trees balance pages?",
    });

    await repo.saveThread(thread);
    const loaded = await repo.listThreads();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.title).toBe("How do B-trees balance pages?");

    await repo.renameThread(thread.id, "Database B-Tree Indexing");
    await repo.togglePinThread(thread.id, true);

    const updated = await repo.getThread(thread.id);
    expect(updated?.title).toBe("Database B-Tree Indexing");
    expect(updated?.pinned).toBe(true);

    await repo.saveDraft("home", "Unsent draft text");
    const drafts = await repo.listDrafts();
    expect(drafts.home).toBe("Unsent draft text");

    await repo.deleteDraft("home");
    expect((await repo.listDrafts()).home).toBeUndefined();

    await repo.deleteThread(thread.id);
    expect(await repo.listThreads()).toHaveLength(0);
  });
});
