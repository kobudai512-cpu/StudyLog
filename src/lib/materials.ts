import { aggregate, type Range, type StudyRecord } from "./study";
export type MaterialSort =
  "time-desc" | "time-asc" | "count" | "days" | "recent" | "name";
export function filterMaterial(records: StudyRecord[], selection: string) {
  return selection === "all"
    ? records
    : records.filter((r) =>
        selection === "unset"
          ? !r.material
          : `book:${r.material}` === selection,
      );
}
export function materialRanking(
  records: StudyRecord[],
  range: Range,
  subject: string,
  sort: MaterialSort,
) {
  const selected = aggregate(records, range, subject).records;
  const names = [...new Set(selected.map((r) => r.material || ""))];
  const result = names.map((name) => {
    const entries = records.filter((r) => (r.material || "") === name);
    const summary = aggregate(entries, range, subject);
    return {
      name,
      minutes: summary.total,
      count: summary.records.length,
      days: summary.recordedDays,
      lastDate: summary.daily.filter((d) => d.recorded).at(-1)?.date || "",
      share: 0,
    };
  });
  const total = result.reduce((sum, r) => sum + r.minutes, 0);
  for (const row of result) row.share = total ? (row.minutes / total) * 100 : 0;
  return result.sort(
    (a, b) =>
      (sort === "time-asc"
        ? a.minutes - b.minutes
        : sort === "count"
          ? b.count - a.count
          : sort === "days"
            ? b.days - a.days
            : sort === "recent"
              ? b.lastDate.localeCompare(a.lastDate)
              : sort === "name"
                ? 0
                : b.minutes - a.minutes) || a.name.localeCompare(b.name, "ja"),
  );
}

// Notion keeps no subject on a material, so each one goes under the subject it
// was logged with most often (the later one on a tie). Materials without a
// usable subject share the "" group at the end.
export function materialShelf(
  records: StudyRecord[],
  materials: string[],
  subjects: string[],
) {
  const uses = new Map<string, Map<string, { count: number; last: string }>>();
  const lastUsed = new Map<string, string>();
  for (const name of materials) uses.set(name, new Map());
  for (const r of records) {
    if (!r.material) continue;
    const when = r.endedAt || r.date;
    const bySubject = uses.get(r.material) ?? new Map();
    uses.set(r.material, bySubject);
    if (when > (lastUsed.get(r.material) ?? "")) lastUsed.set(r.material, when);
    // Until the choices arrive every subject counts; after that only those
    // the form can still save.
    if (r.subject === "未分類") continue;
    if (subjects.length && !subjects.includes(r.subject)) continue;
    const use = bySubject.get(r.subject) ?? { count: 0, last: "" };
    bySubject.set(r.subject, {
      count: use.count + 1,
      last: when > use.last ? when : use.last,
    });
  }
  const groups = new Map<string, string[]>();
  for (const [name, bySubject] of uses) {
    const [top] = [...bySubject].sort(
      ([, a], [, b]) => b.count - a.count || b.last.localeCompare(a.last),
    );
    const subject = top?.[0] ?? "";
    groups.set(subject, [...(groups.get(subject) ?? []), name]);
  }
  const rank = (subject: string) => {
    const i = subjects.indexOf(subject);
    return subject === "" ? Infinity : i < 0 ? subjects.length : i;
  };
  return [...groups]
    .map(([subject, names]) => ({
      subject,
      materials: names.sort(
        (a, b) =>
          (lastUsed.get(b) ?? "").localeCompare(lastUsed.get(a) ?? "") ||
          a.localeCompare(b, "ja"),
      ),
    }))
    .sort((a, b) =>
      rank(a.subject) === rank(b.subject)
        ? a.subject.localeCompare(b.subject, "ja")
        : rank(a.subject) - rank(b.subject),
    );
}
