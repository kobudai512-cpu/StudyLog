"use client";
import { useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { materialRanking, type MaterialSort } from "@/lib/materials";
import { minutesLabel, type StudyRecord, type Range } from "@/lib/study";
export default function MaterialRanking({
  records,
  range,
  subject,
  onSelect,
}: {
  records: StudyRecord[];
  range: Range;
  subject: string;
  onSelect?: (value: string) => void;
}) {
  const [sort, setSort] = useState<MaterialSort>("time-desc");
  const rows = useMemo(
    () => materialRanking(records, range, subject, sort),
    // range is a fresh object each render; its dates are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [records, range.start, range.end, subject, sort],
  );
  return (
    <section
      id="materials"
      tabIndex={-1}
      className="panel material-panel"
      aria-label="By material"
    >
      <div className="panel-heading">
        <div>
          <h3>
            <BookOpen size={18} />
            By material
          </h3>
          <p>
            {range.start} – {range.end} ·{" "}
            {subject === "all" ? "All subjects" : subject}
          </p>
        </div>
        <label>
          Sort
          <select
            aria-label="Material order"
            value={sort}
            onChange={(e) => setSort(e.target.value as MaterialSort)}
          >
            <option value="time-desc">Most time</option>
            <option value="time-asc">Least time</option>
            <option value="count">Most sessions</option>
            <option value="days">Most days</option>
            <option value="recent">Most recent</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>
      <div className="table-scroll">
        <table className="material-table">
          <caption className="sr-only">Materials ranking</caption>
          <thead>
            <tr>
              <th>#</th>
              <th>Material</th>
              <th>Time</th>
              <th>Sessions</th>
              <th>Days</th>
              <th>Avg. session</th>
              <th>Last studied</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.name}>
                <td>{i + 1}</td>
                <td>
                  {onSelect ? (
                    <button
                      onClick={() =>
                        onSelect(r.name ? `book:${r.name}` : "unset")
                      }
                      aria-label={`Filter by ${r.name || "no material"}`}
                    >
                      {r.name || "No material"}
                    </button>
                  ) : (
                    <span className="material-name">
                      {r.name || "No material"}
                    </span>
                  )}
                  <div className="material-share-track">
                    <span style={{ width: `${r.share}%` }} />
                  </div>
                  <small>{r.share.toFixed(1)}%</small>
                </td>
                <td>{minutesLabel(r.minutes)}</td>
                <td>{r.count}</td>
                <td>{r.days}</td>
                <td>{minutesLabel(r.count ? r.minutes / r.count : 0)}</td>
                <td>{r.lastDate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p className="empty-records">No records in this period yet.</p>
      )}
      <p className="material-note">
        {onSelect
          ? "Tap a material to filter the charts, calendar and records by it. "
          : ""}
        Ranks follow the selected period and subject.
      </p>
    </section>
  );
}
