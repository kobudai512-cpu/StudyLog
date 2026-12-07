import { describe, expect, it, vi } from "vitest";
import {
  newOutboxItem,
  parseOutbox,
  reconcile,
  sendOutboxItem,
  visibleRecords,
} from "@/lib/record-outbox";

const input = {
  title: "物理の問題",
  subject: "物理",
  endedAt: "2026-12-06T21:30:00+09:00",
  durationMinutes: 45,
  unit: "",
};
const reply = (status: number, body: unknown, headers: HeadersInit = {}) =>
  vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers }),
    ) as unknown as typeof fetch;

describe("記録の送信キュー", () => {
  it("同じIdempotency-Keyで送り、成功をsavedにする", async () => {
    const item = newOutboxItem(input, "11111111-1111-4111-8111-111111111111");
    const fetchImpl = reply(201, { id: "page-1", notionUrl: "https://n/1" });
    const next = await sendOutboxItem(item, fetchImpl);
    expect(next).toMatchObject({ status: "saved", id: "page-1" });
    const [, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock
      .calls[0];
    expect(init.headers["Idempotency-Key"]).toBe(item.key);
    expect(JSON.parse(init.body)).toEqual(input);
  });
  it("通信失敗は同じキーで自動再送を待ち、上限後はfailed", async () => {
    let item = newOutboxItem(input);
    const fetchImpl = vi
      .fn()
      .mockRejectedValue(new TypeError("offline")) as unknown as typeof fetch;
    item = await sendOutboxItem(item, fetchImpl, () => 1000);
    expect(item).toMatchObject({ status: "waiting", retryAt: 3000 });
    for (let i = 0; i < 4; i++) item = await sendOutboxItem(item, fetchImpl);
    expect(item.status).toBe("failed");
  });
  it("429はRetry-Afterまで待つ", async () => {
    const next = await sendOutboxItem(
      newOutboxItem(input),
      reply(429, { error: "wait" }, { "Retry-After": "10" }),
      () => 0,
    );
    expect(next).toMatchObject({ status: "waiting", retryAt: 10000 });
  });
  it("結果不明は自動再送せず要確認にする", async () => {
    const next = await sendOutboxItem(
      newOutboxItem(input),
      reply(409, { error: "未確定", uncertain: true }),
    );
    expect(next.status).toBe("uncertain");
  });
  it("確定した拒否はfailedで入力を保持", async () => {
    const next = await sendOutboxItem(
      newOutboxItem(input),
      reply(400, { error: "教科の選択肢が変わりました。" }),
    );
    expect(next).toMatchObject({ status: "failed", input });
  });
  it("同期済みの記録は二重に数えず、キューから外す", () => {
    const saved = {
      ...newOutboxItem(input),
      status: "saved" as const,
      id: "p",
    };
    const failed = { ...newOutboxItem(input), status: "failed" as const };
    const sending = newOutboxItem(input);
    const items = [saved, failed, sending];
    expect(visibleRecords(items, new Set())).toHaveLength(2);
    expect(visibleRecords(items, new Set(["p"]))).toHaveLength(1);
    expect(reconcile(items, new Set(["p"]))).toEqual([failed, sending]);
  });
  it("壊れた保存データを無視する", () => {
    expect(parseOutbox("{")).toEqual([]);
    expect(parseOutbox('[{"key":1}]')).toEqual([]);
  });
});
