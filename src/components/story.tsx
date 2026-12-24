"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { buildStory, STORY_DAY, type StoryData } from "@/lib/story";
import {
  minutesLabel,
  type StudyRecord,
  type WeeklyStudyGoal,
} from "@/lib/study";

type Tone = "navy" | "sand" | "slate" | "rose" | "mint";
type Slide = {
  id: string;
  tone: Tone;
  seconds?: number;
  color?: string;
  body: ReactNode;
};

const WEEKDAYS = [
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
  "Sundays",
];
const dateLabel = (date: string, year = true) =>
  new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
const number = (value: number) => Math.round(value).toLocaleString("en-US");
const plural = (value: number, word: string) =>
  `${number(value)} ${word}${Math.round(value) === 1 ? "" : "s"}`;
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 1800));
      setShown(value * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden>{number(shown)}</span>
      <span className="sr-only">{number(value)}</span>
    </>
  );
}

function Big({ value, unit }: { value: number; unit: string }) {
  return (
    <p className="story-big">
      <CountUp value={value} />
      <small>{unit}</small>
    </p>
  );
}

function Columns({
  values,
  labels,
  best,
}: {
  values: number[];
  labels: string[];
  best: number;
}) {
  const max = Math.max(...values);
  return (
    <div className="story-columns" aria-hidden>
      {values.map((value, i) => (
        <div key={i} className={i === best ? "best" : ""}>
          <span>
            <i
              style={
                {
                  height: `${(value / max) * 100}%`,
                  "--i": i,
                } as CSSProperties
              }
            />
          </span>
          <small>{labels[i]}</small>
        </div>
      ))}
    </div>
  );
}

function Ranking({
  items,
}: {
  items: { name: string; minutes: number; color?: string }[];
}) {
  return (
    <ol className="story-ranking">
      {items.map((item, i) => (
        <li key={item.name} style={{ "--i": i } as CSSProperties}>
          <div>
            <strong>{item.name}</strong>
            <span>{minutesLabel(Math.round(item.minutes))}</span>
          </div>
          <i
            style={{
              width: `${(item.minutes / items[0].minutes) * 100}%`,
              background: item.color,
            }}
          />
        </li>
      ))}
    </ol>
  );
}

function slidesFor(s: StoryData): Slide[] {
  const slides: Slide[] = [];
  const push = (when: boolean, slide: () => Slide) => {
    if (when) slides.push(slide());
  };
  const text = (kicker: string, title: ReactNode, rest?: ReactNode) => (
    <>
      <p className="story-kicker">{kicker}</p>
      <h2>{title}</h2>
      {rest}
    </>
  );
  const columns = Math.max(10, Math.ceil(Math.sqrt(s.days.length * 0.7)));
  const top = s.subjects[0];
  const bestWeekday = s.weekdays.indexOf(Math.max(...s.weekdays));

  slides.push({
    id: "opening",
    tone: "navy",
    body: text(
      dateLabel(s.today),
      <>Tomorrow is the day.</>,
      <p className="story-line">
        Before that, take a few minutes. This is everything you did to get here.
      </p>,
    ),
  });
  slides.push({
    id: "first",
    tone: "slate",
    body: text(
      "It started here",
      dateLabel(s.first.date),
      <>
        <div className="story-note">
          <small>{s.first.subject}</small>
          <strong>{s.first.title || s.first.material || "Study"}</strong>
          <span>{minutesLabel(s.first.durationMinutes)}</span>
        </div>
        <p className="story-line">The first thing you ever logged.</p>
      </>,
    ),
  });
  slides.push({
    id: "total",
    tone: "sand",
    body: text(
      "Since then, you studied for",
      <Big value={s.total / 60} unit={s.total >= 90 ? "hours" : "hour"} />,
      <p className="story-line">
        In {plural(s.sessions, "session")}, one after another.
      </p>,
    ),
  });
  push(s.total >= 2880, () => ({
    id: "scale",
    tone: "navy",
    body: text(
      "To put that another way",
      <>{plural(Math.floor(s.total / 1440), "full day")}, without sleep.</>,
      <p className="story-line">
        Or {number(Math.floor(s.total / 50))} school lessons of 50 minutes.
      </p>,
    ),
  }));
  slides.push({
    id: "days",
    tone: "navy",
    seconds: 10,
    body: text(
      "Every single day",
      <>You showed up on {plural(s.studiedDays, "day")}.</>,
      <>
        <div
          className="story-days"
          aria-hidden
          style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
        >
          {s.days.map((d) => (
            <i key={d.date} data-level={d.level} />
          ))}
        </div>
        <p className="story-line">
          Each dot is one day, from {dateLabel(s.firstDate)} to today.
        </p>
      </>,
    ),
  });
  push(s.streak.days >= 3, () => ({
    id: "streak",
    tone: "rose",
    body: text(
      "Your longest streak",
      <Big value={s.streak.days} unit="days in a row" />,
      <p className="story-line">
        {dateLabel(s.streak.start)} – {dateLabel(s.streak.end)}
      </p>,
    ),
  }));
  push(s.subjects.length > 1, () => ({
    id: "subjects",
    tone: "navy",
    seconds: 9,
    body: text(
      "Where the hours went",
      <>{top.name} came first.</>,
      <Ranking items={s.subjects.slice(0, 6)} />,
    ),
  }));
  s.subjects.slice(0, 5).forEach((subject, i) =>
    slides.push({
      id: `subject-${subject.name}`,
      tone: "navy",
      color: subject.color,
      body: text(
        `Subject ${i + 1}`,
        <>
          {subject.name}
          <Big
            value={
              subject.minutes >= 60 ? subject.minutes / 60 : subject.minutes
            }
            unit={
              subject.minutes >= 90
                ? "hours"
                : subject.minutes >= 60
                  ? "hour"
                  : "minutes"
            }
          />
        </>,
        <>
          <p className="story-line">
            {plural(subject.sessions, "session")} on{" "}
            {plural(subject.days, "day")}, since {dateLabel(subject.first)}.
          </p>
          {subject.material && (
            <div className="story-note">
              <small>Most used</small>
              <strong>{subject.material.name}</strong>
              <span>{minutesLabel(Math.round(subject.material.minutes))}</span>
            </div>
          )}
        </>,
      ),
    }),
  );
  push(s.materials.length > 1, () => ({
    id: "materials",
    tone: "slate",
    seconds: 9,
    body: text(
      "The books that came with you",
      <>You kept coming back to them.</>,
      <Ranking items={s.materials.slice(0, 5)} />,
    ),
  }));
  push(Boolean(s.hours), () => ({
    id: "hours",
    tone: "navy",
    seconds: 9,
    body: text(
      "Around the clock",
      s.dayPart.name === "daytime" ? (
        <>You studied most in the daytime.</>
      ) : (
        <>You are a {s.dayPart.name} person.</>
      ),
      <>
        <Columns
          values={s.hours!}
          labels={s.hours!.map((_, h) => (h % 6 === 0 ? `${h}:00` : ""))}
          best={s.hours!.indexOf(Math.max(...s.hours!))}
        />
        <p className="story-line">
          {minutesLabel(Math.round(s.dayPart.minutes))} of{" "}
          {s.dayPart.name === "daytime" ? "daytime" : s.dayPart.name} study.
        </p>
      </>,
    ),
  }));
  push(s.days.length >= 14, () => ({
    id: "weekdays",
    tone: "mint",
    body: text(
      "Your strongest day of the week",
      <>{WEEKDAYS[bestWeekday]}.</>,
      <Columns
        values={s.weekdays}
        labels={WEEKDAYS.map((day) => day.slice(0, 3))}
        best={bestWeekday}
      />,
    ),
  }));
  slides.push({
    id: "best-day",
    tone: "sand",
    body: text(
      "Your biggest day",
      dateLabel(s.bestDay.date),
      <>
        <p className="story-big">
          {minutesLabel(Math.round(s.bestDay.minutes))}
        </p>
        <p className="story-line">You did all of that in one day.</p>
      </>,
    ),
  });
  slides.push({
    id: "longest",
    tone: "navy",
    body: text(
      "Your longest sitting",
      minutesLabel(Math.round(s.longest.durationMinutes)),
      <>
        <div className="story-note">
          <small>{s.longest.subject}</small>
          <strong>{s.longest.title || s.longest.material || "Study"}</strong>
          <span>{dateLabel(s.longest.date)}</span>
        </div>
        <p className="story-line">One record, start to finish.</p>
      </>,
    ),
  });
  push(s.months.length > 1, () => ({
    id: "months",
    tone: "slate",
    seconds: 10,
    body: text(
      "Month by month",
      <>{monthLabel(s.bestMonth.month)} was the biggest.</>,
      <>
        <Columns
          values={s.months.map((m) => m.minutes)}
          labels={s.months.map((m) => String(Number(m.month.slice(5))))}
          best={s.months.indexOf(s.bestMonth)}
        />
        <p className="story-line">
          {minutesLabel(Math.round(s.bestMonth.minutes))} in one month.
        </p>
      </>,
    ),
  }));
  // Only shown when it is good news.
  push(s.bestWeek.minutes >= s.firstWeek.minutes * 1.5, () => ({
    id: "growth",
    tone: "rose",
    body: text(
      "How far you came",
      <>
        From {minutesLabel(Math.round(s.firstWeek.minutes))} to{" "}
        {minutesLabel(Math.round(s.bestWeek.minutes))} a week.
      </>,
      <p className="story-line">
        Your first week, and your best one: the week of{" "}
        {dateLabel(s.bestWeek.date)}.
      </p>,
    ),
  }));
  push(s.goalsMet > 0, () => ({
    id: "goals",
    tone: "mint",
    body: text(
      "Promises you kept",
      <Big
        value={s.goalsMet}
        unit={s.goalsMet === 1 ? "weekly goal met" : "weekly goals met"}
      />,
      <p className="story-line">You set the bar, then you cleared it.</p>,
    ),
  }));
  push(s.moments.length >= 3, () => ({
    id: "moments",
    tone: "navy",
    seconds: 13,
    body: text(
      "Do you remember these?",
      <>Ordinary days made this.</>,
      <ul className="story-moments">
        {s.moments.map((r, i) => (
          <li key={r.id} style={{ "--i": i } as CSSProperties}>
            <small>
              {dateLabel(r.date)} · {r.subject}
            </small>
            <strong>{r.title}</strong>
          </li>
        ))}
      </ul>,
    ),
  }));
  push(s.materials.length > 5, () => {
    const credits = s.materials.slice(0, 40);
    const seconds = 8 + credits.length * 0.6;
    return {
      id: "credits",
      tone: "navy",
      seconds,
      body: (
        <div className="story-credits">
          <div style={{ "--time": `${seconds}s` } as CSSProperties}>
            <p className="story-kicker">With thanks to</p>
            {credits.map((m) => (
              <p key={m.name}>
                <strong>{m.name}</strong>
                <span>{minutesLabel(Math.round(m.minutes))}</span>
              </p>
            ))}
          </div>
        </div>
      ),
    };
  });
  slides.push({
    id: "summary",
    tone: "sand",
    seconds: 12,
    body: text(
      `${dateLabel(s.firstDate)} – today`,
      <>All of it, on one page.</>,
      <dl className="story-summary">
        {[
          ["Time", minutesLabel(Math.round(s.total))],
          ["Sessions", number(s.sessions)],
          ["Days studied", number(s.studiedDays)],
          ["Longest streak", plural(s.streak.days, "day")],
          ["Top subject", top.name],
          ...(s.materials[0] ? [["Top book", s.materials[0].name]] : []),
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>,
    ),
  });
  slides.push({
    id: "ending",
    tone: "navy",
    body: text(
      "And tomorrow",
      <>You did all of this. Now go and show it.</>,
      <p className="story-line">Sleep well tonight. Good luck.</p>,
    ),
  });
  return slides;
}

export default function Story({
  records,
  goals,
  onClose,
}: {
  records: StudyRecord[];
  goals: WeeklyStudyGoal[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const pressedAt = useRef(0);
  // Fixed when opened, so a background sync cannot move the slides.
  const [slides] = useState(() => {
    const data = buildStory(records, goals, STORY_DAY);
    return data ? slidesFor(data) : [];
  });
  const [auto] = useState(() => !reducedMotion());
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
    next.current?.focus();
  }, []);
  const slide = slides[index];
  const last = index === slides.length - 1;
  const go = (step: number) =>
    setIndex((i) => Math.min(slides.length - 1, Math.max(0, i + step)));
  // A quick tap turns the page. Holding only pauses.
  const zone = (step: number) => ({
    onPointerDown: () => {
      pressedAt.current = performance.now();
      setHeld(true);
    },
    onPointerUp: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
    onClick: (e: React.MouseEvent) => {
      // detail is 0 when the click came from the keyboard.
      if (e.detail === 0 || performance.now() - pressedAt.current < 300)
        go(step);
    },
  });
  return (
    <dialog
      ref={dialog}
      className="story"
      aria-label="Your study story"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        go(e.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      {slide ? (
        <div
          className={`story-stage ${paused || held ? "paused" : ""}`}
          data-tone={slide.tone}
          data-slide={slide.id}
          style={
            slide.color
              ? ({ "--glow": slide.color } as CSSProperties)
              : undefined
          }
        >
          <div className="story-progress" aria-hidden>
            {slides.map((s, i) => (
              <span key={s.id}>
                {i < index || (i === index && (last || !auto)) ? (
                  <i />
                ) : (
                  i === index && (
                    <i
                      className="running"
                      style={{ animationDuration: `${s.seconds ?? 7}s` }}
                      onAnimationEnd={() => go(1)}
                    />
                  )
                )}
              </span>
            ))}
          </div>
          <button
            className="story-zone back"
            aria-label="Previous"
            {...zone(-1)}
          />
          <button
            ref={next}
            className="story-zone next"
            aria-label="Next"
            {...zone(1)}
          />
          <div className="story-controls">
            {auto && !last && (
              <button
                aria-label={paused ? "Play" : "Pause"}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play size={24} /> : <Pause size={24} />}
              </button>
            )}
            <button
              aria-label="Close the story"
              onClick={() => dialog.current?.close()}
            >
              <X size={24} />
            </button>
          </div>
          <div className="story-slide" key={slide.id} aria-live="polite">
            {slide.body}
            {last && (
              <div className="story-end">
                <button
                  onClick={() => {
                    setPaused(false);
                    setIndex(0);
                  }}
                >
                  <RotateCcw size={16} /> Watch again
                </button>
                <button onClick={() => dialog.current?.close()}>Close</button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button onClick={() => dialog.current?.close()}>Close</button>
      )}
    </dialog>
  );
}
