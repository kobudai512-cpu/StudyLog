"use client";
import { useEffect, useState } from "react";
import { Check, Square, Timer } from "lucide-react";
import { clockLabel, elapsedMs, type StudyTimer } from "@/lib/study-timer";

// Ticks on its own so the dashboard does not re-render every second.
export default function TimerButton({
  timer,
  onStart,
  onStop,
}: {
  timer: StudyTimer | null;
  onStart: () => void;
  onStop: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const running = !!timer && timer.stoppedAt === undefined;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);
  if (!timer)
    return (
      <button
        type="button"
        className="record-shortcut timer-button"
        aria-label="Start timer"
        onClick={() => {
          setNow(Date.now());
          onStart();
        }}
      >
        <Timer size={16} aria-hidden />
        Timer
      </button>
    );
  return (
    <button
      type="button"
      className="record-shortcut timer-button is-active"
      aria-label={running ? "Stop timer" : "Save timed study"}
      onClick={onStop}
    >
      {running ? (
        <Square size={14} fill="currentColor" aria-hidden />
      ) : (
        <Check size={16} aria-hidden />
      )}
      {clockLabel(elapsedMs(timer, now))}
    </button>
  );
}
