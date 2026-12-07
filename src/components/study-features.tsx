"use client";
import { ChevronLeft, ChevronRight, ExternalLink, Target } from "lucide-react";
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
  minutesLabel,
  type StudyRecord,
  type StudyResponse,
} from "@/lib/study";
import {
  goalProgress,
  hourlyStudy,
  monthCalendar,
  shiftMonth,
} from "@/lib/study-features";

import { GOALS_URL } from "@/lib/goals";
import GoalDialog from "./goal-dialog";
import type { WeeklyStudyGoal } from "@/lib/study";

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
}: {
  records: StudyRecord[];
  month: string;
  onMonth: (month: string) => void;
  subject: string;
  selectedDate?: string;
  today: string;
  onDay: (date: string) => void;
}) {
  const cells = monthCalendar(records, month, subject);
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
  const result = hourlyStudy(records, date, subject);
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
