"use client";
import { useSessionRenewal } from "./use-session-renewal";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signIn, signOut } from "next-auth/react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  DailyChart,
  HourlyChart,
  StudyCalendar,
  StudyHeatmap,
  SubjectList,
  WeeklyGoal,
  WeeklyTrend,
} from "./study-features";
import { shiftedWeek } from "@/lib/study-features";
import EditDialog, { type EditDialogHandle } from "./edit-dialog";
import LogScreen from "./log-screen";
import RecordDialog, {
  ActiveTimer,
  type RecordDialogHandle,
} from "./record-dialog";
import ScreenPager from "./screen-pager";
import StoryEntry from "./story-entry";
import TimelineScreen from "./timeline-screen";
import RecordOutbox from "./record-outbox";
import {
  onRecordSaved,
  reconcileRecords,
  useRecordOutbox,
} from "./use-record-outbox";
import { visibleRecords } from "@/lib/record-outbox";
import { withEdits, type LocalEdit } from "@/lib/record-edit";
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
  rangeLabel,
  tokyoDate,
  type Period,
  type StudyRecord,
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

const SYNC_TIME = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tokyo",
});

type Props = {
  mode: "demo" | "live";
  authenticated: boolean;
  authReady: boolean;
};
// The last name is for a phone, where the filter button shares the row.
const PERIODS: [Period, string, string][] = [
  ["today", "Today", "Today"],
  ["week", "This week", "Week"],
  ["month", "This month", "Month"],
  ["custom", "Custom", "Custom"],
];
export default function Dashboard({ mode, authenticated, authReady }: Props) {
  useSessionRenewal(authenticated);
  const [data, setData] = useState<StudyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<Period>("week");
  const [material, setMaterial] = useState("all");
  const [subject, setSubject] = useState("all");
  const [today, setToday] = useState("");
  const [custom, setCustom] = useState({ start: "", end: "" });
  const [scenario, setScenario] = useState("normal");
  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [edits, setEdits] = useState<Record<string, LocalEdit>>({});
  const canRead = mode === "demo" || authenticated;
  const outbox = useRecordOutbox();
  const recordDialog = useRef<RecordDialogHandle>(null);
  const editDialog = useRef<EditDialogHandle>(null);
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
  const allRecords = useMemo(() => {
    const synced = data ? withEdits(data.records, edits, data.syncedAt) : [];
    return mode === "live"
      ? [...visibleRecords(outbox, syncedIds), ...synced]
      : synced;
  }, [mode, outbox, syncedIds, data, edits]);
  const canEdit = useCallback(
    (r: StudyRecord) => syncedIds.has(r.id),
    [syncedIds],
  );
  const editRecord = useCallback(
    (r: StudyRecord) => editDialog.current?.open(r),
    [],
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
  const priorTotal = useMemo(
    () =>
      today && previousRange.start
        ? aggregate(records, previousRange, subject).total
        : 0,
    // previousRange is rebuilt on every render; its dates are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [records, previousRange.start, previousRange.end, subject, today],
  );
  const difference = summary ? summary.total - priorTotal : 0;
  const percent = priorTotal ? (difference / priorTotal) * 100 : null;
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
  const comparedWith =
    period === "today"
      ? "yesterday"
      : period === "month"
        ? "the same days last month"
        : period === "custom"
          ? range.start === range.end
            ? "the day before"
            : "the period before"
          : weekOffset < 0
            ? "the week before"
            : "the same days last week";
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
  // Each period button carries its own total, with the same subject and
  // material filters as the rest of the page.
  const totals = useMemo<Partial<Record<Period, string>>>(
    () =>
      today
        ? Object.fromEntries(
            (["today", "week", "month"] as const).map((p) => [
              p,
              minutesLabel(
                aggregate(records, periodRange(p, today), subject).total,
              ),
            ]),
          )
        : {},
    [records, today, subject],
  );
  const shownError =
    scenario === "error"
      ? "Demo: could not reach Notion. Showing the last synced data."
      : error || data?.error;
  const issues = (data?.issues.length ?? 0) + (scenario === "issues" ? 2 : 0);
  const filtersOn = Number(material !== "all") + Number(subject !== "all");
  const selectPeriod = (value: Period) => {
    setPeriod(value);
    if (value === "week") setWeekOffset(0);
    if (value === "custom" && !custom.start)
      setCustom({ start: addDays(today, -13), end: today });
  };

  const report = (
    <>
      <main id="overview" tabIndex={-1}>
        {mode === "live" && canRead && <RecordOutbox items={outbox} />}
        {mode === "demo" && (
          <div className="demo-banner">
            <span>Sample study log</span>
            <Link href="/">Connect yours</Link>
          </div>
        )}
        {!canRead ? (
          <section className="login-card">
            <h2>See your hours light up</h2>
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
            <StoryEntry records={baseRecords} goals={data?.goals ?? []} />
            <section className="toolbar" aria-label="Filters">
              <div className="period-tabs">
                {PERIODS.map(([value, label, short]) => (
                  <button
                    key={value}
                    disabled={!today}
                    aria-label={label}
                    aria-describedby={`total-${value}`}
                    aria-pressed={period === value}
                    className={period === value ? "selected" : ""}
                    onClick={() => selectPeriod(value)}
                  >
                    <span>
                      <span className="wide-only">{label}</span>
                      <span className="phone-only">{short}</span>
                    </span>
                    <span id={`total-${value}`}>
                      {totals[value] ?? (value === "custom" ? "Dates" : "–")}
                    </span>
                  </button>
                ))}
              </div>
              <button
                className={`refresh-button icon-only filter-toggle${filtersOn ? " is-on" : ""}`}
                aria-label={filtersOn ? `Filters, ${filtersOn} on` : "Filters"}
                aria-expanded={filtersOpen}
                aria-controls="report-filters"
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <SlidersHorizontal size={20} />
              </button>
              <div
                id="report-filters"
                className={`toolbar-right${filtersOpen ? " is-open" : ""}`}
              >
                <select
                  aria-label="Material"
                  value={material}
                  onChange={(e) => {
                    setMaterial(e.target.value);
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
                <select
                  aria-label="Subject"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                  }}
                >
                  <option value="all">All subjects</option>
                  {subjects.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="refresh-button icon-only"
                  aria-label="Refresh"
                  title="Refresh"
                  onClick={() => void load(true)}
                  disabled={loading}
                >
                  <RefreshCw size={16} className={loading ? "spinning" : ""} />
                </button>
              </div>
            </section>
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
                    }}
                  />
                </label>
                <small>Up to 366 days</small>
              </div>
            )}
            {/* With the choices folded away, a phone still says what is counted. */}
            {subject !== "all" && !filtersOpen && (
              <div className="material-filter-note phone-only">
                Showing {subject}
                <button
                  className="refresh-button"
                  onClick={() => setSubject("all")}
                >
                  Show all subjects
                </button>
              </div>
            )}
            {material !== "all" && (
              <div className="material-filter-note">
                Showing{" "}
                {material === "unset"
                  ? "records without a material"
                  : material.slice(5)}
                . The weekly goal still counts everything.
                <button
                  className="refresh-button"
                  onClick={() => {
                    setMaterial("all");
                  }}
                >
                  Show all materials
                </button>
              </div>
            )}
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
            ) : summary && allWeek && data ? (
              <>
                <section
                  className="hero"
                  id="study-report"
                  tabIndex={-1}
                  aria-label="Summary"
                >
                  <div>
                    <div className="hero-period">
                      <h2>{periodLabel}</h2>
                      {period === "week" ? (
                        <div
                          className="week-navigation"
                          aria-label="Week navigation"
                        >
                          <button
                            className="refresh-button icon-only"
                            aria-label="Previous week"
                            onClick={() => setWeekOffset(weekOffset - 1)}
                          >
                            <ChevronLeft size={20} />
                          </button>
                          <span>{rangeLabel(range)}</span>
                          <button
                            className="refresh-button icon-only"
                            aria-label="Next week"
                            disabled={weekOffset >= 0}
                            onClick={() => setWeekOffset(weekOffset + 1)}
                          >
                            <ChevronRight size={20} />
                          </button>
                          {weekOffset < 0 && (
                            <button
                              className="refresh-button"
                              onClick={() => setWeekOffset(0)}
                            >
                              Back to this week
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="week-navigation">
                          {rangeLabel(range)}
                        </span>
                      )}
                    </div>
                    <p className="hero-total">
                      {Math.floor(summary.total / 60)}
                      <span>h</span>
                      {Number((summary.total % 60).toFixed(1))}
                      <span>m</span>
                    </p>
                    <p className="hero-compare">
                      {difference === 0 ? (
                        "The same as "
                      ) : (
                        <>
                          <strong>
                            {minutesLabel(Math.abs(difference))}{" "}
                            {difference > 0 ? "more" : "less"}
                          </strong>{" "}
                          than{" "}
                        </>
                      )}
                      {comparedWith}
                      {percent !== null &&
                        difference !== 0 &&
                        ` (${percent > 0 ? "+" : "−"}${Math.abs(Math.round(percent))}%)`}
                    </p>
                    <dl className="hero-facts">
                      <div>
                        <dt>Days studied</dt>
                        <dd>
                          {summary.recordedDays} of {summary.calendarDays}
                        </dd>
                      </div>
                      <div>
                        <dt>Records</dt>
                        <dd>{summary.records.length}</dd>
                      </div>
                      <div>
                        <dt>Per study day</dt>
                        <dd>
                          {summary.recordedDays
                            ? minutesLabel(
                                Math.round(
                                  summary.total / summary.recordedDays,
                                ),
                              )
                            : "–"}
                        </dd>
                      </div>
                    </dl>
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
                  </div>
                  {summary.records.length === 0 ? (
                    <div className="empty-state">
                      <h2>No records in this period yet</h2>
                      <p>Log what you study, or pick another period.</p>
                    </div>
                  ) : range.start === range.end ? (
                    <HourlyChart
                      records={records}
                      date={range.start}
                      subject={subject}
                    />
                  ) : (
                    <DailyChart summary={summary} />
                  )}
                </section>
                <div className="panel-pair">
                  <SubjectList summary={summary} />
                  <MaterialRanking
                    records={baseRecords}
                    range={range}
                    subject={subject}
                    onSelect={(value) => {
                      setMaterial(value);
                      document.getElementById("overview")?.focus();
                    }}
                  />
                </div>
                <StudyHeatmap
                  records={records}
                  subject={subject}
                  today={today}
                  selectedDate={
                    range.start === range.end ? range.start : undefined
                  }
                  onDay={(date) => {
                    setCustom({ start: date, end: date });
                    setPeriod("custom");
                    requestAnimationFrame(() =>
                      document.getElementById("study-report")?.focus(),
                    );
                  }}
                />
                <div className="panel-pair wide-first">
                  <StudyCalendar
                    records={records}
                    posterRecords={baseRecords}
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
                      requestAnimationFrame(() =>
                        document.getElementById("study-report")?.focus(),
                      );
                    }}
                  />
                  <WeeklyTrend trend={trend} />
                </div>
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
            Saved in Notion
            {canRead &&
              (loading
                ? ", syncing now"
                : data
                  ? `, synced ${SYNC_TIME.format(new Date(data.syncedAt))}`
                  : ", not synced yet")}
          </span>
          {canRead && (
            <div className="footer-actions">
              <ShareDialog demo={mode === "demo"} />
              {authenticated && (
                <>
                  <Link className="refresh-button" href="/widget">
                    Phone widget
                  </Link>
                  <button
                    className="refresh-button"
                    onClick={() => {
                      clearDeviceCache();
                      void signOut();
                    }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </>
              )}
            </div>
          )}
        </footer>
      </main>
    </>
  );
  return (
    <div className={canRead ? "app-shell has-screens" : "app-shell"}>
      <a className="skip-link" href="#overview">
        Skip to content
      </a>
      {canRead ? (
        <>
          <ScreenPager
            actions={
              <>
                <h1 className="sr-only">Study Log</h1>
                <ActiveTimer
                  mode={mode}
                  onStop={() => recordDialog.current?.openFromTimer()}
                />
              </>
            }
            report={report}
            log={
              <LogScreen
                mode={mode}
                records={allRecords}
                onLog={(preset) => recordDialog.current?.open(preset)}
              />
            }
            timeline={
              <TimelineScreen
                records={allRecords}
                canEdit={canEdit}
                onEdit={editRecord}
              />
            }
          />
          <EditDialog
            ref={editDialog}
            mode={mode}
            onSaved={(edit) => {
              setEdits((current) => ({ ...current, [edit.record.id]: edit }));
              if (mode === "live") void load();
            }}
          />
          <RecordDialog
            ref={recordDialog}
            mode={mode}
            onSaved={(record) => {
              if (record)
                setData((current) =>
                  current
                    ? { ...current, records: [record, ...current.records] }
                    : current,
                );
            }}
          />
        </>
      ) : (
        <>
          <header className="app-bar">
            <h1>Study Log</h1>
          </header>
          {report}
        </>
      )}
    </div>
  );
}
