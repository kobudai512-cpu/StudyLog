"use client";
import { memo, useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import {
  minutesLabel,
  recordsByDay,
  subjectColor,
  type StudyRecord,
} from "@/lib/study";

const DAYS_PER_STEP = 14;
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const timeLabel = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tokyo",
});

// Every record, newest first. The filters on the report do not apply here.
export default memo(function TimelineScreen({
  records,
  canEdit,
  onEdit,
}: {
  records: StudyRecord[];
  // False for a record still on its way to Notion.
  canEdit: (record: StudyRecord) => boolean;
  onEdit: (record: StudyRecord) => void;
}) {
  const [shown, setShown] = useState(DAYS_PER_STEP);
  const days = useMemo(() => recordsByDay(records), [records]);
  const longest = useMemo(
    () => Math.max(1, ...days.map((d) => d.minutes)),
    [days],
  );
  return (
    <section className="log-screen timeline-screen" aria-label="Timeline">
      <div className="log-heading">
        <h2>Timeline</h2>
      </div>
      {days.length === 0 && <p className="empty-records">No records yet.</p>}
      {days.slice(0, shown).map((day) => (
        <section key={day.date} className="timeline-day">
          <h3>
            <span>{dayLabel.format(new Date(`${day.date}T00:00:00Z`))}</span>
            <span>{minutesLabel(day.minutes)}</span>
          </h3>
          <div>
            <div className="day-strip" aria-hidden>
              {day.records.map((r) => (
                <span
                  key={r.id}
                  style={{
                    width: `${(r.durationMinutes / longest) * 100}%`,
                    background: subjectColor(r.subject),
                  }}
                />
              ))}
            </div>
            <ul>
              {day.records.map((r) => (
                <li key={r.id}>
                  <i style={{ background: subjectColor(r.subject) }} />
                  <div>
                    <strong>{r.title}</strong>
                    <small>
                      {[r.subject, r.material, r.unit]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <div className="timeline-time">
                    {minutesLabel(r.durationMinutes)}
                    {r.endedAt && (
                      <small>
                        until {timeLabel.format(new Date(r.endedAt))}
                      </small>
                    )}
                  </div>
                  {canEdit(r) && (
                    <button
                      type="button"
                      className="row-action"
                      aria-label={`Edit ${r.title}`}
                      onClick={() => onEdit(r)}
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      {days.length > shown && (
        <button
          type="button"
          className="refresh-button timeline-more"
          onClick={() => setShown(shown + DAYS_PER_STEP)}
        >
          Show more
        </button>
      )}
    </section>
  );
});
