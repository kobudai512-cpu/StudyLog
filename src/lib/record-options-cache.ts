import type { RecordOptions } from "./record-input";

// The record form opens with the last known subjects and materials at once,
// and checks Notion for changes in the background.
const KEY = "winkle-study:record-options:v1";
let memory: RecordOptions | null = null;
let inflight: Promise<RecordOptions> | null = null;

export function cachedRecordOptions(): RecordOptions | null {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw ? JSON.parse(raw) : null;
    if (value && Array.isArray(value.subjects)) memory = value;
  } catch {
    /* No storage: the form waits for the network instead. */
  }
  return memory;
}

function remember(options: RecordOptions) {
  memory = options;
  try {
    localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    /* Memory copy is enough for this page. */
  }
}

export function refreshRecordOptions(): Promise<RecordOptions> {
  inflight ??= (async () => {
    try {
      const response = await fetch("/api/records", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Could not load the form fields.");
      remember(result);
      return result as RecordOptions;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// A material typed for a new record is offered next time without a reload.
export function rememberMaterial(name: string) {
  const current = cachedRecordOptions();
  if (!name || !current || current.materials?.includes(name)) return;
  remember({ ...current, materials: [...(current.materials ?? []), name] });
}

export function clearRecordOptions() {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Nothing stored. */
  }
}
