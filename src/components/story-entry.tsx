"use client";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { isStoryDay } from "@/lib/story";
import type { StudyRecord, WeeklyStudyGoal } from "@/lib/study";

type StoryComponent = typeof import("./story").default;

// Renders nothing, and downloads nothing, on every day but one.
export default function StoryEntry({
  records,
  goals,
}: {
  records: StudyRecord[];
  goals: WeeklyStudyGoal[];
}) {
  const [Story, setStory] = useState<StoryComponent | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    // Checked again and again so that it comes and goes at midnight even when
    // the app stays open, and so that a failed download is retried.
    const check = () => {
      if (!isStoryDay()) {
        setStory(null);
        setOpen(false);
        return;
      }
      import("./story").then(
        (module) => {
          if (active && isStoryDay()) setStory(() => module.default);
        },
        () => {},
      );
    };
    check();
    const timer = setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  if (!Story || records.length === 0) return null;
  return (
    <>
      <button className="story-entry" onClick={() => setOpen(true)}>
        <span>
          <small>Only today</small>
          <strong>Before tomorrow, look back</strong>
          <span>Everything you did to get here</span>
        </span>
        <span className="story-entry-play">
          <Play size={24} fill="currentColor" aria-hidden />
        </span>
      </button>
      {open && (
        <Story records={records} goals={goals} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
