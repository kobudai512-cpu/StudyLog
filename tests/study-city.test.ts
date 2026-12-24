import { describe, expect, it } from "vitest";
import { cityBuildings, cityLots, windowCount } from "@/lib/study-city";
import type { StudyRecord } from "@/lib/study";

const record = (over: Partial<StudyRecord>): StudyRecord => ({
  id: "one",
  date: "2026-12-01",
  title: "学習",
  subject: "数学",
  durationMinutes: 60,
  updatedAt: "2026-12-01T10:00:00Z",
  notionUrl: "",
  ...over,
});
const today = "2026-12-24";

describe("夜の街", () => {
  it("10分で窓1つ、短い記録でも1つは灯る", () => {
    expect([0, 1, 10, 25, 60].map(windowCount)).toEqual([0, 1, 1, 3, 6]);
  });
  it("勉強した日ごとに1棟、古い順、未来の記録と0分は建てない", () => {
    const city = cityBuildings(
      [
        record({ id: "b", date: "2026-12-05", subject: "英語" }),
        record({ id: "a" }),
        record({ id: "a2", subject: "英語", durationMinutes: 90 }),
        record({ id: "zero", date: "2026-12-06", durationMinutes: 0 }),
        record({ id: "future", date: "2026-12-25" }),
      ],
      today,
    );
    expect(city.map((b) => b.date)).toEqual(["2026-12-01", "2026-12-05"]);
    expect(city[0]).toMatchObject({
      minutes: 150,
      subjects: [
        { name: "英語", minutes: 90 },
        { name: "数学", minutes: 60 },
      ],
    });
    expect(city[0].windows).toHaveLength(15);
    expect(city[1].totalMinutes).toBe(210);
  });
  it("0時をまたぐ記録は2日に分かれる", () => {
    const city = cityBuildings(
      [record({ date: "2026-12-02", endedAt: "2026-12-02T00:20:00+09:00" })],
      today,
    );
    expect(city.map((b) => [b.date, b.minutes])).toEqual([
      ["2026-12-01", 40],
      ["2026-12-02", 20],
    ]);
  });
  it("絞り込みでは窓が暗くなるだけで、建物の大きさは変わらない", () => {
    const records = [record({}), record({ id: "e", subject: "英語" })];
    const [all] = cityBuildings(records, today);
    const [math] = cityBuildings(records, today, (r) => r.subject === "数学");
    expect(math.windows).toHaveLength(all.windows.length);
    expect(math.windows.filter((w) => w.lit)).toHaveLength(6);
  });
  it("合計が100時間を超えた日に塔が立つ", () => {
    const records = Array.from({ length: 11 }, (_, i) =>
      record({
        id: String(i),
        date: `2026-12-${String(i + 1).padStart(2, "0")}`,
        durationMinutes: 660,
      }),
    );
    expect(cityBuildings(records, today).map((b) => b.spire)).toEqual([
      ...Array(9).fill(false),
      true,
      false,
    ]);
  });
  it("日が増えても、すでに建った場所は動かない", () => {
    const small = cityLots(50);
    const large = cityLots(500);
    expect(large.lots).toHaveLength(500);
    expect(large.lots.slice(0, 50)).toEqual(small.lots);
    expect(new Set(large.lots.map((l) => `${l.x},${l.y}`)).size).toBe(500);
  });
});
