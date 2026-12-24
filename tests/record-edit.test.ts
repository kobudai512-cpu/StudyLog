import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const sdk = vi.hoisted(() => ({ retrieve: vi.fn(), update: vi.fn() }));
vi.mock("@notionhq/client", () => ({
  LogLevel: { ERROR: "error" },
  Client: class {
    pages = sdk;
  },
}));
import type { CacheState, CacheStore } from "@/lib/cache-types";
import { updateNotionRecord } from "@/lib/notion-write";
import {
  applyChanges,
  parseRecordEdit,
  withEdits,
  type RecordChanges,
} from "@/lib/record-edit";
import { submitRecordEdit } from "@/lib/record-writer";
import type { StudyRecord } from "@/lib/study";

const id = "11111111-2222-3333-4444-555555555555";
const updatedAt = "2026-12-24T10:00:00.000Z";
const schema = {
  enabled: true,
  subjects: ["数学", "英語"],
  subjectIds: { 数学: "math", 英語: "eng" },
  hasUnit: true,
  bindings: {
    title: "t",
    date: "d",
    subject: "s",
    duration: "m",
    unit: "u",
    material: "b",
  },
};
const page = (change = {}) => ({
  id,
  last_edited_time: updatedAt,
  in_trash: false,
  parent: { type: "data_source_id", data_source_id: "study-only" },
  ...change,
});
const edit = (changes: RecordChanges) => ({ id, updatedAt, changes });

beforeEach(() => {
  vi.stubEnv("NOTION_DATA_SOURCE_ID", "study-only");
  vi.stubEnv("NOTION_WRITE_ENABLED", "true");
  sdk.retrieve.mockResolvedValue(page());
  sdk.update.mockResolvedValue({ last_edited_time: "2026-12-24T11:00:00Z" });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe("記録の変更", () => {
  it("変更した項目だけを検査して残す", () => {
    expect(
      parseRecordEdit(edit({ title: " 演習 ", material: "" })).changes,
    ).toEqual({ title: "演習", material: "" });
    for (const bad of [
      { ...edit({}) },
      edit({ durationMinutes: 0 }),
      edit({ title: " " }),
      edit({ subject: "" }),
      edit({ memo: "x" } as RecordChanges),
      edit({ endedAt: "2099-01-01T00:00:00Z" }),
      { ...edit({ title: "x" }), id: "../databases/1" },
      { ...edit({ title: "x" }), updatedAt: "" },
      { ...edit({ title: "x" }), sourceId: "other" },
    ])
      expect(() => parseRecordEdit(bad)).toThrow();
  });
  it("変更した項目だけをNotionに書く", async () => {
    await updateNotionRecord(edit({ subject: "英語" }), schema);
    expect(sdk.update).toHaveBeenCalledWith({
      page_id: id,
      properties: { s: { select: { id: "eng" } } },
    });
    await updateNotionRecord(edit({ material: "", unit: "" }), schema);
    expect(sdk.update).toHaveBeenLastCalledWith({
      page_id: id,
      properties: { b: { select: null }, u: { rich_text: [] } },
    });
  });
  it.each([
    ["Notionで先に変更された", { last_edited_time: "2026-12-24T10:01:00Z" }],
    ["削除済み", { in_trash: true }],
    [
      "別のデータソース",
      { parent: { type: "data_source_id", data_source_id: "goals" } },
    ],
    ["データベース外", { parent: { type: "page_id", page_id: "x" } }],
  ])("%s記録には書かない", async (_, change) => {
    sdk.retrieve.mockResolvedValue(page(change));
    await expect(
      updateNotionRecord(edit({ title: "x" }), schema),
    ).rejects.toThrow();
    expect(sdk.update).not.toHaveBeenCalled();
  });

  function store(state: CacheState = {}) {
    const release = vi.fn(async () => {});
    const write = vi.fn(async () => {});
    const value: CacheStore = {
      read: async () => state,
      lock: async () => Object.assign(release, { write }),
    };
    return { value, release, write };
  }
  it("存在しない教科は書かず、結果不明と権限不足を区別する", async () => {
    const s = store();
    const load = vi.fn().mockResolvedValue(schema);
    const update = vi.fn();
    await expect(
      submitRecordEdit(edit({ subject: "体育" }), s.value, load, update),
    ).rejects.toMatchObject({ status: 400 });
    expect(load).toHaveBeenLastCalledWith({ fresh: true });
    expect(update).not.toHaveBeenCalled();
    update.mockRejectedValueOnce({ status: 403 });
    await expect(
      submitRecordEdit(edit({ title: "x" }), s.value, load, update),
    ).rejects.toMatchObject({ status: 503, uncertain: false });
    update.mockRejectedValueOnce(new Error("timeout"));
    await expect(
      submitRecordEdit(edit({ title: "x" }), s.value, load, update),
    ).rejects.toMatchObject({ status: 409, uncertain: true });
    update.mockRejectedValueOnce({ status: 429 });
    await expect(
      submitRecordEdit(edit({ title: "x" }), s.value, load, update),
    ).rejects.toMatchObject({ status: 429 });
    expect(s.write).toHaveBeenCalledTimes(1);
    expect(s.release).toHaveBeenCalledTimes(4);
  });
  it("書き込みが無効なら何もしない", async () => {
    vi.stubEnv("NOTION_WRITE_ENABLED", "false");
    await expect(submitRecordEdit(edit({ title: "x" }))).rejects.toMatchObject({
      status: 503,
    });
    expect(sdk.retrieve).not.toHaveBeenCalled();
  });
  it("同期データが追いつくまで変更後の記録を見せる", () => {
    const record: StudyRecord = {
      id,
      date: "2026-12-24",
      subject: "数学",
      title: "演習",
      durationMinutes: 30,
      notionUrl: "",
      updatedAt,
    };
    const next = applyChanges(
      record,
      { endedAt: "2026-12-22T16:00:00.000Z" },
      "2026-12-24T11:00:00Z",
    );
    expect(next.date).toBe("2026-12-23");
    const edits = { [id]: { record: next, savedAt: "2026-12-24T11:00:05Z" } };
    const show = (r: StudyRecord, syncedAt: string) =>
      withEdits([r], edits, syncedAt)[0];
    expect(show(record, "2026-12-24T12:00:00Z")).toBe(next);
    const synced = { ...record, updatedAt: next.updatedAt };
    expect(show(synced, "2026-12-24T11:00:01Z")).toBe(next);
    expect(show(synced, "2026-12-24T11:00:09Z")).toBe(synced);
  });
});
