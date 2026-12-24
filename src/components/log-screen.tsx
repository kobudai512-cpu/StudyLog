"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Plus } from "lucide-react";
import { DEMO_OPTIONS, type RecordPreset } from "./record-dialog";
import { materialShelf } from "@/lib/materials";
import type { RecordOptions } from "@/lib/record-input";
import {
  cachedRecordOptions,
  refreshRecordOptions,
} from "@/lib/record-options-cache";
import { subjectColor, type StudyRecord } from "@/lib/study";

// Every material by subject: tapping one opens the form with both filled in.
export default function LogScreen({
  mode,
  records,
  onLog,
}: {
  mode: "live" | "demo";
  records: StudyRecord[];
  onLog: (preset: RecordPreset) => void;
}) {
  const [options, setOptions] = useState<RecordOptions | null>(
    mode === "demo" ? DEMO_OPTIONS : null,
  );
  useEffect(() => {
    if (mode === "demo") return;
    let gone = false;
    const use = (next: RecordOptions | null) => {
      if (!gone && next) setOptions(next);
    };
    void Promise.resolve(cachedRecordOptions()).then(use);
    // On failure the materials already in the records are still listed.
    void refreshRecordOptions().then(use, () => {});
    return () => {
      gone = true;
    };
  }, [mode]);
  const shelf = useMemo(
    () =>
      materialShelf(records, options?.materials ?? [], options?.subjects ?? []),
    [records, options],
  );
  return (
    <section className="log-screen" aria-label="Log">
      <div className="log-heading">
        <h2>Log</h2>
        <button
          type="button"
          className="record-shortcut"
          aria-label="Log without a material"
          onClick={() => onLog({ material: "" })}
        >
          <Plus size={16} aria-hidden />
          No material
        </button>
      </div>
      {shelf.length === 0 && (
        <p className="empty-records">Materials you log will appear here.</p>
      )}
      <div className="shelves">
        {shelf.map(({ subject, materials }) => (
          <section
            key={subject}
            className="screen-card"
            style={
              {
                "--subject": subject ? subjectColor(subject) : "var(--slate)",
              } as CSSProperties
            }
          >
            <h3>{subject || "Other"}</h3>
            <div className="material-tiles">
              {materials.map((name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => onLog({ subject, material: name })}
                >
                  {name}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
