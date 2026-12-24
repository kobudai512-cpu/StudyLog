"use client";
import { useEffect, useState } from "react";
import { Check, Square } from "lucide-react";
import { clockLabel, elapsedMs, type StudyTimer } from "@/lib/study-timer";

// Ticks on its own so the dashboard does not re-render every second.
export default function TimerButton({
  timer,
  onStop,
}: {
  timer: StudyTimer;
  onStop: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const running = timer.stoppedAt === undefined;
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
      {timer.material && <span>{timer.material}</span>}
      {clockLabel(elapsedMs(timer, now))}
    </button>
  );
}
