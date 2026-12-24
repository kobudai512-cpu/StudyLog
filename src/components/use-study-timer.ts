"use client";
import { useSyncExternalStore } from "react";
import { parseTimer, type StudyTimer } from "@/lib/study-timer";

// Kept in localStorage so the timer survives reloads and closed tabs.
// The demo has its own key and never touches the real timer.
type Mode = "live" | "demo";
const KEYS: Record<Mode, string> = {
  live: "winkle-study:timer:v1",
  demo: "winkle-study:timer:demo:v1",
};
const timers: Partial<Record<Mode, StudyTimer | null>> = {};
const listeners = new Set<() => void>();

function snapshot(mode: Mode) {
  if (timers[mode] === undefined) {
    try {
      timers[mode] = parseTimer(localStorage.getItem(KEYS[mode]));
    } catch {
      timers[mode] = null;
    }
  }
  return timers[mode] ?? null;
}
function commit(mode: Mode, next: StudyTimer | null) {
  timers[mode] = next;
  try {
    if (next) localStorage.setItem(KEYS[mode], JSON.stringify(next));
    else localStorage.removeItem(KEYS[mode]);
  } catch {
    /* No storage: the timer lasts as long as this page. */
  }
  for (const l of listeners) l();
}
function onStorage(e: StorageEvent) {
  for (const mode of ["live", "demo"] as const)
    if (e.key === KEYS[mode] || e.key === null) delete timers[mode];
  for (const l of listeners) l();
}
function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

export function startTimer(
  mode: Mode,
  study: { subject: string; material: string },
) {
  commit(mode, { startedAt: Date.now(), ...study });
}
// Returns the stopped timer; stopping twice keeps the first stop time.
export function stopTimer(mode: Mode) {
  const timer = snapshot(mode);
  if (!timer) return null;
  const stopped = {
    ...timer,
    stoppedAt: timer.stoppedAt ?? Date.now(),
  };
  commit(mode, stopped);
  return stopped;
}
export function resumeTimer(mode: Mode) {
  const timer = snapshot(mode);
  if (timer) commit(mode, { ...timer, stoppedAt: undefined });
}
export function clearTimer(mode: Mode) {
  commit(mode, null);
}
export function useStudyTimer(mode: Mode) {
  return useSyncExternalStore(
    subscribe,
    () => snapshot(mode),
    () => null,
  );
}
