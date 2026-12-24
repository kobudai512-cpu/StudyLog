"use client";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { ExternalLink, X } from "lucide-react";
import { DEMO_OPTIONS } from "./record-dialog";
import RecordFields, {
  EMPTY_FORM,
  formMinutes,
  type RecordForm,
} from "./record-fields";
import {
  applyChanges,
  parseRecordChanges,
  type EditedRecord,
  type LocalEdit,
} from "@/lib/record-edit";
import { tokyoDateTimeInput, type RecordOptions } from "@/lib/record-input";
import {
  cachedRecordOptions,
  refreshRecordOptions,
  rememberMaterial,
} from "@/lib/record-options-cache";
import type { StudyRecord } from "@/lib/study";

export type EditDialogHandle = { open: (record: StudyRecord) => void };

function formOf(r: StudyRecord): RecordForm {
  return {
    title: r.title,
    subject: r.subject === "未分類" ? "" : r.subject,
    material: r.material ?? "",
    hours: String(Math.floor(r.durationMinutes / 60)),
    minutes: String(Number((r.durationMinutes % 60).toFixed(1))),
    // A record with only a date stays that way unless a time is chosen.
    endedAt: r.endedAt ? tokyoDateTimeInput(new Date(r.endedAt)) : "",
    unit: r.unit ?? "",
  };
}

// What differs from the record as it was opened.
function changesOf(before: RecordForm, form: RecordForm) {
  const changes: Record<string, unknown> = {};
  for (const key of ["title", "subject", "material", "unit"] as const)
    if (form[key].trim() !== before[key].trim()) changes[key] = form[key];
  if (formMinutes(form) !== formMinutes(before))
    changes.durationMinutes = formMinutes(form);
  if (form.endedAt !== before.endedAt)
    changes.endedAt = `${form.endedAt}+09:00`;
  return changes;
}

// Unlike a new record, an edit waits for Notion: if the page was changed
// there in the meantime, the person has to see that before going on.
export default function EditDialog({
  ref,
  mode,
  onSaved,
}: {
  ref: Ref<EditDialogHandle>;
  mode: "live" | "demo";
  onSaved: (edit: LocalEdit) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [record, setRecord] = useState<StudyRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [typingMaterial, setTypingMaterial] = useState(false);
  const [options, setOptions] = useState<RecordOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open(next: StudyRecord) {
    setRecord(next);
    setForm(formOf(next));
    setTypingMaterial(false);
    setError("");
    dialog.current?.showModal();
    if (mode === "demo") {
      setOptions(DEMO_OPTIONS);
      return;
    }
    const cached = cachedRecordOptions();
    if (cached) setOptions(cached);
    try {
      setOptions(await refreshRecordOptions());
    } catch (e) {
      if (!cached)
        setError(e instanceof Error ? e.message : "Check your connection.");
    }
  }
  useImperativeHandle(ref, () => ({ open: (r) => void open(r) }));
  async function save() {
    if (!record || !options?.enabled || busy) return;
    setError("");
    const changed = changesOf(formOf(record), form);
    if (!Object.keys(changed).length) {
      dialog.current?.close();
      return;
    }
    setBusy(true);
    try {
      const changes = parseRecordChanges(changed);
      let saved: EditedRecord = {
        updatedAt: new Date().toISOString(),
        savedAt: new Date().toISOString(),
      };
      if (mode === "live") {
        const response = await fetch("/api/records", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: record.id,
            updatedAt: record.updatedAt,
            changes,
          }),
        }).catch(() => null);
        const result = await response?.json().catch(() => null);
        if (!response || !result)
          throw new Error(
            "Could not confirm the change. Refresh, then check the record.",
          );
        if (!response.ok)
          throw new Error(result.error || "Could not save the change.");
        saved = result;
        if (changes.material) rememberMaterial(changes.material);
      }
      onSaved({
        record: applyChanges(record, changes, saved.updatedAt),
        savedAt: saved.savedAt,
      });
      dialog.current?.close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="record-dialog log-dialog"
      aria-labelledby="edit-dialog-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className="record-dialog-heading">
        <div>
          <h2 id="edit-dialog-title">Edit record</h2>
          {mode === "demo" && (
            <p>Demo: changes the sample data. Nothing is saved to Notion.</p>
          )}
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close the edit form"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </div>
      {/* Old records may break today's rules, so only changes are checked. */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {options && !options.enabled && (
          <p className="notice">Saving is not set up yet.</p>
        )}
        <fieldset disabled={busy || !options}>
          <RecordFields
            options={options}
            form={form}
            onChange={(next) => setForm((current) => ({ ...current, ...next }))}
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
          {record?.notionUrl ? (
            <a href={record.notionUrl} target="_blank" rel="noreferrer">
              Open in Notion <ExternalLink size={14} />
            </a>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="primary"
            disabled={busy || !options?.enabled}
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
