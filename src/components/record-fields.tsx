"use client";
import { useEffect, useRef, useState, type Ref } from "react";
import { ChevronDown } from "lucide-react";
import DurationInput from "./duration-input";
import type { RecordOptions } from "@/lib/record-input";

export type RecordForm = {
  title: string;
  subject: string;
  material: string;
  hours: string;
  minutes: string;
  endedAt: string;
  unit: string;
};
export const EMPTY_FORM: RecordForm = {
  title: "",
  subject: "",
  material: "",
  hours: "",
  minutes: "",
  endedAt: "",
  unit: "",
};
export const formMinutes = (form: RecordForm) =>
  Number(form.hours) * 60 + Number(form.minutes);

// The rows of a record, for a new one and for an edit.
export default function RecordFields({
  titleRef,
  options,
  form,
  onChange,
  typingMaterial,
  onTypingMaterial,
}: {
  titleRef?: Ref<HTMLInputElement>;
  options: RecordOptions | null;
  form: RecordForm;
  onChange: (next: Partial<RecordForm>) => void;
  typingMaterial: boolean;
  onTypingMaterial: (typing: boolean) => void;
}) {
  return (
    <>
      <input
        ref={titleRef}
        className="log-title"
        aria-label="What you studied"
        required
        maxLength={160}
        value={form.title}
        onChange={(e) => onChange({ title: e.target.value })}
        placeholder="What did you study?"
      />
      <div className="log-rows">
        <label className="log-row">
          <span>Subject</span>
          <select
            aria-label="Subject"
            required
            value={form.subject}
            onChange={(e) => onChange({ subject: e.target.value })}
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
            value={form.material}
            typing={typingMaterial}
            onChange={(material) => onChange({ material })}
            onTyping={onTypingMaterial}
          />
        )}
        <DurationInput
          label="Time studied"
          hours={form.hours}
          minutes={form.minutes}
          onHours={(hours) => onChange({ hours })}
          onMinutes={(minutes) => onChange({ minutes })}
          maxHours={24}
        />
        <label className="log-row">
          <span>Finished at</span>
          <input
            type="datetime-local"
            required
            value={form.endedAt}
            min="2000-01-01T00:00"
            onChange={(e) => onChange({ endedAt: e.target.value })}
          />
        </label>
        {options?.hasUnit && (
          <label className="log-row">
            <span>Unit</span>
            <input
              aria-label="Unit (optional)"
              maxLength={200}
              value={form.unit}
              onChange={(e) => onChange({ unit: e.target.value })}
              placeholder="Optional"
            />
          </label>
        )}
      </div>
    </>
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
