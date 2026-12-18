"use client";
import { RefreshCw } from "lucide-react";
import {
  aggregate,
  periodRange,
  type Period,
  type StudyRecord,
} from "@/lib/study";

// Today, this week and this month on one screen: only the totals, every
// subject and material counted.
const TOTALS: [Exclude<Period, "custom">, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
];

function shortDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

type Props = {
  records: StudyRecord[];
  today: string;
  loading: boolean;
  syncedAt?: string;
  error?: string;
  onRefresh: () => void;
};

export default function StudyTotals({
  records,
  today,
  loading,
  syncedAt,
  error,
  onRefresh,
}: Props) {
  if (!today || (loading && !syncedAt))
    return (
      <div className="loading-state" role="status">
        <RefreshCw className="spinning" />
        Loading your study log…
      </div>
    );
  return (
    <>
      <div className="sync-line totals-sync">
        <span>
          {loading
            ? "Syncing…"
            : syncedAt
              ? `Synced ${new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" }).format(new Date(syncedAt))}`
              : "Not synced"}
        </span>
        <button
          className="refresh-button"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "spinning" : ""} />
          {loading ? "Refreshing" : "Refresh"}
        </button>
      </div>
      {error && (
        <div role="alert" className="notice error">
          {error}
          {syncedAt && <span> Keeping the last synced data.</span>}
        </div>
      )}
      <section className="totals-grid" aria-label="Study totals">
        {TOTALS.map(([period, label]) => {
          const range = periodRange(period, today);
          const result = aggregate(records, range);
          return (
            <article
              key={period}
              className={`totals-card${period === "today" ? " featured" : ""}`}
              aria-label={`${label} study time`}
            >
              <div className="totals-label">
                <span>{label}</span>
                <span className="totals-range">
                  {range.start === range.end
                    ? shortDate(range.start)
                    : `${shortDate(range.start)} – ${shortDate(range.end)}`}
                </span>
              </div>
              <div className="totals-value">
                {Math.floor(result.total / 60)}
                <span>h</span> {Number((result.total % 60).toFixed(1))}
                <span>m</span>
              </div>
              <div className="totals-foot">
                {result.records.length} records
                {period !== "today" && (
                  <>
                    {" "}
                    <span className="tiny-dot" /> {result.recordedDays}/
                    {result.calendarDays} days
                  </>
                )}
              </div>
            </article>
          );
        })}
      </section>
      <p className="totals-note">
        All subjects and materials · Weeks start Monday · Asia/Tokyo
      </p>
    </>
  );
}
