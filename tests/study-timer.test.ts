import { describe, expect, it } from "vitest";
import {
  clockLabel,
  elapsedMs,
  parseTimer,
  timerFields,
} from "@/lib/study-timer";

const start = Date.parse("2026-12-21T23:30:00+09:00");
const min = 60000;

describe("study timer", () => {
  it("keeps counting from the stored start time", () => {
    const timer = parseTimer(JSON.stringify({ startedAt: start }), start + 1);
    expect(elapsedMs(timer!, start + 90 * min)).toBe(90 * min);
  });
  it("keeps what is being studied", () => {
    const timer = { startedAt: start, subject: "数学", material: "教科書" };
    expect(parseTimer(JSON.stringify(timer), start + 1)).toEqual(timer);
    expect(
      parseTimer(JSON.stringify({ ...timer, material: 1 }), start + 1),
    ).toEqual({ startedAt: start, subject: "数学" });
  });
  it("freezes at the stop time", () => {
    const timer = { startedAt: start, stoppedAt: start + 5 * min };
    expect(elapsedMs(timer, start + 90 * min)).toBe(5 * min);
  });
  it("ignores broken or future values", () => {
    for (const raw of [
      null,
      "{",
      "{}",
      '{"startedAt":"1"}',
      JSON.stringify({ startedAt: start + min }),
      JSON.stringify({ startedAt: start - min, stoppedAt: start - 2 * min }),
    ])
      expect(parseTimer(raw, start)).toBeNull();
  });
  it("shows minutes first and hours only when needed", () => {
    expect(clockLabel(0)).toBe("00:00");
    expect(clockLabel(42 * min + 9999)).toBe("42:09");
    expect(clockLabel(62 * min + 5000)).toBe("1:02:05");
  });
  it("fills the form in Tokyo time, across midnight", () => {
    expect(timerFields(start, start + 75 * min)).toEqual({
      endedAt: "2026-12-22T00:45",
      hours: "1",
      minutes: "15",
      tooLong: false,
    });
  });
  it("counts at least one minute and leaves over 24h blank", () => {
    expect(timerFields(start, start + 1000)).toMatchObject({
      hours: "0",
      minutes: "1",
    });
    expect(timerFields(start, start + 1440 * min).tooLong).toBe(false);
    expect(timerFields(start, start + 1441 * min)).toMatchObject({
      hours: "",
      minutes: "",
      tooLong: true,
    });
  });
});
