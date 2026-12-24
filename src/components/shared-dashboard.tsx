"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import {
  addDays,
  aggregate,
  minutesLabel,
  monday,
  rangeLabel,
  tokyoDate,
  type StudyRecord,
} from "@/lib/study";
import type { SharedStudy } from "@/lib/shared-study";
import {
  DailyChart,
  GoalResult,
  HourlyChart,
  StudyCalendar,
  StudyHeatmap,
  SubjectList,
  WeeklyTrend,
} from "./study-features";
import StudyCity from "./study-city";
import MaterialRanking from "./material-ranking";

export default function SharedDashboard({
  token,
  sample,
}: {
  token?: string;
  sample?: SharedStudy;
}) {
  const [data, setData] = useState<SharedStudy | null>(sample || null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!sample);
  const [today, setToday] = useState("");
  const [offset, setOffset] = useState(0);
  const [subject, setSubject] = useState("all");
  const [month, setMonth] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setToday(tokyoDate());
      if (sample) return;
      setLoading(true);
      try {
        const response = await fetch("/api/shared-study", {
          headers: { Authorization: `Bearer ${token || ""}` },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) {
          setData(null);
          throw new Error(result.error || "Could not load the shared data.");
        }
        setData(result);
        setError("");
      } catch (err) {
        if (!controller.signal.aborted) {
          setData(null);
          setError(
            err instanceof Error ? err.message : "Check your connection.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    const timer = setInterval(() => void load(), 60000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token, sample]);
  const records: StudyRecord[] = (data?.days || []).map((d, i) => ({
    id: String(i),
    date: d.date,
    subject: d.subject,
    durationMinutes: d.minutes,
    title: "",
    notionUrl: "",
    updatedAt: "",
  }));
  // Individual sessions, for the charts that need materials or end times.
  const sessions: StudyRecord[] = useMemo(
    () =>
      (data?.records || []).map((r, i) => ({
        ...r,
        id: `s${i}`,
        notionUrl: "",
        updatedAt: "",
      })),
    [data],
  );
  const trend =
    data && today
      ? aggregate(
          records,
          { start: addDays(monday(today), -49), end: today },
          subject,
        ).weekly
      : [];
  const start = today ? addDays(monday(today), offset * 7) : "";
  const end = offset === 0 ? today : addDays(start || "2000-01-01", 6);
  const week =
    data && today ? aggregate(records, { start, end }, subject) : null;
  const allWeek = data && today ? aggregate(records, { start, end }) : null;
  const goal = data?.goals.find((g) => g.weekStart === start);
  const target = goal?.targetMinutes;
  const daily =
    selectedDay && data
      ? aggregate(records, { start: selectedDay, end: selectedDay }, subject)
      : null;
  const entries = (data?.records ?? []).filter(
    (r) =>
      r.date >= start &&
      r.date <= end &&
      (subject === "all" || r.subject === subject),
  );
  return (
    <div className="shared-shell">
      <main>
        <div className="shared-heading">
          <h1>Study report</h1>
          <span>Read-only</span>
        </div>
        {sample && (
          <p className="shared-notice">
            Demo share page. This is not real study data.
          </p>
        )}
        {error && (
          <div className="notice error" role="alert">
            <h2>Can&apos;t show this shared page</h2>
            <p>{error}</p>
            <p>Ask the person who shared it to check the link.</p>
            <button
              className="refresh-button"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          </div>
        )}
        {loading && !data && !error && (
          <div className="loading-state" role="status">
            <RefreshCw className="spinning" />
            Loading the study summary…
          </div>
        )}
        {data && week && allWeek && (
          <>
            <section className="shared-controls" aria-label="Filters">
              <div className="week-navigation">
                <button
                  className="refresh-button icon-only"
                  aria-label="Previous week"
                  onClick={() => setOffset((v) => v - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <span>{rangeLabel({ start, end })}</span>
                <button
                  className="refresh-button icon-only"
                  aria-label="Next week"
                  disabled={offset === 0}
                  onClick={() => setOffset((v) => Math.min(0, v + 1))}
                >
                  <ChevronRight size={17} />
                </button>
                {offset < 0 && (
                  <button
                    className="refresh-button"
                    onClick={() => setOffset(0)}
                  >
                    Back to this week
                  </button>
                )}
              </div>
              <select
                aria-label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="all">All subjects</option>
                {[...new Set(records.map((r) => r.subject))].sort().map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </section>
            <section className="hero" aria-label="Week summary">
              <div>
                <h2>
                  {offset === 0 ? "This week" : "Selected week"}
                  {subject !== "all" && ` · ${subject}`}
                </h2>
                <p className="hero-total shared-total">
                  {Math.floor(week.total / 60)}
                  <span>h</span> {Number((week.total % 60).toFixed(1))}
                  <span>m</span>
                </p>
                <p className="hero-compare">
                  Studied on <strong>{week.recordedDays}</strong> of{" "}
                  {week.calendarDays} days
                </p>
                <section className="goal-panel" aria-label="Weekly goal">
                  <div className="goal-heading">
                    <h3>Weekly goal</h3>
                  </div>
                  <div className="goal-body">
                    {target ? (
                      <GoalResult
                        total={allWeek.total}
                        target={target}
                        memo={goal?.memo}
                      />
                    ) : (
                      <p>
                        No goal is set for this week, or it can&apos;t be shown
                        right now.
                      </p>
                    )}
                  </div>
                </section>
              </div>
              <DailyChart summary={week} />
            </section>
            <div className="panel-pair">
              <SubjectList summary={week} />
              <MaterialRanking
                records={sessions}
                range={{ start, end }}
                subject={subject}
              />
            </div>
            <section className="panel shared-day" aria-label="Study log">
              <h2>Study log</h2>
              {entries.length ? (
                <ul className="shared-log-list">
                  {entries.map((entry, index) => (
                    <li key={index}>
                      <small>
                        {entry.date} · {entry.subject} ·{" "}
                        {minutesLabel(entry.durationMinutes)}
                      </small>
                      <strong>{entry.title || "Study record"}</strong>
                      {(entry.material || entry.unit) && (
                        <span>
                          {[entry.material, entry.unit]
                            .filter(Boolean)
                            .join(" ／ ")}
                        </span>
                      )}
                      {entry.memo && (
                        <span className="shared-memo">Memo: {entry.memo}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No records match these filters this week.</p>
              )}
            </section>
            <StudyCity records={sessions} subject={subject} today={today} />
            <StudyHeatmap
              records={records}
              subject={subject}
              today={today}
              selectedDate={selectedDay || undefined}
              onDay={setSelectedDay}
            />
            <StudyCalendar
              records={records}
              month={month || today.slice(0, 7)}
              today={today}
              subject={subject}
              onMonth={setMonth}
              selectedDate={selectedDay}
              onDay={setSelectedDay}
            />
            {daily && (
              <section
                className="panel shared-day"
                aria-label="Study time on the selected day"
              >
                <h2>
                  Study time on{" "}
                  {rangeLabel({ start: selectedDay, end: selectedDay })}
                </h2>
                <strong>{minutesLabel(daily.total)}</strong>
                <p>
                  {daily.recordedDays
                    ? "Total by subject"
                    : "No records on this day."}
                </p>
                {daily.breakdown.map((s) => (
                  <p key={s.name}>
                    {s.name}：{minutesLabel(s.minutes)}
                  </p>
                ))}
              </section>
            )}
            <HourlyChart
              records={sessions}
              date={selectedDay || today}
              subject={subject}
            />
            <WeeklyTrend trend={trend} />
            <p className="sync-line">
              {data.stale
                ? "Showing the last synced data."
                : "Updates automatically."}{" "}
              Last synced{" "}
              {new Intl.DateTimeFormat("en-GB", {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "Asia/Tokyo",
              }).format(new Date(data.syncedAt))}
            </p>
          </>
        )}
        <footer>
          <span>Read-only study report</span>
        </footer>
      </main>
    </div>
  );
}
