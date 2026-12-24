"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Leaf,
  RefreshCw,
  Target,
} from "lucide-react";
import {
  addDays,
  aggregate,
  minutesLabel,
  monday,
  subjectColor,
  tokyoDate,
  type StudyRecord,
} from "@/lib/study";
import type { SharedStudy } from "@/lib/shared-study";
import {
  HourlyChart,
  StudyCalendar,
  StudyHeatmap,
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
  const percent = target && allWeek ? (allWeek.total / target) * 100 : null;
  return (
    <div className="shared-shell">
      <header className="shared-header">
        <span className="shared-badge">
          <Eye size={15} />
          Read-only
        </span>
      </header>
      <main>
        <h1>Study report</h1>
        <div className="shared-notice">
          <Leaf size={18} />
          <span>
            {sample
              ? "Demo share page. This is not real study data."
              : "This study log is read-only."}
          </span>
        </div>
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
                  className="refresh-button"
                  aria-label="Previous week"
                  onClick={() => setOffset((v) => v - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <strong>
                  {start} 〜 {end}
                </strong>
                <button
                  className="refresh-button"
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
              <label>
                Subject{" "}
                <select
                  aria-label="Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                >
                  <option value="all">All subjects</option>
                  {[...new Set(records.map((r) => r.subject))]
                    .sort()
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
            </section>
            <section className="shared-stats" aria-label="Week summary">
              <article className="stat-card featured">
                <div className="stat-label">
                  <span>
                    {offset === 0 ? "This week" : "Selected week"} · Study time
                  </span>
                  <Clock3 size={18} />
                </div>
                <div className="shared-total">{minutesLabel(week.total)}</div>
                <p>{subject === "all" ? "All subjects" : subject}</p>
              </article>
              <article className="stat-card">
                <div className="stat-label">Days studied</div>
                <div className="shared-total">
                  {week.recordedDays}
                  <small> days</small>
                </div>
                <p>Monday to {offset === 0 ? "today" : "Sunday"}</p>
              </article>
            </section>
            <section className="panel goal-panel" aria-label="Weekly goal">
              <div className="panel-heading">
                <div>
                  <h3>
                    <Target size={18} />
                    Weekly goal
                  </h3>
                  <p>Counts all subjects</p>
                </div>
              </div>
              <div className="goal-body">
                {goal?.memo && (
                  <p className="shared-memo">Goal memo: {goal.memo}</p>
                )}
                {target && percent !== null ? (
                  <div className="goal-result">
                    <div>
                      <strong>{percent.toFixed(1)}%</strong>
                      <span>
                        {minutesLabel(allWeek.total)} / {minutesLabel(target)}
                      </span>
                    </div>
                    <progress
                      aria-label="Weekly goal progress"
                      max={100}
                      value={Math.min(100, percent)}
                    />
                    <p>
                      {percent >= 100
                        ? "Goal reached this week!"
                        : `${minutesLabel(Math.max(0, target - allWeek.total))} to go`}
                    </p>
                  </div>
                ) : (
                  <p>
                    No goal is set for this week, or it can&apos;t be shown
                    right now.
                  </p>
                )}
              </div>
            </section>
            <div className="shared-chart-grid">
              <section className="panel" aria-label="Daily study time">
                <div className="panel-heading">
                  <div>
                    <h3>Daily study time</h3>
                    <p>Selected week · minutes</p>
                  </div>
                </div>
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={week.daily}
                      margin={{ left: -15, right: 12 }}
                      accessibilityLayer
                    >
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis axisLine={false} tickLine={false} />
                      <Tooltip formatter={(v) => minutesLabel(Number(v))} />
                      {week.breakdown.map((s) => (
                        <Bar
                          key={s.name}
                          dataKey={s.name}
                          stackId="study"
                          fill={subjectColor(s.name)}
                          maxBarSize={32}
                          isAnimationActive={false}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>By subject</h3>
                    <p>Selected week</p>
                  </div>
                </div>
                <div className="shared-subjects">
                  {week.breakdown.length ? (
                    week.breakdown.map((s) => (
                      <div key={s.name}>
                        <span>
                          <i style={{ background: subjectColor(s.name) }} />
                          {s.name}
                        </span>
                        <strong>{minutesLabel(s.minutes)}</strong>
                        <progress
                          aria-label={`Share of ${s.name}`}
                          max={100}
                          value={s.share}
                        />
                      </div>
                    ))
                  ) : (
                    <p>No records this week yet.</p>
                  )}
                </div>
              </section>
            </div>
            <section className="panel shared-day" aria-label="Study log">
              <h3>Study log</h3>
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
            <MaterialRanking
              records={sessions}
              range={{ start, end }}
              subject={subject}
            />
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
                <h3>{selectedDay} · Study time</h3>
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
