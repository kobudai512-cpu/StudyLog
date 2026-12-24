"use client";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { ExternalLink, X } from "lucide-react";
import RecordFields, {
  EMPTY_FORM,
  formMinutes,
  type RecordForm,
} from "./record-fields";
import TimerButton from "./timer-button";
import { enqueueRecord } from "./use-record-outbox";
import {
  clearTimer,
  resumeTimer,
  stopTimer,
  useStudyTimer,
} from "./use-study-timer";
import { STUDY_LOG_URL } from "@/lib/study-features";
import {
  estimatedInterval,
  SUBJECT_COLORS,
  tokyoDate,
  type StudyRecord,
} from "@/lib/study";
import {
  parseRecordInput,
  tokyoDateTimeInput,
  type RecordOptions,
} from "@/lib/record-input";
import {
  cachedRecordOptions,
  refreshRecordOptions,
  rememberMaterial,
} from "@/lib/record-options-cache";
import { timerFields } from "@/lib/study-timer";

export const DEMO_OPTIONS: RecordOptions = {
  enabled: true,
  subjects: Object.keys(SUBJECT_COLORS).filter((s) => s !== "未分類"),
  hasUnit: true,
  hasMaterial: true,
  materials: [
    "数学の参考書（デモ）",
    "英語の単語帳（デモ）",
    "物理の問題集（デモ）",
  ],
};

export type RecordPreset = { subject?: string; material: string };
export type RecordDialogHandle = {
  open: (preset?: RecordPreset) => void;
  openFromTimer: () => void;
};

// Only there while a timer runs or its time is not saved yet.
export function ActiveTimer({
  mode,
  onStop,
}: {
  mode: "live" | "demo";
  onStop: () => void;
}) {
  const timer = useStudyTimer(mode);
  if (!timer) return null;
  return (
    <div className="page-actions">
      <TimerButton timer={timer} onStop={onStop} />
    </div>
  );
}

// Saving never blocks the form: the record is queued, the dialog closes,
// and the dashboard shows it at once while Notion catches up.
export default function RecordDialog({
  ref,
  mode,
  onSaved,
}: {
  ref: Ref<RecordDialogHandle>;
  mode: "live" | "demo";
  onSaved: (record?: StudyRecord) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<RecordOptions | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const change = (next: Partial<RecordForm>) =>
    setForm((current) => ({ ...current, ...next }));
  // Most records reuse a material, so the list comes first and typing a
  // new name is a separate step: tapping the field never pops the keyboard.
  const [typingMaterial, setTypingMaterial] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Set while the form holds a stopped timer's time.
  const [timed, setTimed] = useState<"filled" | "too-long" | null>(null);
  useEffect(() => {
    // Warm the form's choices while the dashboard loads.
    if (mode === "live") void refreshRecordOptions().catch(() => {});
  }, [mode]);
  useImperativeHandle(ref, () => ({
    open: (preset) => void open(false, preset),
    openFromTimer: () => void open(true),
  }));
  async function open(fromTimer: boolean, preset?: RecordPreset) {
    const stopped = fromTimer ? stopTimer(mode) : null;
    dialog.current?.showModal();
    // On a phone, focusing a text field would cover half the form with the
    // keyboard, so only devices with a mouse start in the title.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      titleInput.current?.focus();
    if (stopped) {
      const fields = timerFields(stopped.startedAt, stopped.stoppedAt);
      change({
        endedAt: fields.endedAt,
        hours: fields.hours,
        minutes: fields.minutes,
      });
      setTimed(fields.tooLong ? "too-long" : "filled");
    } else {
      change({ endedAt: tokyoDateTimeInput() });
      // A time left by the timer does not belong to a hand-written record.
      if (timed) clearTimed();
    }
    const study = stopped ?? preset;
    if (study?.material !== undefined) {
      if (study.subject !== undefined) change({ subject: study.subject });
      change({ material: study.material });
      setTypingMaterial(false);
    }
    setError("");
    if (mode === "demo") {
      setOptions(DEMO_OPTIONS);
      return;
    }
    const cached = cachedRecordOptions();
    if (cached) setOptions(cached);
    else setLoading(true);
    try {
      setOptions(await refreshRecordOptions());
    } catch (e) {
      if (!cached) {
        setOptions(null);
        setError(e instanceof Error ? e.message : "Check your connection.");
      }
    } finally {
      setLoading(false);
    }
  }
  function clearTimed() {
    change({ hours: "", minutes: "" });
    setTimed(null);
  }
  function reset() {
    setTimed(null);
    // The next record is often of the same subject.
    change({ ...EMPTY_FORM, subject: form.subject });
    setTypingMaterial(false);
  }
  return (
    <dialog
      ref={dialog}
      className="record-dialog log-dialog"
      aria-labelledby="record-dialog-title"
    >
      <div className="record-dialog-heading">
        <div>
          <h2 id="record-dialog-title">Log study</h2>
          {mode === "demo" && (
            <p>Demo: adds to the sample data. Nothing is saved to Notion.</p>
          )}
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close the study form"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!options?.enabled) return;
          setError("");
          let input;
          try {
            input = parseRecordInput({
              title: form.title,
              subject: form.subject,
              material: options.hasMaterial ? form.material : "",
              endedAt: `${form.endedAt}+09:00`,
              durationMinutes: formMinutes(form),
              unit: options.hasUnit ? form.unit : "",
            });
          } catch (e) {
            setError((e as Error).message);
            return;
          }
          if (mode === "demo") {
            const record: StudyRecord = {
              id: `demo-new-${crypto.randomUUID()}`,
              date: tokyoDate(input.endedAt),
              title: input.title,
              subject: input.subject,
              material: input.material,
              unit: input.unit,
              durationMinutes: input.durationMinutes,
              endedAt: input.endedAt,
              updatedAt: new Date().toISOString(),
              notionUrl: "",
            };
            if (!estimatedInterval(record)) {
              setError("Check the end time.");
              return;
            }
            onSaved(record);
          } else {
            enqueueRecord(input);
            if (input.material) rememberMaterial(input.material);
          }
          if (timed) clearTimer(mode);
          reset();
          dialog.current?.close();
        }}
      >
        {timed && (
          <div className="timer-note">
            <span>
              {timed === "filled"
                ? "Time filled in from your timer"
                : "Timer ran over 24h. Enter the time yourself."}
            </span>
            <button
              type="button"
              onClick={() => {
                resumeTimer(mode);
                clearTimed();
                dialog.current?.close();
              }}
            >
              Keep timing
            </button>
            <button
              type="button"
              onClick={() => {
                clearTimer(mode);
                clearTimed();
                dialog.current?.close();
              }}
            >
              Discard
            </button>
          </div>
        )}
        {loading && <p role="status">Loading fields from Notion…</p>}
        {options && !options.enabled && (
          <p className="notice">
            Saving is not set up yet. You can still fill in a draft.
          </p>
        )}
        <fieldset disabled={loading || !options}>
          <RecordFields
            titleRef={titleInput}
            options={options}
            form={form}
            onChange={change}
            typingMaterial={typingMaterial}
            onTypingMaterial={setTypingMaterial}
          />
        </fieldset>

        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="record-dialog-actions">
          <a href={STUDY_LOG_URL} target="_blank" rel="noreferrer">
            Open in Notion <ExternalLink size={14} />
          </a>
          <button
            type="submit"
            className="primary"
            disabled={loading || !options?.enabled}
          >
            {mode === "demo" ? "Add to demo" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
