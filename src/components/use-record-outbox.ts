"use client";
import { useSyncExternalStore } from "react";
import type { RecordInput } from "@/lib/record-input";
import {
  isDue,
  newOutboxItem,
  parseOutbox,
  reconcile,
  sendOutboxItem,
  type OutboxItem,
} from "@/lib/record-outbox";

// A small store shared by the record form, the status tray and the
// dashboard. localStorage keeps unsent records across reloads and tabs.
const KEY = "winkle-study:record-outbox:v1";
const EMPTY: OutboxItem[] = [];
let items: OutboxItem[] = EMPTY;
let loaded = false;
let pumping = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const savedListeners = new Set<() => void>();

function read() {
  try {
    return parseOutbox(localStorage.getItem(KEY));
  } catch {
    return items;
  }
}
function commit(next: OutboxItem[]) {
  items = next.length ? next : EMPTY;
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    /* Private mode or full storage: keep the in-memory copy. */
  }
  for (const l of listeners) l();
}
function update(key: string, change: (item: OutboxItem) => OutboxItem | null) {
  const current = read();
  commit(
    current.flatMap((i) => {
      if (i.key !== key) return [i];
      const next = change(i);
      return next ? [next] : [];
    }),
  );
}
function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  items = read();
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    items = parseOutbox(e.newValue);
    for (const l of listeners) l();
  });
  window.addEventListener("online", () => {
    commit(
      read().map((i) =>
        i.status === "waiting" ? { ...i, retryAt: Date.now() } : i,
      ),
    );
    void pump();
  });
  // Resume anything a closed tab left unsent, with its original key.
  void pump();
}

async function drain() {
  for (;;) {
    const due = read().find((i) => isDue(i));
    if (!due) break;
    const next = await sendOutboxItem(due);
    update(due.key, () => next);
    if (next.status === "saved") for (const l of savedListeners) l();
  }
  const waits = read()
    .filter((i) => i.status === "waiting")
    .map((i) => (i.retryAt ?? 0) - Date.now());
  if (timer) clearTimeout(timer);
  if (waits.length)
    timer = setTimeout(() => void pump(), Math.max(500, Math.min(...waits)));
}
// Only one tab sends at a time; the others see its progress through storage.
export async function pump() {
  if (pumping || typeof window === "undefined") return;
  pumping = true;
  try {
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    if (locks)
      await locks.request(KEY, { ifAvailable: true }, async (lock) => {
        if (lock) await drain();
        else if (!timer) timer = setTimeout(() => void pump(), 5000);
      });
    else await drain();
  } finally {
    pumping = false;
  }
}

export function enqueueRecord(input: RecordInput) {
  ensureLoaded();
  commit([...read(), newOutboxItem(input)]);
  void pump();
}
export function retryRecord(key: string) {
  update(key, (i) => ({
    ...i,
    status: "sending",
    attempts: 0,
    error: undefined,
  }));
  void pump();
}
export function dismissRecord(key: string) {
  update(key, () => null);
}
export function reconcileRecords(syncedIds: Set<string>) {
  ensureLoaded();
  const current = read();
  const next = reconcile(current, syncedIds);
  if (next.length !== current.length) commit(next);
}
export function onRecordSaved(listener: () => void) {
  savedListeners.add(listener);
  return () => void savedListeners.delete(listener);
}

function subscribe(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export function useRecordOutbox() {
  return useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
}
