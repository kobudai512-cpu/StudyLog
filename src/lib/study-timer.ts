import { tokyoDateTimeInput } from "./record-input";

// Only the start and stop times are stored, never a running count, so the
// timer stays right while the page is closed or the phone is asleep.
export type StudyTimer = {
  startedAt: number;
  stoppedAt?: number;
  // What is being studied, chosen before the timer started.
  subject?: string;
  material?: string;
};
export const MAX_TIMER_MINUTES = 1440;

export function parseTimer(
  raw: string | null,
  now = Date.now(),
): StudyTimer | null {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || !Number.isFinite(v.startedAt) || v.startedAt > now) return null;
    const timer: StudyTimer = { startedAt: v.startedAt };
    if (typeof v.subject === "string") timer.subject = v.subject;
    if (typeof v.material === "string") timer.material = v.material;
    if (v.stoppedAt === undefined) return timer;
    if (!Number.isFinite(v.stoppedAt) || v.stoppedAt < v.startedAt) return null;
    return { ...timer, stoppedAt: v.stoppedAt };
  } catch {
    return null;
  }
}

export function elapsedMs(timer: StudyTimer, now: number) {
  return Math.max(0, (timer.stoppedAt ?? now) - timer.startedAt);
}

export function clockLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return h
    ? `${h}:${two(m)}:${two(seconds % 60)}`
    : `${two(m)}:${two(seconds % 60)}`;
}

// What a stopped timer puts in the record form. A timer left on for more
// than a day is not a study time, so its duration is left for the person.
export function timerFields(startedAt: number, stoppedAt: number) {
  const total = Math.max(1, Math.round((stoppedAt - startedAt) / 60000));
  const tooLong = total > MAX_TIMER_MINUTES;
  return {
    endedAt: tokyoDateTimeInput(new Date(stoppedAt)),
    hours: tooLong ? "" : String(Math.floor(total / 60)),
    minutes: tooLong ? "" : String(total % 60),
    tooLong,
  };
}
