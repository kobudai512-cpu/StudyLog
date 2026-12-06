// Dot-matrix charts: every value is drawn as a column or field of dots,
// in the same black & white language as the Android widget.
import type { CSSProperties } from "react";
import { minutesLabel, subjectDot } from "@/lib/study";

export type DotSegment = { name: string; minutes: number };
export type DotColumn = {
  key: string;
  label: string;
  title: string;
  segments: DotSegment[];
  muted?: boolean;
};

// Smallest round number of minutes at or above the largest column.
function niceMax(value: number) {
  if (value <= 0) return 60;
  const steps = [30, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720, 900];
  return steps.find((s) => s >= value) ?? Math.ceil(value / 300) * 300;
}

// Split `count` dots between segments by cumulative rounding, so the
// segments always add up to the column total.
function allocate(segments: DotSegment[], unit: number) {
  let cumulative = 0;
  let drawn = 0;
  return segments.map((s) => {
    cumulative += s.minutes;
    const until = Math.round(cumulative / unit);
    const dots = Math.max(0, until - drawn);
    drawn = until;
    return dots;
  });
}

export function DotColumns({
  columns,
  rows = 16,
  labelEvery = 1,
  label,
}: {
  columns: DotColumn[];
  rows?: number;
  labelEvery?: number;
  label: string;
}) {
  const totals = columns.map((c) =>
    c.segments.reduce((sum, s) => sum + s.minutes, 0),
  );
  const max = niceMax(Math.max(0, ...totals));
  const unit = max / rows;
  return (
    <div
      className="dot-columns"
      role="img"
      aria-label={label}
      style={
        {
          "--rows": rows,
          "--cols": columns.length,
        } as CSSProperties
      }
    >
      <span className="dot-scale" aria-hidden>
        {minutesLabel(max)}
      </span>
      <div className="dot-plot" aria-hidden>
        {columns.map((c, i) => {
          const counts = allocate(c.segments, unit);
          const total = totals[i];
          // A short session still leaves a visible trace.
          if (total > 0 && !counts.some((n) => n > 0)) {
            const biggest = c.segments.reduce<number>(
              (best, s, j) => (s.minutes > c.segments[best].minutes ? j : best),
              0,
            );
            counts[biggest] = 1;
          }
          return (
            <div
              key={c.key}
              className={`dot-column${c.muted ? " muted" : ""}`}
              tabIndex={total > 0 ? 0 : -1}
              title={c.title}
            >
              <div className="dot-stack">
                {c.segments.flatMap((s, j) =>
                  Array.from({ length: counts[j] }, (_, k) => (
                    <i key={`${s.name}-${k}`} style={subjectDot(s.name)} />
                  )),
                )}
              </div>
              <span className="dot-tip">{c.title}</span>
              <span className="dot-label">
                {i % labelEvery === 0 ? c.label : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 100 dots = 100%. Each subject fills its share of the field.
export function DotField({
  items,
  dots = 100,
  label,
}: {
  items: DotSegment[];
  dots?: number;
  label: string;
}) {
  const total = items.reduce((sum, s) => sum + s.minutes, 0);
  const counts = total ? allocate(items, total / dots) : [];
  const filled = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="dot-field" role="img" aria-label={label}>
      {items.flatMap((s, j) =>
        Array.from({ length: counts[j] ?? 0 }, (_, k) => (
          <i key={`${s.name}-${k}`} style={subjectDot(s.name)} />
        )),
      )}
      {Array.from({ length: dots - filled }, (_, k) => (
        <i key={`empty-${k}`} className="empty" />
      ))}
    </div>
  );
}

// A single row of dots for a percentage (goal progress).
export function DotMeter({
  percent,
  dots = 40,
  label,
}: {
  percent: number;
  dots?: number;
  label: string;
}) {
  const on = Math.min(dots, Math.round((Math.max(0, percent) / 100) * dots));
  return (
    <div
      className="dot-meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(100, percent))}
      style={{ "--dots": dots } as CSSProperties}
    >
      {Array.from({ length: dots }, (_, k) => (
        <i key={k} className={k < on ? "on" : undefined} />
      ))}
    </div>
  );
}

// Doto draws "." as a small cross; show the decimal point as a plain dot.
export function DotNumber({ value }: { value: string | number }) {
  const [whole, fraction] = String(value).split(".");
  return (
    <>
      {whole}
      {fraction !== undefined && (
        <>
          <span className="dot-point">.</span>
          {fraction}
        </>
      )}
    </>
  );
}
