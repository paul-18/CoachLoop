"use client";
import { UNDO_MS } from "../domain/undo-time";
import { Pause, Snowflake } from "lucide-react";
import { toast } from "sonner";
import { addDays, endPauses, livePauses, streakNote, weekOf, type streakDetails } from "../domain/training-streak";
import type { StreakBreak, TrainingState } from "../domain/training-types";
import { dayRange, reasonLabel } from "./streak-goal-dialog";

/** Under the week on Today, only when there is something to say: a freeze that was used or earned, or a pause this week. */
export function StreakLine({ state, today, details, onSeen, onPauseWeek, onSaveBreaks }: {
  state: TrainingState; today: string; details: ReturnType<typeof streakDetails>;
  onSeen: (id: string) => void; onPauseWeek: (week: string) => void; onSaveBreaks: (entries: StreakBreak[]) => void;
}) {
  const note = streakNote(details, state, today), week = weekOf(today);
  const pauses = livePauses(state.streakBreaks).filter((item) => item.start <= addDays(week, 6) && item.end >= week);
  const current = pauses.filter((item) => item.start <= today && item.end >= today).sort((a, b) => b.end.localeCompare(a.end))[0];
  const { goalDays, targetDays, pausedDays, thisWeek } = details, smaller = targetDays < goalDays;
  const back = () => {
    const changed = endPauses(state.streakBreaks, today), before = (state.streakBreaks ?? []).filter((item) => changed.some((next) => next.id === item.id));
    onSaveBreaks(changed);
    const toastId = toast("Welcome back. Pause ended.", { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const now = new Date().toISOString(); onSaveBreaks(before.map((item) => ({ ...item, updatedAt: now }))); } } });
  };
  const reason = current ?? pauses[0];
  return <>
    {note && <section className={`streak-card is-${note.kind}`} aria-label="Your streak">
      <p><Snowflake aria-hidden="true" /><span><b>{note.kind === "saved" ? "A freeze saved last week" : "Good job! 4 full weeks"}</b>{note.kind === "saved" ? `Still ${details.weeks} ${details.weeks === 1 ? "week" : "weeks"} in a row.` : "You earned a freeze."}</span></p>
      <div>{note.kind === "saved" && <button type="button" onClick={() => onPauseWeek(note.week)}>I was sick or away</button>}<button type="button" onClick={() => onSeen(note.id)}>OK</button></div>
    </section>}
    {reason && (current || smaller || thisWeek === "pause") ? <div className="streak-line">
      <Pause className="is-pause" aria-hidden="true" />
      <p><b>{current ? `${reasonLabel(current.kind)} ${current.end === today ? "today" : `until ${dayRange(current.end, current.end)}`}.` : `${reasonLabel(reason.kind)} ${pausedDays} ${pausedDays === 1 ? "day" : "days"} this week.`}</b> {thisWeek === "full" ? "Full week anyway!" : thisWeek === "pause" ? "Your streak waits." : smaller ? `Goal: ${targetDays} instead of ${goalDays}.` : ""}</p>
      {current && <button type="button" onClick={back}>I’m back</button>}
    </div> : thisWeek === "freeze" && <div className="streak-line"><Snowflake className="is-freeze" aria-hidden="true" /><p><b>This week is frozen.</b> Your streak is safe.</p></div>}
  </>;
}
