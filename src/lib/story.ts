import { heatmapLevel } from "./study-features";
import {
  addDays,
  estimatedInterval,
  monday,
  recordDays,
  subjectColor,
  tokyoDate,
  uniqueRecords,
  validDate,
  type StudyRecord,
  type WeeklyStudyGoal,
} from "./study";

// The one day (Asia/Tokyo) the story exists. The owner asked to forget about
// it until then, so nothing in the app may hint at it on any other day.
export const STORY_DAY = "2028-02-24";
export function isStoryDay(now = new Date()) {
  return tokyoDate(now) === STORY_DAY;
}

const HOUR = 3600000;
const TOKYO_OFFSET = 9 * HOUR;
const add = <K>(map: Map<K, number>, key: K, minutes: number) =>
  map.set(key, (map.get(key) ?? 0) + minutes);
const ranked = (map: Map<string, number>) =>
  [...map]
    .map(([name, minutes]) => ({ name, minutes }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
const largest = <T extends { minutes: number }>(list: T[]) =>
  list.reduce((best, item) => (item.minutes > best.minutes ? item : best));

export const DAY_PARTS = [
  { name: "morning", from: 4, to: 10 },
  { name: "daytime", from: 10, to: 17 },
  { name: "evening", from: 17, to: 22 },
  { name: "night", from: 22, to: 28 },
] as const;

// Every record from the first one to today. Unlike aggregate() there is no
// 366-day limit, and one pass over the records feeds every slide.
export function buildStory(
  input: StudyRecord[],
  goals: WeeklyStudyGoal[],
  today: string,
) {
  const records = uniqueRecords(input)
    .filter(
      (r) =>
        validDate(r.date) &&
        r.date <= today &&
        Number.isFinite(r.durationMinutes) &&
        r.durationMinutes > 0,
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.endedAt ?? "").localeCompare(b.endedAt ?? ""),
    );
  const byDay = new Map<string, number>();
  const byMaterial = new Map<string, number>();
  const bySubject = new Map<
    string,
    {
      minutes: number;
      sessions: number;
      first: string;
      days: Set<string>;
      materials: Map<string, number>;
    }
  >();
  const hours = Array.from({ length: 24 }, () => 0);
  let total = 0;
  for (const r of records) {
    const subject = bySubject.get(r.subject) ?? {
      minutes: 0,
      sessions: 0,
      first: r.date,
      days: new Set<string>(),
      materials: new Map<string, number>(),
    };
    bySubject.set(r.subject, subject);
    subject.sessions++;
    let minutes = 0;
    for (const day of recordDays(r, { start: "2000-01-01", end: today })) {
      minutes += day.minutes;
      add(byDay, day.date, day.minutes);
      subject.days.add(day.date);
    }
    total += minutes;
    subject.minutes += minutes;
    if (r.material) {
      add(byMaterial, r.material, minutes);
      add(subject.materials, r.material, minutes);
    }
    const interval = estimatedInterval(r);
    if (interval)
      for (let at = interval.start; at < interval.end;) {
        const next = Math.min(interval.end, (Math.floor(at / HOUR) + 1) * HOUR);
        hours[new Date(at + TOKYO_OFFSET).getUTCHours()] += (next - at) / 60000;
        at = next;
      }
  }
  if (total <= 0) return null;

  const first = [...byDay.keys()].sort()[0];
  const days: { date: string; minutes: number; level: number }[] = [];
  const weeks = new Map<string, number>();
  const months = new Map<string, number>();
  const weekdays = Array.from({ length: 7 }, () => 0);
  let run = 0;
  let streak = { days: 0, start: first, end: first };
  for (let date = first; date <= today; date = addDays(date, 1)) {
    const minutes = byDay.get(date) ?? 0;
    days.push({ date, minutes, level: heatmapLevel(minutes) });
    add(weeks, monday(date), minutes);
    add(months, date.slice(0, 7), minutes);
    weekdays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7] += minutes;
    run = minutes > 0 ? run + 1 : 0;
    if (run > streak.days)
      streak = { days: run, start: addDays(date, 1 - run), end: date };
  }

  const weekList = [...weeks].map(([date, minutes]) => ({ date, minutes }));
  const monthList = [...months].map(([month, minutes]) => ({ month, minutes }));
  const targets = new Map<string, number>();
  for (const goal of goals)
    if (goal.targetMinutes)
      targets.set(
        goal.weekStart,
        Math.max(targets.get(goal.weekStart) ?? 0, goal.targetMinutes),
      );
  const hoursTotal = hours.reduce((sum, m) => sum + m, 0);
  const dayParts = DAY_PARTS.map((part) => ({
    name: part.name,
    minutes: hours.reduce(
      (sum, m, h) =>
        (h >= part.from && h < part.to) || h + 24 < part.to ? sum + m : sum,
      0,
    ),
  }));

  // Ordinary moments spread evenly over the whole time, oldest first.
  const titled = records.filter((r) => r.title.trim());
  const count = Math.min(6, titled.length);
  const moments = Array.from(
    { length: count },
    (_, i) =>
      titled[
        count === 1 ? 0 : Math.round((i * (titled.length - 1)) / (count - 1))
      ],
  );

  return {
    first: records[0],
    firstDate: first,
    today,
    total,
    sessions: records.length,
    days,
    studiedDays: days.filter((d) => d.minutes > 0).length,
    streak,
    subjects: [...bySubject]
      .map(([name, s]) => ({
        name,
        color: subjectColor(name),
        minutes: s.minutes,
        sessions: s.sessions,
        first: s.first,
        days: s.days.size,
        material: ranked(s.materials)[0],
      }))
      .sort((a, b) => b.minutes - a.minutes),
    materials: ranked(byMaterial),
    hours: hoursTotal > 0 ? hours : null,
    dayPart: largest(dayParts),
    weekdays,
    months: monthList,
    bestMonth: largest(monthList),
    bestDay: largest(days),
    firstWeek: weekList[0],
    bestWeek: largest(weekList),
    longest: records.reduce((best, r) =>
      r.durationMinutes > best.durationMinutes ? r : best,
    ),
    goalsMet: weekList.filter(
      (w) => targets.has(w.date) && w.minutes >= targets.get(w.date)!,
    ).length,
    moments,
  };
}
export type StoryData = NonNullable<ReturnType<typeof buildStory>>;
