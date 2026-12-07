"use client";
import { ExternalLink, RotateCw, X } from "lucide-react";
import { minutesLabel } from "@/lib/study";
import { STUDY_LOG_URL } from "@/lib/study-features";
import type { OutboxItem } from "@/lib/record-outbox";
import { dismissRecord, retryRecord } from "./use-record-outbox";

const LABEL: Record<OutboxItem["status"], string> = {
  sending: "保存中",
  waiting: "保存待ち",
  saved: "保存済み",
  failed: "未保存",
  uncertain: "要確認",
};

// One quiet line per record that is not yet settled in Notion.
export default function RecordOutbox({ items }: { items: OutboxItem[] }) {
  if (!items.length) return null;
  return (
    <ul
      className="record-outbox"
      aria-live="polite"
      aria-label="記録の保存状況"
    >
      {items.map((item) => (
        <li key={item.key} data-status={item.status}>
          <span className="outbox-state">
            {(item.status === "sending" || item.status === "waiting") && (
              <span className="outbox-spinner" aria-hidden />
            )}
            {LABEL[item.status]}
          </span>
          <span className="outbox-title">
            {item.input.title} · {minutesLabel(item.input.durationMinutes)}
          </span>
          {(item.status === "failed" || item.status === "uncertain") &&
            item.error && <span className="outbox-error">{item.error}</span>}
          <span className="outbox-actions">
            {item.status === "saved" && item.notionUrl && (
              <a href={item.notionUrl} target="_blank" rel="noreferrer">
                Notion <ExternalLink size={12} />
              </a>
            )}
            {item.status === "failed" && (
              <button type="button" onClick={() => retryRecord(item.key)}>
                <RotateCw size={12} /> 再送
              </button>
            )}
            {item.status === "uncertain" && (
              <a href={STUDY_LOG_URL} target="_blank" rel="noreferrer">
                Notionで確認 <ExternalLink size={12} />
              </a>
            )}
            {(item.status === "failed" ||
              item.status === "uncertain" ||
              item.status === "saved") && (
              <button
                type="button"
                aria-label={
                  item.status === "failed"
                    ? `「${item.input.title}」を破棄`
                    : "閉じる"
                }
                onClick={() => {
                  if (
                    item.status !== "failed" ||
                    window.confirm(
                      "この記録はNotionに保存されていません。破棄しますか？",
                    )
                  )
                    dismissRecord(item.key);
                }}
              >
                <X size={12} />
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
