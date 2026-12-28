import { useId, useState } from "react";
import { ChevronRight, Play, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { WorkoutSession } from "../domain/training-types";
import { planNames } from "../domain/plan-lines";
import { blockName, planMeta } from "./plan-pictures";
import { orderedWorkoutBlocks } from "./shared";

const dateParts = (date: string, today: string) => {
  const day = new Date(`${date}T12:00:00`);
  const away = Math.round(Math.abs(day.getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  return {
    // Within a week the weekday is the useful part; further out it would be ambiguous.
    label: day.toLocaleDateString(undefined, away < 7 ? { weekday: "short" } : { month: "short" }),
    day: String(day.getDate()),
    full: day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
  };
};

/** Two or more queued workouts in one card, one row open at a time. Skip and Delete stay inside the open row. */
export function PlannedAccordion({ workouts, today, committing, onStart, onPreview, onSkip, onDelete }: {
  workouts: WorkoutSession[];
  today: string;
  committing: boolean;
  onStart: (workout: WorkoutSession) => void;
  onPreview: (id: string) => void;
  onSkip: (id: string) => void;
  onDelete?: (workout: WorkoutSession) => void;
}) {
  const baseId = useId();
  // A tap wins until midnight or until that workout leaves the list; then today's plan opens by itself again.
  const [choice, setChoice] = useState<{ day: string; id: string | null } | null>(null);
  const keepsChoice = choice !== null && choice.day === today && (choice.id === null || workouts.some((workout) => workout.id === choice.id));
  const openId = keepsChoice ? choice.id : workouts[0]?.date === today ? workouts[0].id : null;
  const [showAll, setShowAll] = useState(false);
  // Three fit; from four on, the next two say enough.
  const shown = showAll || workouts.length <= 3 ? workouts : workouts.slice(0, 2);
  const nextUpId = workouts.find((workout) => workout.date >= today)?.id;

  return (
    <ul className="planned-accordion">
      {shown.map((workout) => {
        const open = workout.id === openId;
        const overdue = workout.date < today;
        const date = dateParts(workout.date, today);
        const panelId = `${baseId}-${workout.id}`;
        const meta = [
          overdue ? "Overdue" : workout.date === today ? "Today" : "",
          workout.starterSeed ? "Starter" : "",
          planNames(orderedWorkoutBlocks(workout).map(blockName)) || (workout.hyrox ? "HYROX simulation" : planMeta(workout)),
        ].filter(Boolean).join(" · ");
        return (
          <li key={workout.id} className={`planned-row${open ? " is-open" : ""}`}>
            <h3>
              <button type="button" className="planned-row-header" aria-expanded={open} aria-controls={panelId} onClick={() => setChoice({ day: today, id: open ? null : workout.id })}>
                <span className={`planned-date${overdue ? " is-overdue" : workout.id === nextUpId ? " is-next" : ""}`} aria-hidden="true"><small>{date.label}</small><strong>{date.day}</strong></span>
                <span className="planned-row-copy">
                  <span className="planned-row-title">{workout.name}</span>
                  <span className="planned-row-meta"><span className="sr-only">{date.full}. </span>{meta}</span>
                </span>
                <ChevronRight className="planned-row-chevron" aria-hidden="true" />
              </button>
            </h3>
            <div id={panelId} className="planned-row-panel" inert={!open}>
              <div>
                <div className="planned-row-actions">
                  {workout.date <= today && <Button size="sm" variant="outline" disabled={committing} aria-label={`Start ${workout.name}`} onClick={() => onStart(workout)} className="min-h-11 flex-1 border-white/15 bg-white/[0.03] px-3.5 font-semibold text-white hover:bg-white/8"><Play /> Start</Button>}
                  <Button size="sm" variant="outline" aria-label={`Preview ${workout.name}`} onClick={() => onPreview(workout.id)} className="min-h-11 flex-1 border-white/12 bg-white/[0.03] px-3 text-white hover:bg-white/8">Preview</Button>
                  <Button size="sm" variant="ghost" aria-label={`Skip ${workout.name}`} onClick={() => onSkip(workout.id)} className="min-h-11 min-w-11 px-3 text-xs text-white/70 hover:bg-white/7 hover:text-white">Skip</Button>
                  {onDelete && <Button size="icon-sm" variant="ghost" aria-label={`Delete ${workout.name}`} onClick={() => onDelete(workout)} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><Trash2 /></Button>}
                </div>
              </div>
            </div>
          </li>
        );
      })}
      {shown.length < workouts.length && <li><button type="button" className="planned-more" onClick={() => setShowAll(true)}>Show {workouts.length - shown.length} more</button></li>}
    </ul>
  );
}
