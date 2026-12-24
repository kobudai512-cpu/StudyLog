"use client";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { ChevronDown, ExternalLink, Plus, X } from "lucide-react";
import DurationInput from "./duration-input";
import TimerButton from "./timer-button";
import { enqueueRecord } from "./use-record-outbox";
import {
  clearTimer,
  resumeTimer,
  startTimer,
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

export function RecordActions({
  mode,
  onOpen,
  onStop,
}: {
  mode: "live" | "demo";
  onOpen: () => void;
  onStop: () => void;
}) {
  const timer = useStudyTimer(mode);
  return (
    <>
      <TimerButton
        timer={timer}
        onStart={() => startTimer(mode)}
        onStop={onStop}
      />
      <button
        type="button"
        className="record-shortcut main-action"
        onClick={onOpen}
      >
        <Plus size={16} />
        Log study
      </button>
    </>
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
  const [title, setTitle] = useState("");
  const [material, setMaterial] = useState("");
  // Most records reuse a material, so the list comes first and typing a
  // new name is a separate step: tapping the field never pops the keyboard.
  const [typingMaterial, setTypingMaterial] = useState(false);
  const [subject, setSubject] = useState("");
  const [endedAt, setEndedAt] = useState("");
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const duration = Number(hours) * 60 + Number(minutes);
  const [unit, setUnit] = useState("");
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
      setEndedAt(fields.endedAt);
      setHours(fields.hours);
      setMinutes(fields.minutes);
      setTimed(fields.tooLong ? "too-long" : "filled");
    } else {
      setEndedAt(tokyoDateTimeInput());
      // A time left by the timer does not belong to a hand-written record.
      if (timed) clearTimed();
    }
    if (preset) {
      if (preset.subject !== undefined) setSubject(preset.subject);
      setMaterial(preset.material);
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
    setHours("");
    setMinutes("");
    setTimed(null);
  }
  function reset() {
    setTimed(null);
    setTitle("");
    setHours("");
    setMinutes("");
    setUnit("");
    setMaterial("");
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
              title,
              subject,
              material: options.hasMaterial ? material : "",
              endedAt: `${endedAt}+09:00`,
              durationMinutes: Number(duration),
              unit: options.hasUnit ? unit : "",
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
          <input
            ref={titleInput}
            className="log-title"
            aria-label="What you studied"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What did you study?"
          />
          <div className="log-rows">
            <label className="log-row">
              <span>Subject</span>
              <select
                aria-label="Subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="">Choose</option>
                {options?.subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden />
            </label>
            {options?.hasMaterial && (
              <MaterialPicker
                materials={options.materials ?? []}
                value={material}
                typing={typingMaterial}
                onChange={setMaterial}
                onTyping={setTypingMaterial}
              />
            )}
            <DurationInput
              label="Time studied"
              hours={hours}
              minutes={minutes}
              onHours={setHours}
              onMinutes={setMinutes}
              maxHours={24}
            />
            <label className="log-row">
              <span>Finished at</span>
              <input
                type="datetime-local"
                required
                value={endedAt}
                min="2000-01-01T00:00"
                onChange={(e) => setEndedAt(e.target.value)}
              />
            </label>
            {options?.hasUnit && (
              <label className="log-row">
                <span>Unit</span>
                <input
                  aria-label="Unit (optional)"
                  maxLength={200}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Optional"
                />
              </label>
            )}
          </div>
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

// Tapping the material field must never raise the keyboard, so the list
// is a button-driven panel rather than a form control: opening it blurs
// whatever text field had focus, which closes the phone's keyboard.
function MaterialPicker({
  materials,
  value,
  typing,
  onChange,
  onTyping,
}: {
  materials: string[];
  value: string;
  typing: boolean;
  onChange: (value: string) => void;
  onTyping: (typing: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) list.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  if (typing || materials.length === 0)
    return (
      <div className="log-row">
        <span>Material</span>
        <input
          aria-label="Material (optional)"
          autoFocus={materials.length > 0}
          maxLength={100}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={materials.length > 0 ? "New material" : "Optional"}
        />
        {materials.length > 0 && (
          <button
            type="button"
            className="material-switch"
            aria-label="Choose from list"
            onClick={() => {
              onChange("");
              onTyping(false);
            }}
          >
            <ChevronDown size={16} aria-hidden />
          </button>
        )}
      </div>
    );
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        className="log-row material-trigger"
        aria-label="Material (optional)"
        aria-haspopup="listbox"
        aria-expanded={open}
        data-value={value}
        onClick={() => {
          (document.activeElement as HTMLElement | null)?.blur();
          setOpen((v) => !v);
        }}
      >
        <span>Material</span>
        <span className={value ? "material-value" : "material-value empty"}>
          {value || "Optional"}
        </span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div
          ref={list}
          className="material-list"
          role="listbox"
          aria-label="Materials"
        >
          <button
            type="button"
            role="option"
            aria-selected={value === ""}
            onClick={() => pick("")}
          >
            No material
          </button>
          {materials.map((name) => (
            <button
              type="button"
              role="option"
              key={name}
              aria-selected={value === name}
              onClick={() => pick(name)}
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            className="material-new"
            onClick={() => {
              setOpen(false);
              onChange("");
              onTyping(true);
            }}
          >
            + New material…
          </button>
        </div>
      )}
    </>
  );
}
