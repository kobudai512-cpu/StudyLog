import { aggregate, monday, type StudyRecord, type Range } from "./study";
import { monthRange } from "./study-features";

// One month of records as a field of flowers. Each row is a week, each flower
// a day, each petal a quarter of an hour in its subject's color, and each leaf
// one record.
export const PETAL_MINUTES = 15;

export type PosterSubject = { name: string; color: string; minutes: number };
export type PosterDay = {
  date: string;
  day: number;
  // 0 is Monday.
  weekday: number;
  future: boolean;
  recorded: boolean;
  minutes: number;
  records: number;
  // Largest first; petals add up to the day's petal count.
  subjects: { name: string; color: string; petals: number }[];
};
export type Poster = {
  month: string;
  weeks: PosterDay[][];
  total: number;
  recordedDays: number;
  subjects: PosterSubject[];
};

// Splits the petals between subjects by largest remainder, so a day's petals
// always add up to its total and never to the sum of rounded parts.
export function splitPetals(minutes: number[]) {
  const total = minutes.reduce((sum, m) => sum + m, 0);
  if (total <= 0) return minutes.map(() => 0);
  const count = Math.max(1, Math.round(total / PETAL_MINUTES));
  const exact = minutes.map((m) => (m / total) * count);
  const petals = exact.map(Math.floor);
  const order = exact
    .map((value, i) => ({ i, rest: value - petals[i] }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  const left = count - petals.reduce((sum, p) => sum + p, 0);
  for (let i = 0; i < left; i++) petals[order[i].i]++;
  return petals;
}

export function monthPoster(
  records: StudyRecord[],
  month: string,
  today: string,
): Poster {
  const range: Range = monthRange(month);
  const summary = aggregate(records, range);
  const counts = new Map<string, number>();
  for (const r of summary.records)
    counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
  const weeks = new Map<string, PosterDay[]>();
  for (const d of summary.daily) {
    const minutesOf = d as unknown as Record<string, number>;
    const subjects = summary.breakdown
      .map((s) => ({ ...s, minutes: minutesOf[s.name] }))
      .filter((s) => s.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes);
    const petals = splitPetals(subjects.map((s) => s.minutes));
    const start = monday(d.date);
    const week = weeks.get(start) ?? [];
    week.push({
      date: d.date,
      day: Number(d.date.slice(8)),
      weekday: (new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7,
      future: d.date > today,
      recorded: d.recorded,
      minutes: d.total,
      records: counts.get(d.date) ?? 0,
      subjects: subjects
        .map((s, i) => ({ name: s.name, color: s.color, petals: petals[i] }))
        .filter((s) => s.petals > 0),
    });
    weeks.set(start, week);
  }
  return {
    month,
    weeks: [...weeks.values()],
    total: summary.total,
    recordedDays: summary.recordedDays,
    subjects: summary.breakdown
      .filter((s) => s.minutes > 0)
      .map(({ name, color, minutes }) => ({ name, color, minutes })),
  };
}
