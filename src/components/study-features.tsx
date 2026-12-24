"use client";
import dynamic from "next/dynamic";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Flower2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  addDays,
  aggregate,
  minutesLabel,
  type StudyRecord,
  type StudyResponse,
} from "@/lib/study";
import {
  goalProgress,
  heatmapLevel,
  hourlyStudy,
  monthCalendar,
  shiftMonth,
  yearHeatmap,
} from "@/lib/study-features";

import { GOALS_URL } from "@/lib/goals";
import GoalDialog from "./goal-dialog";
import type { WeeklyStudyGoal } from "@/lib/study";

type StudySummary = ReturnType<typeof aggregate>;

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
    <section className="goal-panel" aria-label="Weekly goal">
      <div className="goal-heading">
        <h3>
          Weekly goal
          {data.mode === "demo" && <small>Demo goal</small>}
        </h3>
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
          <GoalResult
            total={total}
            target={goal!.targetMinutes!}
            memo={goal?.memo}
          />
        ) : (
          <p>Set how many hours you want to study this week.</p>
        )}
        {data.stale && <p>Showing the goal and progress from the last sync.</p>}
        {data.mode === "live" && (
          <a
            className="goal-link"
            href={goal?.notionUrl || GOALS_URL}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={16} />
            Open in Notion
          </a>
        )}
      </div>
    </section>
  );
}

// More panes than this would be slivers on a phone.
const MAX_PANES = 48;

export function GoalResult({
  total,
  target,
  memo,
}: {
  total: number;
  target: number;
  memo?: string;
}) {
  const progress = goalProgress(total, target);
  if (!progress) return null;
  return (
    <div className="goal-result">
      <progress
        aria-label="Weekly goal progress"
        className={target <= MAX_PANES * 60 ? "panes" : undefined}
        style={{ "--hour": `${(60 / target) * 100}%` } as CSSProperties}
        max={100}
        value={Math.min(100, progress.percent)}
      />
      <div>
        <span className="goal-left">
          {progress.remaining > 0
            ? `${minutesLabel(progress.remaining)} to go`
            : "Goal reached"}
        </span>
        <span>
          {progress.percent.toFixed(1)}% of {minutesLabel(target)}
        </span>
      </div>
      {memo && <p className="shared-memo">{memo}</p>}
    </div>
  );
}

// Grid lines on whole hours.
function hourTicks(max: number) {
  const step = [15, 30, 60, 120, 240, 600].find((s) => max / s <= 4) ?? 1200;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
const hourTick = (minutes: number) =>
  minutes % 60 ? `${minutes}m` : `${minutes / 60}h`;

// A name with its total underneath, so a short chart needs no scale.
function TotalTick({
  x,
  y,
  index = 0,
  rows,
}: {
  x?: number | string;
  y?: number | string;
  index?: number;
  rows: { label: string; value: string; now?: boolean }[];
}) {
  const row = rows[index];
  if (!row) return null;
  return (
    <g
      className="total-tick"
      transform={`translate(${x},${y})`}
      textAnchor="middle"
    >
      <text dy={16}>{row.label}</text>
      <text dy={36} className={`tick-value${row.now ? " is-now" : ""}`}>
        {row.value}
      </text>
    </g>
  );
}
const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function DailyChart({ summary }: { summary: StudySummary }) {
  const { daily, breakdown } = summary;
  const short = daily.length <= 7;
  const ticks = hourTicks(Math.max(...daily.map((d) => d.total), 60));
  return (
    <section className="panel daily-panel" aria-label="Daily study time">
      <div className="panel-heading">
        <h2>Daily study time</h2>
      </div>
      <div className="chart-container">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={daily}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap={short ? "16%" : "24%"}
            accessibilityLayer
          >
            {!short && (
              <CartesianGrid vertical={false} stroke="var(--border)" />
            )}
            {short ? (
              <XAxis
                dataKey="date"
                interval={0}
                height={48}
                tickLine={false}
                axisLine={{ stroke: "var(--line)" }}
                tick={
                  <TotalTick
                    rows={daily.map((d) => ({
                      label: weekday.format(new Date(`${d.date}T00:00:00Z`)),
                      value: d.recorded ? minutesLabel(d.total) : "–",
                    }))}
                  />
                }
              />
            ) : (
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: "var(--line)" }}
                minTickGap={24}
              />
            )}
            <YAxis
              hide={short}
              width={40}
              tickLine={false}
              axisLine={false}
              ticks={ticks}
              domain={[0, short ? "dataMax" : ticks[ticks.length - 1]]}
              tickFormatter={hourTick}
            />
            <Tooltip
              cursor={{ fill: "var(--surface)" }}
              formatter={(value) => minutesLabel(Number(value))}
            />
            {breakdown.map((s) => (
              <Bar
                key={s.name}
                dataKey={s.name}
                stackId="study"
                isAnimationActive={false}
                fill={s.color}
                stroke="var(--bg)"
                strokeWidth={2}
                radius={4}
                maxBarSize={96}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {breakdown.length > 1 && (
        <div className="chart-legend">
          {breakdown.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <details className="data-details">
        <summary>Show daily numbers</summary>
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Daily study time (minutes)</caption>
            <thead>
              <tr>
                <th>Date</th>
                {breakdown.map((s) => (
                  <th key={s.name}>{s.name}</th>
                ))}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  {breakdown.map((s) => (
                    <td key={s.name}>
                      {d.recorded
                        ? String((d as Record<string, unknown>)[s.name] ?? 0)
                        : "–"}
                    </td>
                  ))}
                  <td>{d.recorded ? `${d.total} min` : "No record"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export function SubjectList({ summary }: { summary: StudySummary }) {
  const most = Math.max(1, ...summary.breakdown.map((s) => s.minutes));
  return (
    <section className="panel subject-panel" aria-label="By subject">
      <div className="panel-heading">
        <h2>By subject</h2>
      </div>
      <ul className="subject-list">
        {summary.breakdown.map((s) => (
          <li key={s.name}>
            <span>{s.name}</span>
            <strong>{minutesLabel(s.minutes)}</strong>
            <small>{s.share.toFixed(1)}%</small>
            <div className="share-track" aria-hidden>
              <span
                style={{
                  width: `${(s.minutes / most) * 100}%`,
                  background: s.color,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {summary.breakdown.length === 0 && (
        <p className="muted">No records to break down.</p>
      )}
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
          <h2>Calendar</h2>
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
        {month !== today.slice(0, 7) && (
          <button
            className="calendar-current"
            onClick={() => onMonth(today.slice(0, 7))}
          >
            Current month
          </button>
        )}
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
            data-level={day.recorded ? heatmapLevel(day.total) || 1 : 0}
            className={`calendar-day ${day.recorded ? "has-record" : ""} ${day.date === today ? "is-today" : ""}`}
            onClick={() => onDay(day.date)}
          >
            <span>{Number(day.date.slice(8))}</span>
            <small>
              {day.inMonth && day.recorded ? minutesLabel(day.total) : ""}
            </small>
          </button>
        ))}
      </div>
      <p className="calendar-note">
        Pick a day to see it hour by hour. A dark day only means nothing was
        logged.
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
          <h2>Study time by hour</h2>
          <p>{date}</p>
        </div>
      </div>
      <div className="chart-container">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={result.hours}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              minTickGap={18}
            />
            <YAxis
              width={40}
              ticks={[0, 15, 30, 45, 60]}
              domain={[0, 60]}
              tickFormatter={hourTick}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "var(--surface)" }}
              formatter={(value) => minutesLabel(Number(value))}
            />
            {result.subjects.map((s) => (
              <Bar
                key={s.name}
                dataKey={(row) => row.subjects[s.name]}
                name={s.name}
                stackId="study"
                fill={s.color}
                stroke="var(--bg)"
                strokeWidth={2}
                radius={4}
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
          <h2>Study heatmap</h2>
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
          <strong>{map.streak}</strong> days in a row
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
        <h2>Weekly trend</h2>
      </div>
      <div className="weekly-chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={trend}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="16%"
            accessibilityLayer
          >
            <XAxis
              dataKey="date"
              interval={0}
              height={48}
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              tick={
                <TotalTick
                  rows={trend.map((w, i) => ({
                    label: `${Number(w.date.slice(5, 7))}/${Number(w.date.slice(8))}`,
                    value: `${(w.minutes / 60).toFixed(1)}h`,
                    now: i === trend.length - 1,
                  }))}
                />
              }
            />
            <YAxis hide domain={[0, "dataMax"]} />
            <Tooltip
              cursor={{ fill: "var(--surface)" }}
              formatter={(value) => minutesLabel(Number(value))}
              labelFormatter={(label) => `Week of ${label}`}
            />
            <Bar
              dataKey="minutes"
              name="Study time"
              isAnimationActive={false}
              radius={[4, 4, 0, 0]}
            >
              {trend.map((w, i) => (
                <Cell
                  key={w.date}
                  fill={
                    i === trend.length - 1 ? "var(--accent)" : "var(--slate)"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="calendar-note">
        Weeks start on Monday. This week is still in progress.
      </p>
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
