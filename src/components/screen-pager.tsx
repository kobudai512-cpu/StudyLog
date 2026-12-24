"use client";
import { useRef, useState, type ReactNode } from "react";
import { ChartColumn, List, PencilLine } from "lucide-react";

const SCREENS = [
  { id: "report", label: "Report", Icon: ChartColumn },
  { id: "log", label: "Log", Icon: PencilLine },
  { id: "timeline", label: "Timeline", Icon: List },
] as const;
type Screen = (typeof SCREENS)[number]["id"];

// The screens sit side by side in a scroll-snap strip, so the browser itself
// handles the swipe. Which one is current lives here rather than in the
// dashboard, so switching never re-renders the charts.
export default function ScreenPager({
  actions,
  report,
  log,
  timeline,
}: {
  // Shown above every screen, so a running timer is always in view.
  actions: ReactNode;
  report: ReactNode;
  log: ReactNode;
  timeline: ReactNode;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [current, setCurrent] = useState<Screen>("report");
  const content = { report, log, timeline };
  function show(index: number) {
    strip.current?.scrollTo({ left: index * strip.current.clientWidth });
  }
  return (
    <>
      <header className="app-bar">{actions}</header>
      <div
        ref={strip}
        className="screen-strip"
        onScroll={(e) => {
          // Scrolling inside a screen does not bubble here in React.
          const { scrollLeft, clientWidth } = e.currentTarget;
          if (clientWidth)
            setCurrent(SCREENS[Math.round(scrollLeft / clientWidth)].id);
        }}
      >
        {SCREENS.map(({ id }) => (
          <div
            key={id}
            id={`screen-${id}`}
            className="screen"
            role="tabpanel"
            aria-labelledby={`tab-${id}`}
            inert={current !== id}
          >
            {content[id]}
          </div>
        ))}
      </div>
      <div className="screen-tabs" role="tablist" aria-label="Screens">
        {SCREENS.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-controls={`screen-${id}`}
            aria-selected={current === id}
            tabIndex={current === id ? 0 : -1}
            onClick={() => show(i)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const next = i + (e.key === "ArrowLeft" ? -1 : 1);
              if (!SCREENS[next]) return;
              show(next);
              tabs.current[next]?.focus();
            }}
          >
            <Icon size={24} aria-hidden />
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
