"use client";
import { useRef, useState } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import DurationInput from "./duration-input";
import { STUDY_LOG_URL } from "@/lib/study-features";
import {
  estimatedInterval,
  minutesLabel,
  SUBJECT_COLORS,
  tokyoDate,
  type StudyRecord,
} from "@/lib/study";
import {
  parseRecordInput,
  tokyoDateTimeInput,
  type RecordOptions,
} from "@/lib/record-input";

export default function RecordDialog({
  mode,
  onSaved,
}: {
  mode: "live" | "demo";
  onSaved: (record?: StudyRecord) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const requestId = useRef("");
  const sentPayload = useRef("");
  const [options, setOptions] = useState<RecordOptions | null>(null);
  const [title, setTitle] = useState("");
  const [material, setMaterial] = useState("");
  const [subject, setSubject] = useState("");
  const [endedAt, setEndedAt] = useState("");
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const duration = Number(hours) * 60 + Number(minutes);
  const [unit, setUnit] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ url: string; pending: boolean } | null>(
    null,
  );
  async function open() {
    dialog.current?.showModal();
    if (uncertain || saved || sending.current) return;
    setEndedAt(tokyoDateTimeInput());
    setLoading(true);
    setError("");
    try {
      if (mode === "demo") {
        setOptions({
          enabled: true,
          subjects: Object.keys(SUBJECT_COLORS).filter((s) => s !== "未分類"),
          hasUnit: true,
          hasMaterial: true,
          materials: [
            "数学の参考書（デモ）",
            "英語の単語帳（デモ）",
            "物理の問題集（デモ）",
          ],
        });
        return;
      }
      const response = await fetch("/api/records", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Could not load the form fields.");
      setOptions(result);
    } catch (e) {
      setOptions(null);
      setError(e instanceof Error ? e.message : "Check your connection.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="record-shortcut"
        onClick={() => void open()}
      >
        <Plus size={16} />
        Log study
      </button>
      <dialog
        ref={dialog}
        className="record-dialog"
        aria-labelledby="record-dialog-title"
        onCancel={(e) => {
          if (sending.current) e.preventDefault();
        }}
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
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {saved ? (
          <div className="record-success" role="status">
            <h3>{mode === "demo" ? "Added to the demo" : "Saved to Notion"}</h3>
            <p>
              {title} · {subject} · {minutesLabel(Number(duration))}
            </p>
            {saved.pending && (
              <p>The list will catch up shortly. Press Refresh in a moment.</p>
            )}
            {saved.url && (
              <a href={saved.url} target="_blank" rel="noreferrer">
                Open in Notion <ExternalLink size={14} />
              </a>
            )}
            <button
              className="primary"
              type="button"
              onClick={() => {
                setSaved(null);
                setTitle("");
                setHours("");
                setMinutes("");
                setUnit("");
                setMaterial("");
                setEndedAt(tokyoDateTimeInput());
                requestId.current = "";
                sentPayload.current = "";
                dialog.current?.close();
              }}
            >
              Close
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (sending.current || uncertain || !options?.enabled) return;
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
              const payload = JSON.stringify(input);
              if (payload !== sentPayload.current || !requestId.current) {
                requestId.current = crypto.randomUUID();
                sentPayload.current = payload;
              }
              sending.current = true;
              setBusy(true);
              try {
                if (mode === "demo") {
                  const record: StudyRecord = {
                    id: `demo-new-${requestId.current}`,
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
                  // Same interval semantics as a live record; no external write in demo.
                  if (!estimatedInterval(record))
                    throw new Error("Check the end time.");
                  onSaved(record);
                  setSaved({ url: "", pending: false });
                  return;
                }
                let response: Response;
                try {
                  response = await fetch("/api/records", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      "Idempotency-Key": requestId.current,
                    },
                    body: payload,
                  });
                } catch {
                  setUncertain(true);
                  throw new Error(
                    "The connection dropped before the save was confirmed. Check Notion instead of sending again.",
                  );
                }
                let result;
                try {
                  result = await response.json();
                } catch {
                  setUncertain(true);
                  throw new Error(
                    "Could not confirm the save. Check Notion instead of sending again.",
                  );
                }
                if (!response.ok) {
                  if (result.uncertain) setUncertain(true);
                  throw new Error(result.error || "Could not save.");
                }
                setSaved({
                  url: result.notionUrl,
                  pending: result.refreshPending,
                });
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                sending.current = false;
                setBusy(false);
              }
            }}
          >
            {loading && <p role="status">Loading fields from Notion…</p>}
            {options && !options.enabled && (
              <p className="notice">
                Saving is not set up yet. You can still fill in a draft.
              </p>
            )}
            <fieldset disabled={busy || uncertain || loading || !options}>
              <label>
                What you studied
                <input
                  autoFocus
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Physics test prep"
                />
              </label>
              <label>
                Subject
                <select
                  aria-label="Subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                >
                  <option value="">Choose a subject</option>
                  {options?.subjects.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Finished at
                <input
                  type="datetime-local"
                  required
                  value={endedAt}
                  min="2000-01-01T00:00"
                  onChange={(e) => setEndedAt(e.target.value)}
                />
              </label>
              <DurationInput
                label="Time studied"
                hours={hours}
                minutes={minutes}
                onHours={setHours}
                onMinutes={setMinutes}
                maxHours={24}
              />
              {options?.hasMaterial && (
                <label>
                  Material (optional)
                  <input
                    aria-label="Material (optional)"
                    list="record-material-options"
                    maxLength={100}
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="Pick one or type a new name"
                  />
                  <datalist id="record-material-options">
                    {options.materials?.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>
              )}
              {options?.hasUnit && (
                <label>
                  Unit (optional)
                  <input
                    maxLength={200}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                  />
                </label>
              )}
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
                disabled={busy || loading || uncertain || !options?.enabled}
              >
                {busy
                  ? "Saving…"
                  : mode === "demo"
                    ? "Add to demo"
                    : "Save to Notion"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
