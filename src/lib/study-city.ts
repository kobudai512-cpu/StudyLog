import {
  recordDays,
  uniqueRecords,
  validDate,
  type StudyRecord,
} from "./study";

// Study city: every day with study is one building, and every ten minutes is
// one lit window in the subject's color. Buildings fill lots from the center
// outward in date order, so the city keeps growing and never starts over.
export const WINDOW_MINUTES = 10;
export const SPIRE_MINUTES = 100 * 60;

export type CityWindow = { subject: string; lit: boolean };
export type CityBuilding = {
  date: string;
  minutes: number;
  // All study time up to and including this day.
  totalMinutes: number;
  subjects: { name: string; minutes: number }[];
  windows: CityWindow[];
  // The day the total passed another 100 hours.
  spire: boolean;
};
export type CityLot = { x: number; y: number };

export function windowCount(minutes: number) {
  return minutes > 0 ? Math.max(1, Math.round(minutes / WINDOW_MINUTES)) : 0;
}

// `isLit` follows the page filters: other windows stay but go dark, so the
// buildings keep their place and height.
export function cityBuildings(
  records: StudyRecord[],
  today: string,
  isLit: (record: StudyRecord) => boolean = () => true,
): CityBuilding[] {
  const days = new Map<
    string,
    Map<string, { minutes: number; on: number; off: number }>
  >();
  for (const record of uniqueRecords(records)) {
    if (
      !validDate(record.date) ||
      !Number.isFinite(record.durationMinutes) ||
      record.durationMinutes <= 0
    )
      continue;
    const lit = isLit(record);
    for (const part of recordDays(record, {
      start: "0000-01-01",
      end: today,
    })) {
      let day = days.get(part.date);
      if (!day) days.set(part.date, (day = new Map()));
      let entry = day.get(record.subject);
      if (!entry)
        day.set(record.subject, (entry = { minutes: 0, on: 0, off: 0 }));
      entry.minutes += part.minutes;
      entry[lit ? "on" : "off"] += windowCount(part.minutes);
    }
  }
  let totalMinutes = 0;
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bySubject]) => {
      const subjects = [...bySubject]
        .map(([name, entry]) => ({ name, ...entry }))
        .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
      const minutes = subjects.reduce((sum, s) => sum + s.minutes, 0);
      const before = totalMinutes;
      totalMinutes += minutes;
      return {
        date,
        minutes,
        totalMinutes,
        subjects: subjects.map(({ name, minutes }) => ({ name, minutes })),
        windows: subjects.flatMap(({ name, on, off }) => [
          ...Array.from({ length: on }, () => ({ subject: name, lit: true })),
          ...Array.from({ length: off }, () => ({ subject: name, lit: false })),
        ]),
        spire:
          Math.floor(totalMinutes / SPIRE_MINUTES) >
          Math.floor(before / SPIRE_MINUTES),
      };
    });
}

// A fixed pseudo-random number in [0, 1), so the city looks the same on every
// visit and on every device.
export function cityNoise(a: number, b: number, salt = 0) {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The first `count` building lots from the center outward, the parks left
// between them, and empty land around the edge for the city to grow into.
export function cityLots(count: number, margin = 2) {
  const radius = Math.ceil(Math.sqrt((count * 1.3) / Math.PI)) + margin + 1;
  const cells: (CityLot & { d: number; angle: number })[] = [];
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++)
      cells.push({ x, y, d: x * x + y * y, angle: Math.atan2(y, x) });
  cells.sort((a, b) => a.d - b.d || a.angle - b.angle);
  const lots: CityLot[] = [];
  const parks: CityLot[] = [];
  const land: CityLot[] = [];
  let edge = 0;
  for (const { x, y, d } of cells) {
    const park = d > 0 && cityNoise(x, y, 7) < 0.12;
    if (lots.length < count) {
      (park ? parks : lots).push({ x, y });
      edge = Math.sqrt(d);
    } else if (Math.sqrt(d) <= edge + margin) land.push({ x, y });
  }
  return { lots, parks, land, edge };
}
