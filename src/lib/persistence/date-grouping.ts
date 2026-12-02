import type { ConversationThread } from "@/types/ai";

export type DateBucketKey =
  | "pinned"
  | "today"
  | "yesterday"
  | "previous7Days"
  | "older";

export interface ConversationGroup {
  key: DateBucketKey;
  label: string;
  threads: ConversationThread[];
}

const BUCKET_LABELS: Record<DateBucketKey, string> = {
  pinned: "Pinned",
  today: "Today",
  yesterday: "Yesterday",
  previous7Days: "Previous 7 days",
  older: "Older",
};

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function getDateBucketForTimestamp(
  isoDate: string,
  now?: Date
): Exclude<DateBucketKey, "pinned"> {
  const referenceNow = now ?? new Date();
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "older";
  }

  const todayStart = startOfLocalDay(referenceNow);
  const itemStart = startOfLocalDay(parsed);
  const diffDays = Math.floor((todayStart - itemStart) / 86_400_000);

  if (diffDays <= 0) {
    return "today";
  }
  if (diffDays === 1) {
    return "yesterday";
  }
  if (diffDays <= 7) {
    return "previous7Days";
  }
  return "older";
}

/**
 * Sorts threads newest-first and groups them into Pinned, Today, Yesterday,
 * Previous 7 days, and Older buckets.
 */
export function groupConversationsByDate(
  threads: readonly ConversationThread[],
  now?: Date
): ConversationGroup[] {
  if (threads.length === 0) {
    return [];
  }

  const referenceNow = now ?? new Date();
  const sorted = [...threads].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const buckets: Record<DateBucketKey, ConversationThread[]> = {
    pinned: [],
    today: [],
    yesterday: [],
    previous7Days: [],
    older: [],
  };

  for (const thread of sorted) {
    if (thread.pinned) {
      buckets.pinned.push(thread);
    } else {
      const bucket = getDateBucketForTimestamp(thread.updatedAt, referenceNow);
      buckets[bucket].push(thread);
    }
  }

  const orderedKeys: DateBucketKey[] = [
    "pinned",
    "today",
    "yesterday",
    "previous7Days",
    "older",
  ];

  return orderedKeys
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      key,
      label: BUCKET_LABELS[key],
      threads: buckets[key],
    }));
}
