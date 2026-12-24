import { describe, expect, it } from "vitest";
import { buildStory, isStoryDay, STORY_DAY } from "@/lib/story";
import { addDays, type StudyRecord } from "@/lib/study";

const record = (over: Partial<StudyRecord> & { id: string }): StudyRecord => ({
  date: "2028-02-01",
  subject: "数学",
  title: "演習",
  durationMinutes: 60,
  notionUrl: "",
  updatedAt: "2028-02-01T00:00:00Z",
  ...over,
});

describe("表示する日", () => {
  it("日本時間の2028年2月24日の0時から24時までだけ", () => {
    expect(isStoryDay(new Date("2028-02-23T23:59:59+09:00"))).toBe(false);
    expect(isStoryDay(new Date("2028-02-24T00:00:00+09:00"))).toBe(true);
    expect(isStoryDay(new Date("2028-02-24T23:59:59+09:00"))).toBe(true);
    expect(isStoryDay(new Date("2028-02-25T00:00:00+09:00"))).toBe(false);
    expect(isStoryDay(new Date("2027-02-24T12:00:00+09:00"))).toBe(false);
  });
});

describe("集計", () => {
  it("記録がなければ作らない", () => {
    expect(buildStory([], [], STORY_DAY)).toBeNull();
    expect(
      buildStory([record({ id: "a", durationMinutes: 0 })], [], STORY_DAY),
    ).toBeNull();
  });

  it("366日を超える全期間を数え、不正な記録と未来の記録は除く", () => {
    const list = Array.from({ length: 480 }, (_, i) =>
      record({ id: `r${i}`, date: addDays(STORY_DAY, -i) }),
    );
    const story = buildStory(
      [
        ...list,
        record({ id: "bad", date: "2028-02-31" }),
        record({ id: "nan", durationMinutes: NaN }),
        record({ id: "future", date: "2028-02-25" }),
      ],
      [],
      STORY_DAY,
    )!;
    expect(story.total).toBe(480 * 60);
    expect(story.studiedDays).toBe(480);
    expect(story.streak.days).toBe(480);
    expect(story.firstDate).toBe(addDays(STORY_DAY, -479));
    expect(story.months.reduce((sum, m) => sum + m.minutes, 0)).toBe(480 * 60);
  });

  it("日付をまたぐ記録を日と時間帯に分ける", () => {
    const story = buildStory(
      [
        record({
          id: "night",
          date: "2028-02-02",
          durationMinutes: 90,
          endedAt: "2028-02-02T00:30:00+09:00",
        }),
      ],
      [],
      "2028-02-02",
    )!;
    expect(story.days.map((d) => d.minutes)).toEqual([60, 30]);
    expect(story.hours![23]).toBe(60);
    expect(story.hours![0]).toBe(30);
    expect(story.dayPart).toEqual({ name: "night", minutes: 90 });
  });

  it("連続日数・科目・教材・週目標", () => {
    const story = buildStory(
      [
        record({ id: "1", date: "2028-02-07", material: "青" }),
        record({ id: "2", date: "2028-02-08", subject: "英語" }),
        record({ id: "3", date: "2028-02-10", durationMinutes: 200 }),
      ],
      [
        {
          id: "g",
          weekStart: "2028-02-07",
          targetMinutes: 300,
          notionUrl: "",
        },
        {
          id: "h",
          weekStart: "2028-02-14",
          targetMinutes: 300,
          notionUrl: "",
        },
      ],
      STORY_DAY,
    )!;
    expect(story.streak).toEqual({
      days: 2,
      start: "2028-02-07",
      end: "2028-02-08",
    });
    expect(story.subjects.map((s) => [s.name, s.minutes])).toEqual([
      ["数学", 260],
      ["英語", 60],
    ]);
    expect(story.materials).toEqual([{ name: "青", minutes: 60 }]);
    expect(story.goalsMet).toBe(1);
    expect(story.bestDay.date).toBe("2028-02-10");
    expect(story.longest.id).toBe("3");
  });
});
