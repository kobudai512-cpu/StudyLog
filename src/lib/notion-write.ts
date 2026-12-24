import { Client, LogLevel } from "@notionhq/client";
import {
  NOTION_VERSION,
  SOURCE_ID,
  resolveBindings,
  type SchemaProperty,
} from "./notion-schema";
import type { Bindings } from "./notion-schema";
import { configuredStore } from "./store";
import type { RecordEdit } from "./record-edit";
import {
  RecordError,
  type RecordInput,
  type RecordOptions,
  type CreatedRecord,
} from "./record-input";
export function writingEnabled() {
  return process.env.NOTION_WRITE_ENABLED === "true";
}
function client() {
  // A creation POST must never be retried automatically after an ambiguous response.
  return new Client({
    auth: process.env.NOTION_WRITE_TOKEN || process.env.NOTION_TOKEN,
    notionVersion: NOTION_VERSION,
    retry: false,
    timeoutMs: 20000,
    logLevel: LogLevel.ERROR,
    logger() {},
  });
}
export type RecordSchema = RecordOptions & {
  bindings: Bindings;
  subjectIds: Record<string, string>;
};
// The Study Log schema rarely changes, so a warm worker reuses it briefly
// instead of asking Notion again on every form open and every save.
const SCHEMA_TTL = 120000;
let schemaCache: { at: number; value: Promise<RecordSchema> } | null = null;
export function clearRecordSchemaCache() {
  schemaCache = null;
}
export async function recordSchema({
  fresh = false,
}: { fresh?: boolean } = {}): Promise<RecordSchema> {
  if (!fresh && schemaCache && Date.now() - schemaCache.at < SCHEMA_TTL)
    return schemaCache.value;
  const entry = { at: Date.now(), value: loadRecordSchema() };
  schemaCache = entry;
  entry.value.catch(() => {
    if (schemaCache === entry) schemaCache = null;
  });
  return entry.value;
}
async function loadRecordSchema(): Promise<RecordSchema> {
  const source = await client().dataSources.retrieve({
    data_source_id: process.env.NOTION_DATA_SOURCE_ID || SOURCE_ID,
  });
  if (!("properties" in source))
    throw new RecordError("Study Logの項目を取得できません。", 503);
  const bindings = resolveBindings(
    source.properties as Record<string, SchemaProperty>,
    (await configuredStore().read()).bindings,
    process.env.NOTION_PROPERTY_IDS
      ? JSON.parse(process.env.NOTION_PROPERTY_IDS)
      : undefined,
  );
  const subject = Object.values(source.properties).find(
    (p) => p.id === bindings.subject,
  );
  if (!subject || subject.type !== "select")
    throw new RecordError("教科の設定を確認してください。", 503);
  const material = Object.values(source.properties).find(
    (p) => p.id === bindings.material,
  );
  return {
    hasMaterial: material?.type === "select",
    materials:
      material?.type === "select"
        ? material.select.options.map((o) => o.name)
        : [],
    enabled: writingEnabled(),
    subjects: subject.select.options.map((o) => o.name),
    subjectIds: Object.fromEntries(
      subject.select.options.map((o) => [o.name, o.id]),
    ),
    hasUnit: Boolean(bindings.unit),
    bindings,
  };
}
export async function createNotionRecord(
  input: RecordInput,
  schema: RecordSchema,
): Promise<CreatedRecord> {
  if (!schema.subjects.includes(input.subject))
    throw new RecordError("Notionに存在する教科を選んでください。");
  if (input.unit && !schema.hasUnit)
    throw new RecordError(
      "Notionに単元の項目がありません。単元を空にして保存してください。",
    );
  const b = schema.bindings;
  if (input.material && !b.material)
    throw new RecordError("Notionの教材プロパティを確認してください。", 503);
  const page = await client().pages.create({
    parent: {
      type: "data_source_id",
      data_source_id: process.env.NOTION_DATA_SOURCE_ID || SOURCE_ID,
    },
    properties: {
      ...(b.material && input.material
        ? { [b.material]: { select: { name: input.material } } }
        : {}),
      [b.title]: { title: [{ text: { content: input.title } }] },
      [b.subject]: { select: { id: schema.subjectIds[input.subject] } },
      [b.date]: { date: { start: input.endedAt } },
      [b.duration]: { number: input.durationMinutes },
      ...(b.unit
        ? {
            [b.unit]: {
              rich_text: input.unit ? [{ text: { content: input.unit } }] : [],
            },
          }
        : {}),
    },
  });
  if (!("url" in page))
    throw new RecordError(
      "保存結果を確認できませんでした。Notionを確認してください。",
      409,
      undefined,
      true,
    );
  return { id: page.id, notionUrl: page.url };
}

const samePage = (a: string, b: string) =>
  a.replaceAll("-", "").toLowerCase() === b.replaceAll("-", "").toLowerCase();

// Changes one existing Study Log page, and only the given fields of it.
export async function updateNotionRecord(
  { id, updatedAt, changes }: RecordEdit,
  schema: RecordSchema,
): Promise<{ updatedAt: string }> {
  const b = schema.bindings;
  const notion = client();
  const page = await notion.pages.retrieve({ page_id: id });
  if (
    !("last_edited_time" in page) ||
    page.parent.type !== "data_source_id" ||
    !samePage(
      page.parent.data_source_id,
      process.env.NOTION_DATA_SOURCE_ID || SOURCE_ID,
    )
  )
    throw new RecordError("Study Logの記録ではないため、変更できません。", 403);
  if (page.in_trash)
    throw new RecordError("この記録はNotionで削除されています。", 409);
  if (Date.parse(page.last_edited_time) !== Date.parse(updatedAt))
    throw new RecordError(
      "Notionで先に変更されています。更新してからもう一度直してください。",
      409,
    );
  const text = (content: string) => (content ? [{ text: { content } }] : []);
  const saved = await notion.pages.update({
    page_id: id,
    properties: {
      ...(changes.title !== undefined
        ? { [b.title]: { title: text(changes.title) } }
        : {}),
      ...(changes.subject !== undefined
        ? {
            [b.subject]: { select: { id: schema.subjectIds[changes.subject] } },
          }
        : {}),
      ...(changes.endedAt !== undefined
        ? { [b.date]: { date: { start: changes.endedAt } } }
        : {}),
      ...(changes.durationMinutes !== undefined
        ? { [b.duration]: { number: changes.durationMinutes } }
        : {}),
      ...(changes.material !== undefined && b.material
        ? {
            [b.material]: {
              select: changes.material ? { name: changes.material } : null,
            },
          }
        : {}),
      ...(changes.unit !== undefined && b.unit
        ? { [b.unit]: { rich_text: text(changes.unit) } }
        : {}),
    },
  });
  return {
    updatedAt:
      "last_edited_time" in saved
        ? saved.last_edited_time
        : new Date().toISOString(),
  };
}
