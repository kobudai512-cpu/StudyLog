"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import DurationInput from "./duration-input";
import { enqueueRecord } from "./use-record-outbox";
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

const DEMO_OPTIONS: RecordOptions = {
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

// Saving never blocks the form: the record is queued, the dialog closes,
// and the dashboard shows it at once while Notion catches up.
export default function RecordDialog({
  mode,
  onSaved,
}: {
  mode: "live" | "demo";
  onSaved: (record?: StudyRecord) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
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
  const [error, setError] = useState("");
  useEffect(() => {
    // Warm the form's choices while the dashboard loads.
    if (mode === "live") void refreshRecordOptions().catch(() => {});
  }, [mode]);
  async function open() {
    dialog.current?.showModal();
    setEndedAt(tokyoDateTimeInput());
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
        setError(e instanceof Error ? e.message : "接続を確認してください。");
      }
    } finally {
      setLoading(false);
    }
  }
  function reset() {
    setTitle("");
    setHours("");
    setMinutes("");
    setUnit("");
    setMaterial("");
  }
  return (
    <>
      <button
        type="button"
        className="record-shortcut"
        onClick={() => void open()}
      >
        <Plus size={16} />
        記録する
      </button>
      <dialog
        ref={dialog}
        className="record-dialog"
        aria-labelledby="record-dialog-title"
      >
        <div className="record-dialog-heading">
          <div>
            <h2 id="record-dialog-title">勉強を記録する</h2>
            {mode === "demo" && (
              <p>デモ：架空データへの追加です。Notionには保存しません。</p>
            )}
          </div>
          <button
            type="button"
            className="dialog-close"
            aria-label="記録フォームを閉じる"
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
                setError("終了日時を確認してください。");
                return;
              }
              onSaved(record);
            } else {
              enqueueRecord(input);
              if (input.material) rememberMaterial(input.material);
            }
            reset();
            dialog.current?.close();
          }}
        >
          {loading && <p role="status">Notionの入力項目を確認しています…</p>}
          {options && !options.enabled && (
            <p className="notice">
              書き込み機能は設定待ちです。下書きは入力できます。
            </p>
          )}
          <fieldset disabled={loading || !options}>
            <label>
              勉強内容
              <input
                autoFocus
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例：物理のテスト勉強"
              />
            </label>
            <label>
              教科
              <select
                aria-label="教科"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="">教科を選択</option>
                {options?.subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              終了日時
              <input
                type="datetime-local"
                required
                value={endedAt}
                min="2000-01-01T00:00"
                onChange={(e) => setEndedAt(e.target.value)}
              />
            </label>
            <DurationInput
              label="実績時間"
              hours={hours}
              minutes={minutes}
              onHours={setHours}
              onMinutes={setMinutes}
              maxHours={24}
            />
            {options?.hasMaterial && (
              <label>
                教材（任意）
                <input
                  aria-label="教材（任意）"
                  list="record-material-options"
                  maxLength={100}
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="選択、または新しい教材名を入力"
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
                単元（任意）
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
              Notionで確認 <ExternalLink size={14} />
            </a>
            <button
              type="submit"
              className="primary"
              disabled={loading || !options?.enabled}
            >
              {mode === "demo" ? "デモに追加" : "保存する"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
