import type { RecordInput } from "./record-input";
import { tokyoDate, type StudyRecord } from "./study";

// Records are saved to Notion in the background. Each one keeps its
// Idempotency-Key from the first try, so resending after a dropped
// connection or a reload returns the original result instead of a duplicate.
export type OutboxStatus =
  "sending" | "waiting" | "saved" | "failed" | "uncertain";
export type OutboxItem = {
  key: string;
  input: RecordInput;
  status: OutboxStatus;
  createdAt: number;
  attempts: number;
  retryAt?: number;
  savedAt?: number;
  error?: string;
  id?: string;
  notionUrl?: string;
};

const NETWORK_RETRIES = [2000, 5000, 15000, 30000];

export function newOutboxItem(
  input: RecordInput,
  key = crypto.randomUUID(),
  now = Date.now(),
): OutboxItem {
  return { key, input, status: "sending", createdAt: now, attempts: 0 };
}

export function isDue(item: OutboxItem, now = Date.now()) {
  return (
    item.status === "sending" ||
    (item.status === "waiting" && (item.retryAt ?? 0) <= now)
  );
}

// One POST for one item; returns the item's next state. Never throws.
export async function sendOutboxItem(
  item: OutboxItem,
  fetchImpl: typeof fetch = fetch,
  now = () => Date.now(),
): Promise<OutboxItem> {
  const attempts = item.attempts + 1;
  const retryLater = (error: string): OutboxItem => {
    const delay = NETWORK_RETRIES[attempts - 1];
    return delay === undefined
      ? { ...item, attempts, status: "failed", error }
      : { ...item, attempts, status: "waiting", retryAt: now() + delay, error };
  };
  let response: Response;
  let result: {
    id?: string;
    notionUrl?: string;
    error?: string;
    uncertain?: boolean;
  };
  try {
    response = await fetchImpl("/api/records", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": item.key,
      },
      body: JSON.stringify(item.input),
    });
  } catch {
    return retryLater(
      "Could not connect. It will retry once you are back online.",
    );
  }
  try {
    result = await response.json();
  } catch {
    // The same key makes a resend safe: a saved record is returned, not duplicated.
    return retryLater(
      "Could not confirm the save. Checking again automatically.",
    );
  }
  if (response.ok)
    return {
      ...item,
      attempts,
      status: "saved",
      savedAt: now(),
      id: result.id,
      notionUrl: result.notionUrl,
      error: undefined,
      retryAt: undefined,
    };
  if (result.uncertain)
    return {
      ...item,
      attempts,
      status: "uncertain",
      error:
        result.error ||
        "Could not tell whether it saved. Check Notion to avoid a duplicate.",
    };
  if (response.status === 429) {
    const seconds = Number(response.headers.get("retry-after")) || 10;
    // Rate limits and the shared lock mean "not created yet": wait, then resend.
    return {
      ...item,
      attempts,
      status: "waiting",
      retryAt: now() + seconds * 1000,
      error: undefined,
    };
  }
  if (response.status >= 500 && response.status !== 503)
    return retryLater(result.error || "The server could not save it.");
  return {
    ...item,
    attempts,
    status: "failed",
    error:
      response.status === 401
        ? "You were signed out. Sign in again, then retry."
        : result.error || "Could not save.",
  };
}

// The record shown in the dashboard while (and after) it is being saved.
export function optimisticRecord(item: OutboxItem): StudyRecord {
  return {
    id: item.id || `local-${item.key}`,
    date: tokyoDate(item.input.endedAt),
    title: item.input.title,
    subject: item.input.subject,
    material: item.input.material || undefined,
    unit: item.input.unit || undefined,
    durationMinutes: item.input.durationMinutes,
    endedAt: item.input.endedAt,
    updatedAt: new Date(item.createdAt).toISOString(),
    notionUrl: item.notionUrl || "",
  };
}

// Items counted in the dashboard: anything that is, or is about to be, in Notion.
// Failed and uncertain ones are left out so nothing is counted twice.
export function visibleRecords(
  items: OutboxItem[],
  syncedIds: Set<string>,
): StudyRecord[] {
  return items
    .filter(
      (i) =>
        (i.status === "sending" ||
          i.status === "waiting" ||
          i.status === "saved") &&
        !(i.id && syncedIds.has(i.id)),
    )
    .map(optimisticRecord);
}

// Drops saved items once the synced data has them, or after 15 minutes.
export function reconcile(
  items: OutboxItem[],
  syncedIds: Set<string>,
  now = Date.now(),
) {
  return items.filter(
    (i) =>
      i.status !== "saved" ||
      !(
        (i.id && syncedIds.has(i.id)) ||
        now - (i.savedAt ?? i.createdAt) > 15 * 60000
      ),
  );
}

export function parseOutbox(raw: string | null): OutboxItem[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter(
          (i): i is OutboxItem =>
            i &&
            typeof i.key === "string" &&
            typeof i.status === "string" &&
            i.input &&
            typeof i.input.title === "string",
        )
      : [];
  } catch {
    return [];
  }
}
