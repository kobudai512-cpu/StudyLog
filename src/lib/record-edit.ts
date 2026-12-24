import {
  parseRecordInput,
  RecordError,
  type RecordInput,
} from "./record-input";
import { tokyoDate, type StudyRecord } from "./study";

// Only what the person changed is sent and written, so whatever else is on
// the Notion page (formatting, memo, a start time) stays as it is.
export type RecordChanges = Partial<RecordInput>;
export type RecordEdit = {
  id: string;
  // The version the person was looking at. If Notion has a newer one, the
  // edit is refused instead of overwriting it.
  updatedAt: string;
  changes: RecordChanges;
};
export type EditedRecord = { updatedAt: string; savedAt: string };

const PAGE_ID =
  /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

// The same rules as a new record, applied to the changed fields alone.
export function parseRecordChanges(
  value: unknown,
  now = Date.now(),
): RecordChanges {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new RecordError("入力内容を確認してください。");
  const keys = Object.keys(value);
  if (!keys.length) throw new RecordError("変更がありません。");
  const parsed: RecordInput = {
    material: "",
    ...parseRecordInput(
      {
        title: "-",
        subject: "-",
        durationMinutes: 1,
        endedAt: "2000-01-01T00:00:00+09:00",
        ...value,
      },
      now,
    ),
  };
  return Object.fromEntries(
    keys.map((key) => [key, parsed[key as keyof RecordInput]]),
  );
}

export function parseRecordEdit(value: unknown, now = Date.now()): RecordEdit {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new RecordError("入力内容を確認してください。");
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).some((k) => !["id", "updatedAt", "changes"].includes(k)) ||
    typeof v.id !== "string" ||
    !PAGE_ID.test(v.id) ||
    typeof v.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(v.updatedAt))
  )
    throw new RecordError("記録を特定できません。更新してから直してください。");
  return {
    id: v.id,
    updatedAt: v.updatedAt,
    changes: parseRecordChanges(v.changes, now),
  };
}

export function applyChanges(
  record: StudyRecord,
  changes: RecordChanges,
  updatedAt = record.updatedAt,
): StudyRecord {
  return {
    ...record,
    ...changes,
    ...(changes.endedAt ? { date: tokyoDate(changes.endedAt) } : {}),
    updatedAt,
  };
}

// An edited record is shown at once and until the synced data has caught up.
export type LocalEdit = { record: StudyRecord; savedAt: string };
export function withEdits(
  records: StudyRecord[],
  edits: Record<string, LocalEdit>,
  syncedAt: string,
) {
  return records.map((r) => {
    const edit = edits[r.id];
    return edit &&
      (r.updatedAt < edit.record.updatedAt || syncedAt < edit.savedAt)
      ? edit.record
      : r;
  });
}
