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

// Notion keeps no subject on a material, so each one goes under every subject
// it was logged with: general ones like test prep belong to several. Materials
// without a usable subject share the "" group at the end.
export function materialShelf(
  records: StudyRecord[],
  materials: string[],
  subjects: string[],
) {
  // subject -> material -> when it was last logged with that subject
  const groups = new Map<string, Map<string, string>>();
  const placed = new Set<string>();
  const put = (subject: string, name: string, when: string) => {
    const group = groups.get(subject) ?? new Map<string, string>();
    groups.set(subject, group);
    if (when >= (group.get(name) ?? "")) group.set(name, when);
  };
  for (const r of records) {
    if (!r.material || r.subject === "未分類") continue;
    // Until the choices arrive every subject counts; after that only those
    // the form can still save.
    if (subjects.length && !subjects.includes(r.subject)) continue;
    placed.add(r.material);
    put(r.subject, r.material, r.endedAt || r.date);
  }
  for (const r of records)
    if (r.material && !placed.has(r.material))
      put("", r.material, r.endedAt || r.date);
  for (const name of materials) if (!placed.has(name)) put("", name, "");
  const rank = (subject: string) => {
    const i = subjects.indexOf(subject);
    return subject === "" ? Infinity : i < 0 ? subjects.length : i;
  };
  return [...groups]
    .map(([subject, group]) => ({
      subject,
      materials: [...group]
        .sort(
          ([a, x], [b, y]) => y.localeCompare(x) || a.localeCompare(b, "ja"),
        )
        .map(([name]) => name),
    }))
    .sort((a, b) =>
      rank(a.subject) === rank(b.subject)
        ? a.subject.localeCompare(b.subject, "ja")
        : rank(a.subject) - rank(b.subject),
    );
}
