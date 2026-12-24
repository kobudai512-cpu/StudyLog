"use client";
import { useMemo, useState } from "react";
import { materialRanking, type MaterialSort } from "@/lib/materials";
import { minutesLabel, type StudyRecord, type Range } from "@/lib/study";
// Enough to see where the time goes; the rest opens on request.
const TOP = 3;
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
  const [all, setAll] = useState(false);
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
          <h2>By material</h2>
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
        <table className="material-table" role="table">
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
            {(all ? rows : rows.slice(0, TOP)).map((r, i) => (
              <tr key={r.name} role="row">
                <td role="cell">{i + 1}</td>
                <td role="cell">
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
                </td>
                <td role="cell">
                  {minutesLabel(r.minutes)} <small>{r.share.toFixed(1)}%</small>
                </td>
                <td role="cell">
                  {r.count}
                  <span className="unit"> sessions</span>
                </td>
                <td role="cell">
                  {r.days}
                  <span className="unit"> days</span>
                </td>
                <td role="cell">
                  {minutesLabel(r.count ? r.minutes / r.count : 0)}
                  <span className="unit"> each</span>
                </td>
                <td role="cell">{r.lastDate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > TOP && (
        <button
          type="button"
          className="refresh-button show-all"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? `Show top ${TOP}` : `Show all ${rows.length}`}
        </button>
      )}
      {!rows.length && (
        <p className="empty-records">No records in this period yet.</p>
      )}
    </section>
  );
}
