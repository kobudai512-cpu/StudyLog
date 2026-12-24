import { describe, expect, it } from "vitest";
import { monthPoster, splitPetals } from "../src/lib/poster";
import { petalRings } from "../src/lib/poster-draw";
import type { StudyRecord } from "../src/lib/study";

const record = (
  id: string,
  date: string,
  subject: string,
  durationMinutes: number,
): StudyRecord => ({
  id,
  date,
  subject,
  durationMinutes,
  title: "",
  notionUrl: "",
  updatedAt: "2026-12-01T00:00:00Z",
});

describe("月のポスター", () => {
  it("花びらは15分に1枚で、科目に分けても合計が変わらない", () => {
    expect(splitPetals([60])).toEqual([4]);
    expect(splitPetals([50, 50, 50])).toEqual([4, 3, 3]);
    expect(splitPetals([3])).toEqual([1]);
    expect(splitPetals([0, 0])).toEqual([0, 0]);
    expect(splitPetals([])).toEqual([]);
  });
  it("どの枚数でも全部の花びらを描く", () => {
    for (let n = 1; n <= 96; n++)
      expect(petalRings(n).reduce((a, b) => a + b, 0)).toBe(n);
  });
  it("月曜始まりの週に並べ、その月の記録だけを数える", () => {
    const poster = monthPoster(
      [
        record("a", "2026-12-01", "数学", 90),
        record("b", "2026-12-01", "英語", 30),
        record("c", "2026-11-30", "数学", 600),
      ],
      "2026-12",
      "2026-12-24",
    );
    expect(poster.weeks.map((w) => w.length)).toEqual([6, 7, 7, 7, 4]);
    expect(poster.total).toBe(120);
    expect(poster.recordedDays).toBe(1);
    expect(poster.weeks[0][0]).toMatchObject({
      day: 1,
      weekday: 1,
      records: 2,
      subjects: [
        { name: "数学", petals: 6 },
        { name: "英語", petals: 2 },
      ],
    });
    expect(poster.weeks[3][3]).toMatchObject({ day: 24, future: false });
    expect(poster.weeks[3][4]).toMatchObject({ day: 25, future: true });
  });
});
