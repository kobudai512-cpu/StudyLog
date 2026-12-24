export type StudyRecord = {
  id: string;
  date: string;
  subject: string;
  material?: string;
  unit?: string;
  memo?: string;
  title: string;
  durationMinutes: number;
  notionUrl: string;
  updatedAt: string;
  startedAt?: string;
  endedAt?: string;
  recordedDurationMinutes?: number;
};
export type WeeklyStudyGoal = {
  id: string;
  weekStart: string;
  targetMinutes: number | null;
  notionUrl: string;
  memo?: string;
};
export type DataIssue = { id: string; reason: string; weekStart?: string };
export type Snapshot = {
  records: StudyRecord[];
  issues: DataIssue[];
  duplicates: number;
  syncedAt: string;
  goals?: WeeklyStudyGoal[];
  goalIssues?: DataIssue[];
  goalError?: string;
};
export type StudyResponse = Snapshot & {
  mode: "demo" | "live";
  stale: boolean;
  error?: string;
  // The server is fetching newer data from Notion after this response.
  refreshing?: boolean;
};
export type Period = "today" | "week" | "month" | "custom";
export type Range = { start: string; end: string };

// Soft pastels that sit on the night background next to the lamp-yellow accent.
export const SUBJECT_COLORS: Record<string, string> = {
  数学: "#8fb3e6",
  英語: "#b9a2e6",
  現代文: "#ee9bab",
  古文: "#f0b8d8",
  漢文: "#9fd6e2",
  化学: "#7fd0b4",
  物理: "#eeb685",
  世界史: "#d8aa9c",
  地理: "#cfc583",
  その他: "#9ba7c0",
  未分類: "#7c879f",
};
export function subjectColor(subject: string) {
  if (SUBJECT_COLORS[subject]) return SUBJECT_COLORS[subject];
  let hash = 0;
  for (const c of subject) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 55% 74%)`;
}
// Building an Intl formatter is far slower than using one, and this runs for
// every record on every chart, so one instance is shared.
const TOKYO_DATE = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function tokyoDate(value: Date | string = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return TOKYO_DATE.format(date);
}
export function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}
export function studyDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return validDate(value) ? value : null;
  if (
    !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !validDate(value.slice(0, 10)) ||
    !Number.isFinite(Date.parse(value))
  )
    return null;
  return tokyoDate(value);
}
export function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function monday(date: string) {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}
export function daysInRange(range: Range) {
  if (
    !validDate(range.start) ||
    !validDate(range.end) ||
    range.end < range.start
  )
    throw new Error("Check the start and end dates.");
  const count =
    Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86400000) +
    1;
  if (count > 366) throw new Error("Choose a period of 366 days or less.");
  return Array.from({ length: count }, (_, i) => addDays(range.start, i));
}
export function periodRange(
  period: Period,
  today: string,
  custom?: Range,
): Range {
  if (period === "custom") {
    if (!custom) throw new Error("Choose a period.");
    daysInRange(custom);
    return custom;
  }
  return {
    start:
      period === "today"
        ? today
        : period === "week"
          ? monday(today)
          : `${today.slice(0, 7)}-01`,
    end: today,
  };
}
export const minutesLabel = (n: number) =>
  `${Math.floor(n / 60)}h ${Number((n % 60).toFixed(1))}m`;
const RANGE_LABEL = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
// "21–24 Dec 2026", or one date when the range is a single day.
export const rangeLabel = ({ start, end }: Range) =>
  start && end
    ? RANGE_LABEL.formatRange(
        new Date(`${start}T00:00:00Z`),
        new Date(`${end}T00:00:00Z`),
      )
    : "";
export function uniqueRecords(records: StudyRecord[]) {
  const map = new Map<string, StudyRecord>();
  for (const r of records)
    if (!map.has(r.id) || r.updatedAt > map.get(r.id)!.updatedAt)
      map.set(r.id, r);
  return [...map.values()];
}
// The Notion date's timestamp is the completion time, never the creation time.
export function estimatedInterval(record: StudyRecord) {
  const value = record.endedAt;
  if (
    !value?.includes("T") ||
    !studyDate(value) ||
    !Number.isFinite(record.durationMinutes) ||
    record.durationMinutes < 0
  )
    return null;
  const end = Date.parse(value);
  const start = end - record.durationMinutes * 60000;
  if (!Number.isFinite(start) || !Number.isFinite(new Date(start).getTime()))
    return null;
  return { start, end };
}
// Only the Tokyo days the interval touches are visited, not the whole range.
export function recordDays(record: StudyRecord, range: Range) {
  const interval = estimatedInterval(record);
  if (!interval || record.durationMinutes === 0)
    return record.date >= range.start && record.date <= range.end
      ? [{ date: record.date, minutes: interval ? 0 : record.durationMinutes }]
      : [];
  const first = tokyoDate(new Date(interval.start));
  const last = tokyoDate(new Date(interval.end));
  const days: { date: string; minutes: number }[] = [];
  for (
    let date = first < range.start ? range.start : first;
    date <= last && date <= range.end;
    date = addDays(date, 1)
  ) {
    const left = Date.parse(`${date}T00:00:00+09:00`);
    const minutes =
      Math.max(
        0,
        Math.min(interval.end, left + 86400000) -
          Math.max(interval.start, left),
      ) / 60000;
    if (minutes > 0) days.push({ date, minutes });
  }
  return days;
}
export function aggregate(
  records: StudyRecord[],
  range: Range,
  subject = "all",
) {
  const days = daysInRange(range);
  const filtered: StudyRecord[] = [];
  const portions: { date: string; minutes: number; record: StudyRecord }[] = [];
  const recordMinutes = new Map<StudyRecord, number>();
  for (const r of uniqueRecords(records)) {
    if (
      !validDate(r.date) ||
      !Number.isFinite(r.durationMinutes) ||
      r.durationMinutes < 0 ||
      (subject !== "all" && r.subject !== subject)
    )
      continue;
    const parts = recordDays(r, range);
    if (parts.length === 0) continue;
    filtered.push(r);
    let sum = 0;
    for (const d of parts) {
      portions.push({ ...d, record: r });
      sum += d.minutes;
    }
    recordMinutes.set(r, sum);
  }
  const subjects = [...new Set(filtered.map((r) => r.subject))].sort();
  // Sums are kept in portion order so the totals match to the last digit.
  let total = 0;
  const byDate = new Map<
    string,
    { total: number; count: number; subjects: Map<string, number> }
  >();
  const bySubject = new Map<string, number>();
  for (const p of portions) {
    total += p.minutes;
    const day = byDate.get(p.date) ?? {
      total: 0,
      count: 0,
      subjects: new Map<string, number>(),
    };
    day.total += p.minutes;
    day.count++;
    day.subjects.set(
      p.record.subject,
      (day.subjects.get(p.record.subject) ?? 0) + p.minutes,
    );
    byDate.set(p.date, day);
    bySubject.set(
      p.record.subject,
      (bySubject.get(p.record.subject) ?? 0) + p.minutes,
    );
  }
  const daily = days.map((date) => {
    const entry = byDate.get(date);
    return {
      date,
      label: `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`,
      recorded: Boolean(entry?.count),
      total: entry?.total ?? 0,
      ...Object.fromEntries(
        subjects.map((s) => [s, entry?.subjects.get(s) ?? 0]),
      ),
    };
  });
  const breakdown = subjects
    .map((name) => {
      const minutes = bySubject.get(name) ?? 0;
      return {
        name,
        minutes,
        share: total === 0 ? 0 : (minutes / total) * 100,
        color: subjectColor(name),
      };
    })
    .sort((a, b) => b.minutes - a.minutes);
  const weekly = new Map<
    string,
    { date: string; minutes: number; recorded: boolean }
  >();
  for (const d of daily) {
    const key = monday(d.date);
    const week = weekly.get(key) ?? { date: key, minutes: 0, recorded: false };
    week.minutes += d.total;
    week.recorded ||= d.recorded;
    weekly.set(key, week);
  }
  return {
    total,
    recordedDays: daily.filter((d) => d.recorded).length,
    calendarDays: days.length,
    daily,
    breakdown,
    weekly: [...weekly.values()],
    records: filtered
      .map((r) => {
        const minutes = recordMinutes.get(r) ?? 0;
        return minutes === r.durationMinutes
          ? r
          : {
              ...r,
              durationMinutes: minutes,
              recordedDurationMinutes: r.durationMinutes,
            };
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.updatedAt.localeCompare(a.updatedAt),
      ),
  };
}
export function weekComparison(
  records: StudyRecord[],
  today: string,
  subject = "all",
) {
  const range = periodRange("week", today);
  const previous = { start: addDays(range.start, -7), end: addDays(today, -7) };
  const current = aggregate(records, range, subject);
  const prior = aggregate(records, previous, subject);
  return {
    current,
    previous,
    priorTotal: prior.total,
    difference: current.total - prior.total,
    percent:
      prior.total === 0
        ? null
        : ((current.total - prior.total) / prior.total) * 100,
  };
}

// Newest day first; within a day the latest first, records without a time last.
export function recordsByDay(records: StudyRecord[]) {
  const days = new Map<string, StudyRecord[]>();
  for (const r of records) {
    const day = days.get(r.date);
    if (day) day.push(r);
    else days.set(r.date, [r]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({
      date,
      minutes: list.reduce((sum, r) => sum + r.durationMinutes, 0),
      records: list.sort(
        (a, b) =>
          (Date.parse(b.endedAt ?? "") || 0) -
          (Date.parse(a.endedAt ?? "") || 0),
      ),
    }));
}
