"use client";
import dynamic from "next/dynamic";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flower2,
  Target,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  addDays,
  minutesLabel,
  type StudyRecord,
  type StudyResponse,
} from "@/lib/study";
import {
  goalProgress,
  hourlyStudy,
  monthCalendar,
  shiftMonth,
  yearHeatmap,
} from "@/lib/study-features";

import { GOALS_URL } from "@/lib/goals";
import GoalDialog from "./goal-dialog";
import type { WeeklyStudyGoal } from "@/lib/study";

const PosterDialog = dynamic(() => import("./poster-dialog"), { ssr: false });

export function WeeklyGoal({
  total,
  weekStart,
  data,
  onSaved,
}: {
  total: number;
  weekStart: string;
  data: StudyResponse;
  onSaved: (goal: WeeklyStudyGoal) => void;
}) {
  const matches = (data.goals ?? []).filter((g) => g.weekStart === weekStart);
  const issues = (data.goalIssues ?? []).filter(
    (i) => !i.weekStart || i.weekStart === weekStart,
  );
  const goal = matches.length === 1 && !issues.length ? matches[0] : undefined;
  const progress = goal?.targetMinutes
    ? goalProgress(total, goal.targetMinutes)
    : null;
  return (
    <section className="panel goal-panel" aria-label="Weekly goal">
      <div className="panel-heading">
        <div>
          <h3>
            <Target size={18} />
            Weekly goal
          </h3>
          <p>Week of {weekStart} · all subjects</p>
        </div>
        <GoalDialog
          key={weekStart}
          mode={data.mode}
          weekStart={weekStart}
          goal={goal}
          disabled={
            Boolean(data.goalError) || matches.length > 1 || issues.length > 0
          }
          onSaved={onSaved}
        />
        <span className="unit-tag">
          {data.mode === "demo" ? "Demo goal" : "Synced with Notion"}
        </span>
      </div>
      <div className="goal-body">
        {data.goalError ? (
          <p role="status">{data.goalError}</p>
        ) : matches.length > 1 ? (
          <p role="status">
            This week has {matches.length} goals. Merge them into one in Notion.
          </p>
        ) : issues.length ? (
          <p role="status">{issues.map((i) => i.reason).join(" ")}</p>
        ) : progress ? (
          <div className="goal-result">
            <div>
              <strong>{progress.percent.toFixed(1)}%</strong>
              <span>
                {minutesLabel(total)} / {minutesLabel(goal!.targetMinutes!)}
              </span>
            </div>
            <progress
              aria-label="Weekly goal progress"
              max={100}
              value={Math.min(100, progress.percent)}
            />
            <p>
              {progress.remaining > 0
                ? `${minutesLabel(progress.remaining)} to go`
                : "Goal reached this week!"}
            </p>
            {goal?.memo && <p>{goal.memo}</p>}
          </div>
        ) : (
          <p className="muted">
            How much will you study this week? Set a goal in hours and minutes.
          </p>
        )}
        {data.stale && (
          <p className="goal-message">
            Showing the goal and progress from the last sync.
          </p>
        )}
        <div className="goal-actions">
          {data.mode === "live" && (
            <a
              className="record-shortcut"
              href={goal?.notionUrl || GOALS_URL}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={15} />
              Open in Notion
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

export function StudyCalendar({
  records,
  month,
  onMonth,
  subject,
  selectedDate,
  today,
  onDay,
  posterRecords,
}: {
  records: StudyRecord[];
  month: string;
  onMonth: (month: string) => void;
  subject: string;
  selectedDate?: string;
  today: string;
  onDay: (date: string) => void;
  // Every record, whatever the filters. The poster button needs it.
  posterRecords?: StudyRecord[];
}) {
  const [posterOpen, setPosterOpen] = useState(false);
  const cells = useMemo(
    () => monthCalendar(records, month, subject),
    [records, month, subject],
  );
  return (
    <section
      id="calendar"
      tabIndex={-1}
      className="panel calendar-panel"
      aria-label="Monthly calendar"
    >
      <div className="panel-heading">
        <div>
          <h3>Calendar</h3>
          <p>Pick a day to see its hours and records</p>
        </div>
        {posterRecords && (
          <button
            className="refresh-button"
            onClick={() => setPosterOpen(true)}
          >
            <Flower2 size={16} />
            Poster
          </button>
        )}
      </div>
      <div className="calendar-navigation">
        <button
          aria-label="Previous month"
          onClick={() => onMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft size={18} />
        </button>
        <strong>
          {new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </strong>
        <button
          aria-label="Next month"
          onClick={() => onMonth(shiftMonth(month, 1))}
        >
          <ChevronRight size={18} />
        </button>
        <button
          className="calendar-current"
          onClick={() => onMonth(today.slice(0, 7))}
        >
          Current month
        </button>
      </div>
      <div className="calendar-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span className="calendar-weekday" key={d}>
            {d}
          </span>
        ))}
        {cells.map((day) => (
          <button
            key={day.date}
            disabled={!day.inMonth}
            aria-label={`${day.date} ${day.recorded ? minutesLabel(day.total) : day.date > today ? "upcoming" : "no record"}`}
            aria-pressed={selectedDate === day.date}
            className={`calendar-day ${day.recorded ? "has-record" : ""} ${day.date === today ? "is-today" : ""}`}
            onClick={() => onDay(day.date)}
          >
            <span>{Number(day.date.slice(8))}</span>
            <small>
              {!day.inMonth
                ? ""
                : day.recorded
                  ? `${Number(day.total.toFixed(1))} min`
                  : day.date > today
                    ? "—"
                    : "—"}
            </small>
          </button>
        ))}
      </div>
      <p className="calendar-note">
        {subject === "all" ? "All subjects" : subject} · A day without a record
        doesn&apos;t mean you didn&apos;t study.
      </p>
      {posterRecords && posterOpen && (
        <PosterDialog
          records={posterRecords}
          initialMonth={month > today.slice(0, 7) ? today.slice(0, 7) : month}
          today={today}
          onClose={() => setPosterOpen(false)}
        />
      )}
    </section>
  );
}

export function HourlyChart({
  records,
  date,
  subject,
}: {
  records: StudyRecord[];
  date: string;
  subject: string;
}) {
  const result = useMemo(
    () => hourlyStudy(records, date, subject),
    [records, date, subject],
  );
  return (
    <section className="panel daily-panel" aria-label="Study time by hour">
      <div className="panel-heading">
        <div>
          <h3>Study time by hour</h3>
          <p>{date} · per hour</p>
        </div>
        <span className="unit-tag">minutes</span>
      </div>
      <div className="chart-container">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={result.hours}
            margin={{ top: 15, right: 6, bottom: 0, left: -24 }}
            accessibilityLayer
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="2 6"
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              minTickGap={18}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => `${Number(Number(value).toFixed(1))} min`}
            />
            {result.subjects.map((s) => (
              <Bar
                key={s.name}
                dataKey={(row) => row.subjects[s.name]}
                name={s.name}
                stackId="study"
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={2}
                radius={5}
                isAnimationActive={false}
                maxBarSize={22}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend">
        {result.subjects.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="hourly-note">
        <p>
          With a time: {minutesLabel(result.knownMinutes)} / Day total:{" "}
          {minutesLabel(result.total)}
        </p>
        {result.unknownRecords > 0 && (
          <p className="hourly-unknown">
            No time: {minutesLabel(result.unknownMinutes)} (
            {result.unknownRecords} records). Included in the day total.
          </p>
        )}
        <details>
          <summary>How hours are estimated</summary>
          <p>
            The Notion date is taken as the end time, and the session is counted
            back by its minutes. For example, 2:31 and 31 min becomes 2:00–2:31.
            Breaks can&apos;t be detected. Records without a time are listed as
            &quot;No time&quot;. Sessions past midnight are split across days.
            Older records with an end date use that end time.
          </p>
        </details>
      </div>
      <details className="data-details">
        <summary>Show hourly numbers</summary>
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Study time by hour (minutes)</caption>
            <thead>
              <tr>
                <th>Hour</th>
                {result.subjects.map((s) => (
                  <th key={s.name}>{s.name}</th>
                ))}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {result.hours.map((h) => (
                <tr key={h.hour}>
                  <td>
                    {h.hour}:00〜{h.hour + 1}:00
                  </td>
                  {result.subjects.map((s) => (
                    <td key={s.name}>
                      {Number(h.subjects[s.name].toFixed(1))}
                    </td>
                  ))}
                  <td>{h.total > 0 ? minutesLabel(h.total) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

const HEATMAP_LEGEND = ["No record", "Under 1h", "1–2h", "2–4h", "4h+"];
const WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

export function StudyHeatmap({
  records,
  subject,
  today,
  selectedDate,
  onDay,
}: {
  records: StudyRecord[];
  subject: string;
  today: string;
  selectedDate?: string;
  onDay: (date: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const map = useMemo(
    () => yearHeatmap(records, today, subject),
    [records, today, subject],
  );
  const focusDate =
    selectedDate && selectedDate >= map.start && selectedDate <= today
      ? selectedDate
      : today;
  // Start scrolled to the newest week, like GitHub on a narrow screen.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = {
      ArrowLeft: -7,
      ArrowRight: 7,
      ArrowUp: -1,
      ArrowDown: 1,
    }[event.key];
    const current = (event.target as HTMLElement).dataset.date;
    if (!step || !current) return;
    event.preventDefault();
    const next = addDays(current, step);
    if (next < map.start || next > today) return;
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)
      ?.focus();
  }
  return (
    <section
      id="heatmap"
      tabIndex={-1}
      className="panel heatmap-panel"
      aria-label="Study heatmap"
    >
      <div className="panel-heading">
        <div>
          <h3>Study heatmap</h3>
          <p>Last 12 months · {subject === "all" ? "All subjects" : subject}</p>
        </div>
      </div>
      <div className="heatmap-summary">
        <span>
          <strong>{minutesLabel(map.total)}</strong> total
        </span>
        <span>
          <strong>{map.recordedDays}</strong> days studied
        </span>
        <span>
          <strong>{map.streak}</strong> day streak
        </span>
      </div>
      <div className="heatmap-scroll" ref={scroller}>
        <div
          className="heatmap-grid"
          ref={grid}
          role="group"
          aria-label="Study time per day, one column per week"
          onKeyDown={move}
        >
          {map.months.map((m) => (
            <span
              key={m.month}
              className="heatmap-month"
              style={{ gridColumn: m.week + 2 }}
              aria-hidden="true"
            >
              {new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString("en-US", {
                month: "short",
                timeZone: "UTC",
              })}
            </span>
          ))}
          {WEEKDAY_LABELS.map((label, i) => (
            <span
              key={i}
              className="heatmap-weekday"
              style={{ gridRow: i + 2 }}
              aria-hidden="true"
            >
              {label}
            </span>
          ))}
          {map.weeks.flatMap((week, w) =>
            week.map((day, d) =>
              day.future ? (
                <span
                  key={day.date}
                  className="heatmap-cell is-future"
                  style={{ gridColumn: w + 2, gridRow: d + 2 }}
                  aria-hidden="true"
                />
              ) : (
                <button
                  key={day.date}
                  data-date={day.date}
                  data-level={day.level}
                  tabIndex={day.date === focusDate ? 0 : -1}
                  className={`heatmap-cell${day.date === today ? " is-today" : ""}`}
                  style={{ gridColumn: w + 2, gridRow: d + 2 }}
                  aria-pressed={selectedDate === day.date}
                  aria-label={`${day.date} ${day.recorded ? minutesLabel(day.total) : "no record"}`}
                  title={`${day.date} · ${day.recorded ? minutesLabel(day.total) : "No record"}`}
                  onClick={() => onDay(day.date)}
                />
              ),
            ),
          )}
        </div>
      </div>
      <div className="heatmap-legend" aria-label="Color scale">
        <span>Less</span>
        {HEATMAP_LEGEND.map((label, level) => (
          <i
            key={label}
            className="heatmap-cell"
            data-level={level}
            title={label}
            aria-label={label}
            role="img"
          />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}

export function WeeklyTrend({
  trend,
}: {
  trend: { date: string; minutes: number; recorded: boolean }[];
}) {
  return (
    <section id="weekly" tabIndex={-1} className="panel weekly-panel">
      <div className="panel-heading">
        <div>
          <h3>Weekly trend</h3>
          <p>Last 8 weeks · this week so far</p>
        </div>
        <span className="unit-tag">minutes</span>
      </div>
      <div className="weekly-chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={trend}
            margin={{
              top: 12,
              right: 14,
              left: -24,
              bottom: 0,
            }}
            accessibilityLayer
          >
            <defs>
              <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--accent)"
                  stopOpacity={0.75}
                />
                <stop
                  offset="100%"
                  stopColor="var(--slate)"
                  stopOpacity={0.05}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="2 6"
            />
            <XAxis
              dataKey="date"
              tickFormatter={(v) => String(v).slice(5).replace("-", "/")}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
            />
            <Tooltip
              formatter={(value) => `${value} min`}
              labelFormatter={(label) => `Week of ${label}`}
            />
            <Area
              type="monotone"
              isAnimationActive={false}
              dataKey="minutes"
              name="Study time"
              stroke="var(--accent)"
              strokeWidth={2.5}
              fill="url(#trend-fill)"
              dot={false}
              activeDot={{
                r: 5,
                fill: "var(--accent)",
                strokeWidth: 3,
                stroke: "var(--surface)",
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="data-details">
        <summary>Show weekly numbers</summary>
        <table>
          <caption className="sr-only">Weekly totals</caption>
          <thead>
            <tr>
              <th>Week of</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {trend.map((w) => (
              <tr key={w.date}>
                <td>{w.date}</td>
                <td>{w.recorded ? minutesLabel(w.minutes) : "No record"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
