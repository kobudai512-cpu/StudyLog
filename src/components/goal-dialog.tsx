"use client";
import { useRef, useState } from "react";
import { Check, Target, X } from "lucide-react";
import DurationInput from "./duration-input";
import { parseGoalInput } from "@/lib/goal-input";
import { GOALS_URL } from "@/lib/goals";
import { minutesLabel, type WeeklyStudyGoal } from "@/lib/study";

export default function GoalDialog({
  mode,
  weekStart,
  goal,
  disabled,
  onSaved,
}: {
  mode: "demo" | "live";
  weekStart: string;
  goal?: WeeklyStudyGoal;
  disabled: boolean;
  onSaved: (goal: WeeklyStudyGoal) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const requestId = useRef("");
  const payloadRef = useRef("");
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  return (
    <>
      <button
        className="goal-edit"
        disabled={disabled}
        onClick={() => {
          if (!uncertain) {
            requestId.current = "";
            payloadRef.current = "";
            setHours(
              goal?.targetMinutes
                ? String(Math.floor(goal.targetMinutes / 60))
                : "",
            );
            setMinutes(
              goal?.targetMinutes ? String(goal.targetMinutes % 60) : "",
            );
            setError("");
            setSaved(false);
          }
          dialog.current?.showModal();
        }}
      >
        <Target size={16} />
        {goal?.targetMinutes ? "Edit goal" : "Set goal"}
      </button>
      <dialog
        ref={dialog}
        className="record-dialog goal-dialog"
        aria-labelledby="goal-dialog-title"
        onCancel={(e) => {
          if (sending.current) e.preventDefault();
        }}
      >
        <div className="record-dialog-heading">
          <div>
            <h2 id="goal-dialog-title">Set a weekly goal</h2>
            <p>Week of {weekStart} · all subjects</p>
          </div>
          <button
            className="dialog-close"
            aria-label="Close the goal form"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {saved ? (
          <div className="record-success" role="status">
            <span className="success-badge">
              <Check size={26} />
            </span>
            <h3>
              {mode === "demo" ? "Demo goal updated" : "Goal saved to Notion"}
            </h3>
            <p>
              One step at a time. Your goal is{" "}
              {minutesLabel(Number(hours) * 60 + Number(minutes))}.
            </p>
            <button className="primary" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (sending.current || uncertain) return;
              setError("");
              let input;
              try {
                input = parseGoalInput({
                  weekStart,
                  targetMinutes: Number(hours) * 60 + Number(minutes),
                });
              } catch (err) {
                setError((err as Error).message);
                return;
              }
              const payload = JSON.stringify(input);
              if (payloadRef.current !== payload || !requestId.current) {
                requestId.current = crypto.randomUUID();
                payloadRef.current = payload;
              }
              sending.current = true;
              setBusy(true);
              try {
                let result = {
                  id: goal?.id || `demo-goal-${weekStart}`,
                  notionUrl: goal?.notionUrl || "",
                };
                if (mode === "live") {
                  let response: Response;
                  try {
                    response = await fetch("/api/goals", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "Idempotency-Key": requestId.current,
                      },
                      body: payload,
                    });
                  } catch {
                    setUncertain(true);
                    throw new Error(
                      "The connection dropped. Check the goal in Notion instead of sending again.",
                    );
                  }
                  let data;
                  try {
                    data = await response.json();
                  } catch {
                    setUncertain(true);
                    throw new Error(
                      "Could not confirm the save. Check the goal in Notion.",
                    );
                  }
                  if (!response.ok) {
                    if (data.uncertain) setUncertain(true);
                    throw new Error(data.error || "Could not save the goal.");
                  }
                  result = data;
                }
                onSaved({ ...goal, ...result, ...input });
                setSaved(true);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                sending.current = false;
                setBusy(false);
              }
            }}
          >
            <p className="goal-form-note">
              {mode === "demo"
                ? "Demo only. Nothing is saved to Notion, and it resets on reload."
                : "Goals set here are saved to Notion too."}
            </p>
            <fieldset disabled={busy || uncertain}>
              <DurationInput
                label="Goal"
                hours={hours}
                minutes={minutes}
                onHours={setHours}
                onMinutes={setMinutes}
                maxHours={168}
              />
            </fieldset>
            <div className="record-preview">
              <strong>Go at your own pace</strong>
              <p>1 min – 168 h</p>
            </div>
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            <div className="record-dialog-actions">
              <a
                href={goal?.notionUrl || GOALS_URL}
                target="_blank"
                rel="noreferrer"
              >
                Open in Notion ↗
              </a>
              <button
                type="submit"
                className="primary"
                disabled={busy || uncertain}
              >
                {busy
                  ? "Saving…"
                  : mode === "demo"
                    ? "Save demo goal"
                    : "Save to Notion"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
