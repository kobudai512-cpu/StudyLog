"use client";
import { useSessionRenewal } from "./use-session-renewal";
import { useCallback, useEffect, useMemo, useState } from "react";
import { signIn, signOut } from "next-auth/react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { HourlyChart, StudyCalendar, WeeklyGoal } from "./study-features";
import { shiftedWeek } from "@/lib/study-features";
import RecordDialog from "./record-dialog";
import RecordOutbox from "./record-outbox";
import {
  onRecordSaved,
  reconcileRecords,
  useRecordOutbox,
} from "./use-record-outbox";
import { visibleRecords } from "@/lib/record-outbox";
import { clearRecordOptions } from "@/lib/record-options-cache";
import MaterialRanking from "./material-ranking";
import { filterMaterial } from "@/lib/materials";
import ShareDialog from "./share-dialog";
import { demoSnapshot } from "@/lib/demo";
import {
  addDays,
  aggregate,
  minutesLabel,
  periodRange,
  subjectColor,
  tokyoDate,
  type Period,
  type StudyResponse,
} from "@/lib/study";

// The last synced data is kept on this device so the dashboard paints at
// once on the next visit, then updates when the server answers.
const SNAPSHOT_KEY = "winkle-study:snapshot:v1";
function cachedSnapshot(): StudyResponse | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function clearDeviceCache() {
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    /* Nothing stored. */
  }
  clearRecordOptions();
}

type Props = {
  mode: "demo" | "live";
  authenticated: boolean;
  authReady: boolean;
};
const PERIODS: [Period, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["custom", "Custom"],
];
export default function Dashboard({ mode, authenticated, authReady }: Props) {
  useSessionRenewal(authenticated);
  const [data, setData] = useState<StudyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<Period>("week");
  const [material, setMaterial] = useState("all");
  const [recordSort, setRecordSort] = useState("date-desc");
  const [subject, setSubject] = useState("all");
  const [today, setToday] = useState("");
  const [custom, setCustom] = useState({ start: "", end: "" });
  const [scenario, setScenario] = useState("normal");
  const [page, setPage] = useState(1);
  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState("");
  const canRead = mode === "demo" || authenticated;
  const outbox = useRecordOutbox();
  const load = useCallback(
    async (force = false, signal?: AbortSignal, followUp = 0) => {
      if (mode === "live" && followUp === 0)
        setData((current) => current ?? cachedSnapshot());
      setLoading(true);
      setError("");
      const day = tokyoDate();
      setToday(day);
      try {
        if (mode === "demo") {
          const snapshot = demoSnapshot();
          setData({ ...snapshot, mode: "demo", stale: false });
        } else {
          const response = await fetch("/api/study", {
            method: force ? "POST" : "GET",
            cache: "no-store",
            signal,
          });
          const result = await response.json();
          if (response.status === 401) {
            setData(null);
            clearDeviceCache();
          }
          if (!response.ok)
            throw new Error(result.error || "Could not load data.");
          setData(result);
          try {
            localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(result));
          } catch {
            /* Storage full or unavailable: only the next start is slower. */
          }
          // The server answered from cache and is fetching Notion now.
          if (result.refreshing && followUp < 3)
            setTimeout(
              () => {
                if (!signal?.aborted) void load(false, signal, followUp + 1);
              },
              3000 + followUp * 2000,
            );
        }
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof Error ? e.message : "Could not load data.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [mode],
  );
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    void load(false, controller.signal);
    const timer = setInterval(
      () => void load(false, controller.signal),
      300000,
    );
    const stopSaved = onRecordSaved(() => void load(false, controller.signal));
    return () => {
      controller.abort();
      clearInterval(timer);
      stopSaved();
    };
  }, [canRead, load]);
  const syncedIds = useMemo(
    () => new Set((data?.records ?? []).map((r) => r.id)),
    [data],
  );
  useEffect(() => {
    if (mode === "live" && data) reconcileRecords(syncedIds);
  }, [mode, data, syncedIds]);
  // Records still on their way to Notion are shown and counted right away.
  const allRecords = useMemo(
    () =>
      mode === "live"
        ? [...visibleRecords(outbox, syncedIds), ...(data?.records ?? [])]
        : (data?.records ?? []),
    [mode, outbox, syncedIds, data],
  );
  const baseRecords = useMemo(
    () => (scenario === "empty" ? [] : allRecords),
    [allRecords, scenario],
  );
  const records = useMemo(
    () => filterMaterial(baseRecords, material),
    [baseRecords, material],
  );
  const materials = [
    ...new Set(
      allRecords.map((r) => r.material).filter((m): m is string => Boolean(m)),
    ),
  ].sort((a, b) => a.localeCompare(b, "ja"));
  const subjects = useMemo(
    () => [...new Set(allRecords.map((r) => r.subject))].sort(),
    [allRecords],
  );
  let rangeError = "";
  let range = { start: today, end: today };
  if (today)
    try {
      range =
        period === "week"
          ? shiftedWeek(today, weekOffset)
          : periodRange(period, today, custom);
    } catch (e) {
      rangeError = (e as Error).message;
    }
  const summary = useMemo(
    () =>
      today && !rangeError
        ? aggregate(records, { start: range.start, end: range.end }, subject)
        : null,
    [records, range.start, range.end, subject, today, rangeError],
  );
  const orderedRecords = [...(summary?.records ?? [])].sort((a, b) =>
    recordSort === "time-desc"
      ? b.durationMinutes - a.durationMinutes || b.date.localeCompare(a.date)
      : recordSort === "time-asc"
        ? a.durationMinutes - b.durationMinutes || b.date.localeCompare(a.date)
        : recordSort === "date-asc"
          ? a.date.localeCompare(b.date) ||
            a.updatedAt.localeCompare(b.updatedAt)
          : b.date.localeCompare(a.date) ||
            b.updatedAt.localeCompare(a.updatedAt),
  );
  const goalWeekStart = today
    ? period === "week"
      ? shiftedWeek(today, weekOffset).start
      : periodRange("week", today).start
    : "";
  const allWeek = useMemo(
    () =>
      today
        ? aggregate(baseRecords, {
            start: goalWeekStart,
            end:
              goalWeekStart === periodRange("week", today).start
                ? today
                : addDays(goalWeekStart, 6),
          })
        : null,
    [baseRecords, today, goalWeekStart],
  );
  let previousRange = { start: "", end: "" };
  if (today && summary) {
    const shift = period === "week" ? 7 : summary.calendarDays;
    previousRange = {
      start: addDays(range.start, -shift),
      end: addDays(range.end, -shift),
    };
    if (period === "month") {
      const lastMonthEnd = addDays(range.start, -1);
      previousRange = {
        start: lastMonthEnd.slice(0, 7) + "-01",
        end:
          lastMonthEnd.slice(0, 7) +
          "-" +
          String(
            Math.min(Number(range.end.slice(8)), Number(lastMonthEnd.slice(8))),
          ).padStart(2, "0"),
      };
    }
  }
  const priorTotal =
    today && summary ? aggregate(records, previousRange, subject).total : 0;
  const displayedWeek = summary
    ? {
        current: summary,
        difference: summary.total - priorTotal,
        percent: priorTotal
          ? ((summary.total - priorTotal) / priorTotal) * 100
          : null,
      }
    : null;
  const periodLabel =
    period === "today"
      ? "Today"
      : period === "month"
        ? "This month"
        : period === "custom"
          ? "Selected period"
          : weekOffset < 0
            ? "Selected week"
            : "This week";
  const comparisonLabel =
    period === "today"
      ? "vs. yesterday"
      : period === "month"
        ? "vs. same days last month"
        : period === "custom"
          ? "vs. previous period"
          : "vs. same days last week";
  const isPastWeek = period === "week" && weekOffset < 0;
  const trend = useMemo(
    () =>
      today
        ? aggregate(
            records,
            {
              start: addDays(periodRange("week", today).start, -49),
              end: today,
            },
            subject,
          ).weekly
        : [],
    [records, today, subject],
  );
  // Today, this week and this month side by side in the main card, with the
  // same subject and material filters as the rest of the page.
  const quickTotals = useMemo(
    () =>
      today
        ? (["today", "week", "month"] as const).map((p) => ({
            period: p,
            label: p === "today" ? "Today" : p === "week" ? "Week" : "Month",
            minutes: aggregate(records, periodRange(p, today), subject).total,
          }))
        : [],
    [records, today, subject],
  );
  const shownError =
    scenario === "error"
      ? "Demo: could not reach Notion. Showing the last synced data."
      : error || data?.error;
  const issues = (data?.issues.length ?? 0) + (scenario === "issues" ? 2 : 0);
  const selectPeriod = (value: Period) => {
    setPeriod(value);
    if (value === "week") setWeekOffset(0);
    setPage(1);
    if (value === "custom" && !custom.start)
      setCustom({ start: addDays(today, -13), end: today });
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#overview">
        Skip to content
      </a>
      {authenticated && (
        <header className="study-header">
          <div className="study-account">
            <Link href="/widget">Phone widget</Link>
            <button
              className="logout"
              onClick={() => {
                clearDeviceCache();
                void signOut();
              }}
            >
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </header>
      )}
      <main id="overview" tabIndex={-1}>
        <div className="heading-row">
          <div>
            <h1>Study Log</h1>
          </div>
          {canRead && (
            <div className="page-actions">
              {(authenticated || mode === "demo") && (
                <ShareDialog demo={mode === "demo"} />
              )}
              <RecordDialog
                mode={mode}
                onSaved={(record) => {
                  if (record)
                    setData((current) =>
                      current
                        ? {
                            ...current,
                            records: [record, ...current.records],
                          }
                        : current,
                    );
                }}
              />
            </div>
          )}
        </div>
        {mode === "live" && canRead && <RecordOutbox items={outbox} />}
        {mode === "demo" && (
          <div className="demo-banner">
            <div>
              <span className="demo-tag">DEMO</span>
              <span>Sample study log</span>
            </div>
            <Link href="/">
              Connect yours <span aria-hidden>↗</span>
            </Link>
          </div>
        )}
        {!canRead ? (
          <section className="login-card">
            <span className="login-icon">
              <BookOpen size={32} />
            </span>
            <h2>Sign in</h2>
            {authReady ? (
              <button className="primary" onClick={() => void signIn("google")}>
                Sign in with Google
              </button>
            ) : (
              <div className="setup-notice">
                Google sign-in is not set up yet.
                <br />
                Until then, try the demo.
              </div>
            )}
            <a className="demo-link" href="/demo">
              Try the demo
            </a>
            <small>
              <ShieldCheck size={14} />
              Only allowed Google accounts can see real data.
            </small>
          </section>
        ) : (
          <>
            <section className="toolbar" aria-label="Filters">
              <div className="period-tabs">
                {PERIODS.map(([value, label]) => (
                  <button
                    key={value}
                    disabled={!today}
                    aria-pressed={period === value}
                    className={period === value ? "selected" : ""}
                    onClick={() => selectPeriod(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="toolbar-right">
                <label className="subject-select material-filter">
                  <span>Material</span>
                  <select
                    aria-label="Material"
                    value={material}
                    onChange={(e) => {
                      setMaterial(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All materials</option>
                    <option value="unset">No material</option>
                    {materials.map((name) => (
                      <option key={name} value={`book:${name}`}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="subject-select">
                  <span>Subject</span>
                  <select
                    aria-label="Subject"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All subjects</option>
                    {subjects.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="refresh-button"
                  onClick={() => void load(true)}
                  disabled={loading}
                >
                  <RefreshCw size={15} className={loading ? "spinning" : ""} />
                  {loading ? "Refreshing" : "Refresh"}
                </button>
              </div>
            </section>
            <div className="study-actions">
              {period === "week" && (
                <div className="week-navigation" aria-label="Week navigation">
                  <button
                    className="refresh-button"
                    aria-label="Previous week"
                    disabled={!today}
                    onClick={() => {
                      setWeekOffset(weekOffset - 1);
                      setPage(1);
                    }}
                  >
                    <ChevronLeft size={16} /> Prev
                  </button>
                  <span>
                    {range.start} 〜 {range.end}
                  </span>
                  <button
                    className="refresh-button"
                    aria-label="Next week"
                    disabled={weekOffset >= 0}
                    onClick={() => {
                      setWeekOffset(weekOffset + 1);
                      setPage(1);
                    }}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                  {weekOffset < 0 && (
                    <button
                      className="refresh-button"
                      onClick={() => {
                        setWeekOffset(0);
                        setPage(1);
                      }}
                    >
                      Back to this week
                    </button>
                  )}
                </div>
              )}
            </div>
            {period === "custom" && (
              <div className="custom-range">
                <label>
                  From
                  <input
                    type="date"
                    aria-label="From"
                    value={custom.start}
                    onChange={(e) => {
                      setCustom({ ...custom, start: e.target.value });
                      setPage(1);
                    }}
                  />
                </label>
                <span>—</span>
                <label>
                  To
                  <input
                    type="date"
                    aria-label="To"
                    value={custom.end}
                    onChange={(e) => {
                      setCustom({ ...custom, end: e.target.value });
                      setPage(1);
                    }}
                  />
                </label>
                <small>Up to 366 days</small>
              </div>
            )}
            {material !== "all" && (
              <div className="material-filter-note">
                Showing{" "}
                {material === "unset"
                  ? "records without a material"
                  : material.slice(5)}
                . The weekly goal still counts every material and subject.
                <button
                  className="refresh-button"
                  onClick={() => {
                    setMaterial("all");
                    setPage(1);
                  }}
                >
                  Clear material filter
                </button>
              </div>
            )}
            <div className="sync-line">
              <span>
                {loading
                  ? "Syncing…"
                  : data
                    ? `Synced ${new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" }).format(new Date(data.syncedAt))}`
                    : "Not synced"}
              </span>
              <span>Weeks start Monday · Asia/Tokyo</span>
            </div>
            {rangeError && (
              <div role="alert" className="notice error">
                {rangeError}
              </div>
            )}
            {shownError && (
              <div role="alert" className="notice error">
                {shownError}
                {data && <span> Keeping the last synced data.</span>}
              </div>
            )}
            {data?.stale && !shownError && (
              <div className="notice" role="status">
                Sync failed. Showing the last synced data.
              </div>
            )}
            {issues > 0 && (
              <div className="notice" role="status">
                Left out {issues} records with an invalid date or duration.
                Check them in Notion. The count covers every synced record.
              </div>
            )}
            {(data?.duplicates ?? 0) > 0 && (
              <div className="notice">
                Left out {data!.duplicates} duplicates and kept the latest
                version of each page.
              </div>
            )}
            {loading && !data ? (
              <div className="loading-state" role="status">
                <RefreshCw className="spinning" />
                Loading your study log…
              </div>
            ) : summary && displayedWeek && allWeek && data ? (
              <>
                <section className="stats-grid" aria-label="Summary">
                  <article className="stat-card featured">
                    <div className="featured-main">
                      <div className="stat-label">
                        <span>{periodLabel} · Study time</span>
                        <span className="stat-icon">
                          <Clock3 size={18} />
                        </span>
                      </div>
                      <div className="stat-value">
                        {Math.floor(displayedWeek.current.total / 60)}
                        <span>h</span>{" "}
                        {Number((displayedWeek.current.total % 60).toFixed(1))}
                        <span>m</span>
                      </div>
                      <div className="stat-foot">
                        {displayedWeek.current.records.length} records{" "}
                        <span className="tiny-dot" />{" "}
                        {subject === "all" ? "All subjects" : subject}
                      </div>
                    </div>
                    <dl className="quick-totals" aria-label="Totals">
                      {quickTotals.map((t) => (
                        <div
                          key={t.period}
                          className={
                            period === t.period && weekOffset === 0
                              ? "current"
                              : ""
                          }
                        >
                          <dt>{t.label}</dt>
                          <dd>{minutesLabel(t.minutes)}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                  <article className="stat-card">
                    <div className="stat-label">
                      <span>{periodLabel} · Days studied</span>
                      <span className="stat-icon">
                        <CalendarDays size={18} />
                      </span>
                    </div>
                    <div className="stat-value">
                      {displayedWeek.current.recordedDays}
                      <small>/ {displayedWeek.current.calendarDays} days</small>
                    </div>
                  </article>
                  <article className="stat-card">
                    <div className="stat-label">
                      <span>{comparisonLabel}</span>
                      <span className="stat-icon">
                        {displayedWeek.difference >= 0 ? (
                          <ArrowUpRight size={18} />
                        ) : (
                          <ArrowDownRight size={18} />
                        )}
                      </span>
                    </div>
                    <div className="stat-value difference">
                      {displayedWeek.difference > 0
                        ? "+"
                        : displayedWeek.difference < 0
                          ? "−"
                          : ""}
                      {Number(
                        (Math.abs(displayedWeek.difference) / 60).toFixed(1),
                      )}
                      <span>h</span>
                      {displayedWeek.percent !== null && (
                        <em>
                          {displayedWeek.percent > 0 ? "+" : ""}
                          {Math.round(displayedWeek.percent)}%
                        </em>
                      )}
                    </div>
                  </article>
                </section>
                {(period === "today" || period === "week") && (
                  <WeeklyGoal
                    total={allWeek.total}
                    data={data}
                    weekStart={goalWeekStart}
                    onSaved={(goal) => {
                      setData((current) =>
                        current
                          ? {
                              ...current,
                              goals: [
                                ...(current.goals ?? []).filter(
                                  (g) => g.weekStart !== goal.weekStart,
                                ),
                                goal,
                              ],
                            }
                          : current,
                      );
                    }}
                  />
                )}
                <div
                  className="section-heading"
                  id="study-report"
                  tabIndex={-1}
                >
                  <div>
                    <h2>
                      {isPastWeek
                        ? "Selected week"
                        : PERIODS.find(([p]) => p === period)?.[1]}
                      {" · Report"}
                    </h2>
                    <p>
                      {range.start} – {range.end} <span>·</span> Total{" "}
                      {minutesLabel(summary.total)}
                    </p>
                  </div>
                </div>
                {summary.records.length === 0 && (
                  <div className="empty-state">
                    <BookOpen size={28} />
                    <h3>No records in this period yet</h3>
                    <p>Try another period or subject.</p>
                  </div>
                )}
                <div className="charts-grid">
                  {range.start === range.end ? (
                    <HourlyChart
                      records={records}
                      date={range.start}
                      subject={subject}
                    />
                  ) : (
                    <section className="panel daily-panel">
                      <div className="panel-heading">
                        <div>
                          <h3>Daily study time</h3>
                        </div>
                        <span className="unit-tag">minutes</span>
                      </div>
                      <div className="chart-container">
                        <ResponsiveContainer
                          width="100%"
                          height="100%"
                          minWidth={0}
                        >
                          <BarChart
                            data={summary.daily}
                            margin={{
                              top: 15,
                              right: 6,
                              bottom: 0,
                              left: -24,
                            }}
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
                              minTickGap={22}
                            />
                            <YAxis
                              tickLine={false}
                              axisLine={false}
                              tick={{ fill: "var(--muted)", fontSize: 11 }}
                            />
                            <Tooltip
                              cursor={{ fill: "var(--subtle)", radius: 8 }}
                              formatter={(value) => `${value} min`}
                            />
                            {summary.breakdown.map((s) => (
                              <Bar
                                key={s.name}
                                dataKey={s.name}
                                stackId="study"
                                isAnimationActive={false}
                                fill={s.color}
                                stroke="var(--surface)"
                                strokeWidth={2}
                                radius={6}
                                maxBarSize={30}
                              />
                            ))}
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="chart-legend">
                        {summary.breakdown.map((s) => (
                          <span key={s.name}>
                            <i style={{ background: s.color }} />
                            {s.name}
                          </span>
                        ))}
                      </div>
                      <details className="data-details">
                        <summary>Show daily numbers</summary>
                        <div className="table-scroll">
                          <table>
                            <caption className="sr-only">
                              Daily study time (minutes)
                            </caption>
                            <thead>
                              <tr>
                                <th>Date</th>
                                {summary.breakdown.map((s) => (
                                  <th key={s.name}>{s.name}</th>
                                ))}
                                <th>Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {summary.daily.map((d) => (
                                <tr key={d.date}>
                                  <td>{d.date}</td>
                                  {summary.breakdown.map((s) => (
                                    <td key={s.name}>
                                      {d.recorded
                                        ? String(
                                            (d as Record<string, unknown>)[
                                              s.name
                                            ] ?? 0,
                                          )
                                        : "—"}
                                    </td>
                                  ))}
                                  <td>
                                    {d.recorded
                                      ? `${d.total} min`
                                      : "No record"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    </section>
                  )}
                  <section className="panel subject-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>By subject</h3>
                      </div>
                    </div>
                    <div className="donut-wrap">
                      <ResponsiveContainer
                        width="100%"
                        height={190}
                        minWidth={0}
                      >
                        <PieChart accessibilityLayer>
                          <Pie
                            data={summary.breakdown}
                            dataKey="minutes"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="70%"
                            outerRadius="90%"
                            isAnimationActive={false}
                            paddingAngle={4}
                            cornerRadius={8}
                            stroke="none"
                          >
                            {summary.breakdown.map((s) => (
                              <Cell key={s.name} fill={s.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => `${value} min`} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="donut-label">
                        <span>Total</span>
                        <strong>
                          {Number((summary.total / 60).toFixed(1))}
                          <small>h</small>
                        </strong>
                      </div>
                    </div>
                    <ul className="subject-list">
                      {summary.breakdown.map((s) => (
                        <li key={s.name}>
                          <span>
                            <i style={{ background: s.color }} />
                            {s.name}
                          </span>
                          <strong>{minutesLabel(s.minutes)}</strong>
                          <small>{s.share.toFixed(1)}%</small>
                        </li>
                      ))}
                    </ul>
                    {summary.breakdown.length === 0 && (
                      <p className="muted centered">No records to break down</p>
                    )}
                  </section>
                  <div className="period-average">
                    <span>Average per study day</span>
                    <strong>
                      {summary.recordedDays
                        ? minutesLabel(summary.total / summary.recordedDays)
                        : "No records"}
                    </strong>
                    <span>
                      {summary.recordedDays} days studied in this period
                    </span>
                  </div>
                </div>
                <section
                  className="panel records-panel"
                  id="records"
                  tabIndex={-1}
                >
                  <div className="panel-heading">
                    <div>
                      <h3>
                        Records{" "}
                        <span className="count-badge">
                          {summary.records.length}
                        </span>
                      </h3>
                    </div>
                    <label className="record-sort">
                      Sort
                      <select
                        aria-label="Record order"
                        value={recordSort}
                        onChange={(e) => {
                          setRecordSort(e.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="date-desc">Newest first</option>
                        <option value="date-asc">Oldest first</option>
                        <option value="time-desc">Longest first</option>
                        <option value="time-asc">Shortest first</option>
                      </select>
                    </label>
                  </div>
                  <div className="record-table-wrap">
                    <table className="record-table" role="table">
                      <caption className="sr-only">Study records</caption>
                      <thead role="rowgroup">
                        <tr role="row">
                          <th role="columnheader">Date</th>
                          <th role="columnheader">Subject</th>
                          <th role="columnheader">What you studied</th>
                          <th role="columnheader">Time</th>
                          <th role="columnheader">
                            <span className="sr-only">Source page</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody role="rowgroup">
                        {orderedRecords
                          .slice((page - 1) * 15, page * 15)
                          .map((r) => (
                            <tr key={r.id} role="row">
                              <td
                                role="cell"
                                className="record-date"
                                data-label="Date"
                              >
                                {r.date.slice(5).replace("-", "/")}
                              </td>
                              <td role="cell">
                                <span
                                  className="subject-badge"
                                  style={{
                                    color: subjectColor(r.subject),
                                  }}
                                >
                                  {r.subject}
                                </span>
                              </td>
                              <td role="cell" className="record-title">
                                <strong>{r.title}</strong>
                                <span className="record-material">
                                  {r.material || "No material"}
                                </span>
                                {r.unit && <small>{r.unit}</small>}
                              </td>
                              <td role="cell" className="record-time">
                                {minutesLabel(r.durationMinutes)}
                                {r.recordedDurationMinutes !== undefined && (
                                  <small className="range-time">
                                    in this period (full record:
                                    {minutesLabel(r.recordedDurationMinutes)}）
                                  </small>
                                )}
                              </td>
                              <td role="cell">
                                {r.notionUrl ? (
                                  <a
                                    className="notion-link"
                                    href={r.notionUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label={`Open ${r.title} in Notion`}
                                  >
                                    <ExternalLink size={15} />
                                  </a>
                                ) : (
                                  <span className="sample-label">Sample</span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {summary.records.length === 0 && (
                    <p className="empty-records">
                      No records match these filters.
                    </p>
                  )}
                  <div className="pagination">
                    <span>
                      {summary.records.length} records ·{" "}
                      {summary.records.length
                        ? `${(page - 1) * 15 + 1}–${Math.min(page * 15, summary.records.length)}`
                        : "0"}
                    </span>
                    <div>
                      <button
                        aria-label="Previous page"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <span>
                        {page} /{" "}
                        {Math.max(1, Math.ceil(summary.records.length / 15))}
                      </span>
                      <button
                        aria-label="Next page"
                        disabled={page * 15 >= summary.records.length}
                        onClick={() => setPage(page + 1)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </section>
                <MaterialRanking
                  records={baseRecords}
                  range={range}
                  subject={subject}
                  onSelect={(value) => {
                    setMaterial(value);
                    setPage(1);
                    document.getElementById("overview")?.focus();
                  }}
                />
                <StudyCalendar
                  records={records}
                  month={calendarMonth || today.slice(0, 7)}
                  onMonth={setCalendarMonth}
                  subject={subject}
                  today={today}
                  selectedDate={
                    range.start === range.end ? range.start : undefined
                  }
                  onDay={(date) => {
                    setCustom({ start: date, end: date });
                    setPeriod("custom");
                    setPage(1);
                    requestAnimationFrame(() =>
                      document.getElementById("study-report")?.focus(),
                    );
                  }}
                />
                <section
                  id="weekly"
                  tabIndex={-1}
                  className="panel weekly-panel"
                >
                  <div className="panel-heading">
                    <div>
                      <h3>Weekly trend</h3>
                      <p>Last 8 weeks · this week so far</p>
                    </div>
                    <span className="unit-tag">minutes</span>
                  </div>
                  <div className="weekly-chart">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                      minWidth={0}
                    >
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
                          <linearGradient
                            id="trend-fill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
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
                          tickFormatter={(v) =>
                            String(v).slice(5).replace("-", "/")
                          }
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
                            <td>
                              {w.recorded
                                ? minutesLabel(w.minutes)
                                : "No record"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </section>
              </>
            ) : !loading && error ? (
              <div className="empty-state">
                <h3>Could not load data</h3>
                <p>
                  Check the connection settings and press Refresh to try again.
                </p>
              </div>
            ) : null}
            {mode === "demo" && (
              <details className="demo-tools">
                <summary>Demo states</summary>
                <label>
                  State
                  <select
                    aria-label="Demo state"
                    value={scenario}
                    onChange={(e) => {
                      setScenario(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="normal">Normal</option>
                    <option value="empty">No records</option>
                    <option value="error">Sync error (with last data)</option>
                    <option value="issues">Invalid data warning</option>
                  </select>
                </label>
                <small>This only changes how the sample data is shown.</small>
              </details>
            )}
          </>
        )}
        <footer>
          <span>
            Saved in Notion <span className="footer-dot">·</span>{" "}
            {mode === "demo" ? "Demo" : "Personal"}
          </span>
        </footer>
      </main>
    </div>
  );
}
