"use client";
import { UNDO_MS } from "../domain/undo-time";
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Flame, Pause, Snowflake, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addDays, daysBetween, livePauses, MAX_FREEZES, PAUSE_REASONS, plannedFreezes, STREAK_DAY_OPTIONS, streakDetails, weekOf, weekPlan, WEEKS_PER_FREEZE, type WeekMark } from "../domain/training-streak";
import { hasTrainingEvidence } from "../domain/completion";
import { uid, type StreakBreak, type TrainingState } from "../domain/training-types";

type Reason = Exclude<StreakBreak["kind"], "freeze">;
type View = "main" | "pause" | "freeze" | "help";
const MAX_PAUSE_DAYS = 366;
const local = (date: string) => new Date(`${date}T12:00:00`);
const day = (date: string, weekday = false) => new Intl.DateTimeFormat(undefined, { ...(weekday ? { weekday: "short" } : {}), month: "short", day: "numeric" }).format(local(date));
export const dayRange = (start: string, end: string) => start === end ? day(start) : start.slice(0, 7) === end.slice(0, 7) ? `${day(start)} – ${Number(end.slice(8))}` : `${day(start)} – ${day(end)}`;
const weekRange = (week: string) => dayRange(week, addDays(week, 6));
const moveMonth = (month: string, by: number) => { const [year, number] = month.split("-").map(Number) as [number, number]; const next = new Date(Date.UTC(year, number - 1 + by, 1, 12)); return next.toISOString().slice(0, 7); };
const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;
export const reasonLabel = (kind: StreakBreak["kind"]) => PAUSE_REASONS.find(([id]) => id === kind)?.[1] ?? "Paused";
const MARK_WORDS: Record<WeekMark, string> = { full: "full week", freeze: "frozen", pause: "paused" };
const MarkIcon = ({ mark }: { mark: WeekMark | undefined }) => mark === "full" ? <Flame className="is-full" /> : mark === "freeze" ? <Snowflake className="is-freeze" /> : mark === "pause" ? <Pause className="is-pause" /> : null;

function StreakCalendar({ month, onMonth, state, today, marks, setAside, trained, pauses, view, week, onDay, onWeek }: {
  month: string; onMonth: (month: string) => void; state: TrainingState; today: string; marks: Map<string, WeekMark>; setAside: Set<string>; trained: Set<string>;
  pauses: Array<{ start: string; end: string }>; view: View; week: string | null; onDay: (date: string) => void; onWeek: (week: string) => void;
}) {
  const first = `${month}-01`, weeks: string[] = [], planned = plannedFreezes(state.streakBreaks), thisWeek = weekOf(today);
  for (let start = weekOf(first); start.slice(0, 7) <= month; start = addDays(start, 7)) weeks.push(start);
  const oldest = [...trained].reduce((least, date) => date < least ? date : least, addDays(today, -366)).slice(0, 7), newest = addDays(today, 366).slice(0, 7);
  const names = [0, 1, 2, 3, 4, 5, 6].map((offset) => new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(local(addDays("2026-12-28", offset))));
  const number = (date: string) => <b className={`${trained.has(date) ? "is-done" : ""}${date === today ? " is-today" : ""}`}>{Number(date.slice(8))}</b>;
  const paused = (date: string) => pauses.find((item) => item.start <= date && item.end >= date);
  const look = (date: string) => {
    const inside = paused(date), before = paused(addDays(date, -1)), after = paused(addDays(date, 1));
    return `streak-day${date.slice(0, 7) !== month ? " is-outside" : ""}${inside ? ` is-paused${before ? "" : " is-first"}${after ? "" : " is-last"}` : ""}`;
  };
  return <div className={`streak-calendar on-${view}`}>
    <div className="streak-month">
      <button type="button" aria-label="Earlier month" disabled={month <= oldest} onClick={() => onMonth(moveMonth(month, -1))}><ChevronLeft /></button>
      <strong aria-live="polite">{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(local(first))}</strong>
      <button type="button" aria-label="Later month" disabled={month >= newest} onClick={() => onMonth(moveMonth(month, 1))}><ChevronRight /></button>
    </div>
    <div className="streak-week streak-names" aria-hidden="true">{names.map((name, index) => <span key={index}>{name}</span>)}{view !== "pause" && <span />}</div>
    {weeks.map((start) => {
      const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(start, offset));
      const plan = weekPlan(state, start), mark = week === start ? "freeze" as const : marks.get(start) ?? (start >= thisWeek ? plan.off ? "pause" as const : setAside.has(start) ? "freeze" as const : undefined : undefined);
      if (view === "pause") return <div key={start} className="streak-week">{days.map((date) => <button key={date} type="button" className={look(date)} aria-label={day(date, true)} aria-pressed={Boolean(paused(date))} onClick={() => onDay(date)}>{number(date)}</button>)}</div>;
      const cells = <>{days.map((date) => <span key={date} aria-hidden="true" className={look(date)}>{number(date)}</span>)}<span className="streak-mark" aria-hidden="true"><MarkIcon mark={mark} /></span></>;
      if (view === "freeze") return <button key={start} type="button" className="streak-week" aria-pressed={week === start} aria-label={`Freeze ${weekRange(start)}`} disabled={start < thisWeek || planned.has(start) || plan.off || marks.get(start) === "full"} onClick={() => onWeek(start)}>{cells}</button>;
      return <div key={start} className="streak-week"><span className="sr-only">{weekRange(start)}: {count(days.filter((date) => trained.has(date)).length, "training day")}{mark ? `, ${MARK_WORDS[mark]}` : ""}</span>{cells}</div>;
    })}
  </div>;
}

const Help = () => <div className="streak-help">
  <p><Flame className="is-full" aria-hidden="true" /><span><b>Full week</b>You train as many days as your goal, Monday to Sunday. Your streak grows by 1.</span></p>
  <p><Snowflake className="is-freeze" aria-hidden="true" /><span><b>Freeze</b>{WEEKS_PER_FREEZE} full weeks earn you one. If a week goes wrong, one freeze saves that whole week by itself, whether you missed one workout or all of them. You can save {MAX_FREEZES}.</span></p>
  <p><Pause className="is-pause" aria-hidden="true" /><span><b>Pause</b>For rest, being sick or being away. Pick the first and last day, in the past or ahead. It’s free, as often as you need.</span></p>
  <p><CalendarDays aria-hidden="true" /><span><b>Away for part of a week?</b>Your goal gets smaller. With a goal of 4 and 3 days away, 2 workouts make a full week. They count at home or away.</span></p>
  <p><CircleHelp aria-hidden="true" /><span><b>Away 5 days or more?</b>That week can’t break your streak. Reach the smaller goal anyway and it grows.</span></p>
</div>;

/** The screen changes right after Save, so the second tap of a quick double tap would press whatever is there now. */
function ignoreSecondTap({ clientX, clientY, detail }: { clientX: number; clientY: number; detail: number }) {
  if (!detail) return;
  const stop = (event: MouseEvent) => {
    if (Math.hypot(event.clientX - clientX, event.clientY - clientY) > 30) return;
    event.preventDefault();
    event.stopPropagation();
  };
  // Tabs react to the press itself, buttons to the click.
  const kinds = ["pointerdown", "mousedown", "click"] as const;
  for (const kind of kinds) window.addEventListener(kind, stop, true);
  window.setTimeout(() => { for (const kind of kinds) window.removeEventListener(kind, stop, true); }, 500);
}

/** What a pause would change, in words, before it is saved. */
function pauseEffect(state: TrainingState, next: TrainingState, start: string, end: string, today: string): string[] {
  const lines = [`${count(daysBetween(start, end), "day")}.`];
  const weeks: string[] = [];
  for (let week = weekOf(start); week <= end; week = addDays(week, 7)) weeks.push(week);
  const plans = weeks.map((week) => ({ week, ...weekPlan(next, week) })), off = plans.filter((plan) => plan.off).length, smaller = plans.filter((plan) => !plan.off && plan.need < plan.goal);
  if (off) lines.push(off === 1 ? `${weeks.length > 1 ? "One week" : weeks[0] === weekOf(today) ? "This week" : "That week"} can’t break your streak.` : `${off} weeks can’t break your streak.`);
  for (const plan of smaller) lines.push(`${weekRange(plan.week)}: goal ${plan.need} instead of ${plan.goal}.`);
  if (!off && !smaller.length) lines.push("Too short to change your goal.");
  const before = streakDetails(state, today), after = streakDetails(next, today);
  if (after.weeks > before.weeks) lines.push(`Your streak goes from ${before.weeks} to ${count(after.weeks, "week")}.`);
  if (after.freezes > before.freezes) lines.push("You get a freeze back.");
  return lines;
}

export function StreakGoalDialog({ state, today, pauseWeek, onClose, onChoose, onSaveBreaks, onOpenCalendar }: {
  state: TrainingState; today: string;
  /** Opens straight on a pause for this week, such as last week when you were sick. */
  pauseWeek?: string;
  onClose: () => void; onChoose: (days: number) => void; onSaveBreaks?: (entries: StreakBreak[]) => void; onOpenCalendar: () => void;
}) {
  const details = useMemo(() => streakDetails(state, today), [state, today]);
  const { weeks, daysThisWeek, targetDays, goalDays, ready, freezes, weeksToFreeze, marks, setAside } = details;
  const trained = useMemo(() => new Set(state.workouts.filter((workout) => workout.status === "completed" && workout.date <= today && hasTrainingEvidence(workout)).map((workout) => workout.date)), [state.workouts, today]);
  const [view, setView] = useState<View>(pauseWeek ? "pause" : "main");
  const [month, setMonth] = useState((pauseWeek ?? today).slice(0, 7));
  const [goalOpen, setGoalOpen] = useState(false);
  const [draft, setDraft] = useState<{ id: string; kind: Reason; start: string; end: string; picking: boolean } | null>(pauseWeek ? { id: "", kind: "sick", start: pauseWeek, end: addDays(pauseWeek, 6), picking: false } : null);
  const [week, setWeek] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null), opened = useRef(false);
  useEffect(() => {
    // The button that was tapped is gone, so the keyboard and screen reader start at the new title.
    if (opened.current) title.current?.focus();
    opened.current = true;
  }, [view]);

  const open = (next: View) => { setView(next); setWeek(null); if (next !== "pause") setDraft(null); };
  const editPause = (entry?: StreakBreak) => {
    setDraft(entry ? { id: entry.id, kind: entry.kind as Reason, start: entry.start, end: entry.end, picking: false } : { id: "", kind: "away", start: "", end: "", picking: false });
    if (entry) setMonth(entry.start.slice(0, 7));
    setView("pause");
  };
  const pickDay = (date: string) => setDraft((now) => !now ? now : now.picking && now.start
    ? { ...now, start: date < now.start ? date : now.start, end: date < now.start ? now.start : date, picking: false }
    : { ...now, start: date, end: date, picking: true });
  const entry: StreakBreak | null = draft?.start ? { id: draft.id || "draft", kind: draft.kind, start: draft.start, end: draft.end, updatedAt: "" } : null;
  const tooLong = entry ? daysBetween(entry.start, entry.end) > MAX_PAUSE_DAYS : false;
  const effect = entry && !tooLong ? pauseEffect({ ...state, streakBreaks: (state.streakBreaks ?? []).filter((item) => item.id !== entry.id) }, { ...state, streakBreaks: [...(state.streakBreaks ?? []).filter((item) => item.id !== entry.id), entry] }, entry.start, entry.end, today) : [];
  const savePause = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!entry || tooLong) return;
    ignoreSecondTap(event);
    onSaveBreaks?.([{ ...entry, id: draft?.id || uid("pause"), updatedAt: new Date().toISOString() }]);
    toast.success(`${reasonLabel(entry.kind)}: ${dayRange(entry.start, entry.end)}`);
    if (pauseWeek) onClose(); else open("main");
  };
  const saveFreeze = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!week) return;
    ignoreSecondTap(event);
    onSaveBreaks?.([{ id: uid("freeze"), kind: "freeze", start: week, end: addDays(week, 6), updatedAt: new Date().toISOString() }]);
    toast.success(`Frozen: ${weekRange(week)}`);
    open("main");
  };
  const remove = (item: StreakBreak) => {
    const now = new Date().toISOString();
    onSaveBreaks?.([{ ...item, updatedAt: now, deletedAt: now }]);
    const toastId = toast(item.kind === "freeze" ? "Freeze removed" : "Pause removed", { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); onSaveBreaks?.([{ ...item, updatedAt: new Date().toISOString() }]); } } });
  };

  const monthEnd = `${month}-31`, shown = [...livePauses(state.streakBreaks), ...[...plannedFreezes(state.streakBreaks).values()].filter((item) => addDays(weekOf(item.start), 6) >= today)]
    .filter((item) => item.start <= monthEnd && item.end >= `${month}-01`).sort((a, b) => a.start.localeCompare(b.start));
  /** A planned freeze that an earlier week already used. */
  const unused = (item: StreakBreak) => item.kind === "freeze" && !setAside.has(weekOf(item.start)) && marks.get(weekOf(item.start)) !== "full" && !weekPlan(state, weekOf(item.start)).off;
  const calendar = <StreakCalendar month={month} onMonth={setMonth} state={state} today={today} marks={marks} setAside={setAside} trained={trained} view={view} week={week} onDay={pickDay} onWeek={setWeek}
    pauses={view === "pause" ? entry ? [entry] : [] : livePauses(state.streakBreaks)} />;
  const titles: Record<View, string> = { main: "Your streak", pause: draft?.id ? "Change pause" : "Add a pause", freeze: "Freeze a week", help: "How your streak works" };
  const about: Record<View, string> = { main: "Reach your goal each week, Monday to Sunday.", pause: "Tap the first day, then the last day.", freeze: "Tap a week, this one or later.", help: "In a few simple words." };
  const note = (icon: ReactNode, text: ReactNode) => <p className="streak-note" aria-live="polite">{icon}<span>{text}</span></p>;

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="streak-dialog max-h-[92dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-sm">
        <DialogHeader className="text-left">
          <div className="streak-title">
            {view !== "main" && <button type="button" aria-label="Back to your streak" onClick={() => pauseWeek ? onClose() : open("main")}><ArrowLeft /></button>}
            <DialogTitle ref={title} tabIndex={-1}>{titles[view]}</DialogTitle>
            {view === "main" && <button type="button" aria-label="How your streak works" onClick={() => open("help")}><CircleHelp /></button>}
          </div>
          <DialogDescription className="text-white/65">{about[view]}</DialogDescription>
        </DialogHeader>

        {view === "help" && <Help />}

        {view === "main" && <>
          <div className="streak-tiles">
            {weeks > 0 ? <p><b>{weeks}</b><small>{weeks === 1 ? "full week" : "full weeks"}</small></p> : <p><b>{daysThisWeek} of {targetDays}</b><small>days this week</small></p>}
            <p><b><Snowflake className="is-freeze" aria-hidden="true" />{ready}</b><small>{ready === 1 ? "freeze ready" : "freezes ready"}</small></p>
          </div>
          <p className="streak-next">{weeksToFreeze === null ? `You have ${MAX_FREEZES} freezes, the most you can keep.` : `Next freeze after ${count(weeksToFreeze, "more full week")}.`}{setAside.size > 0 ? ` ${setAside.size} ${setAside.size === 1 ? "is set aside for a week you picked" : "are set aside for weeks you picked"}.` : ""}</p>
          {calendar}
          {onSaveBreaks && <div className="streak-actions">
            <button type="button" onClick={() => editPause()}><Pause className="is-pause" aria-hidden="true" />Add a pause</button>
            <button type="button" disabled={ready < 1} onClick={() => { setMonth(today.slice(0, 7)); open("freeze"); }}><Snowflake className="is-freeze" aria-hidden="true" />Freeze a week</button>
          </div>}
          {onSaveBreaks && shown.length > 0 && <ul className="streak-list" aria-label="Pauses and freezes this month">{shown.map((item) => {
            const name = item.kind === "freeze" ? "Freeze" : reasonLabel(item.kind), dates = dayRange(item.start, item.end), text = <><b>{name}</b><small>{dates}{unused(item) ? ". No freeze left for it." : ""}</small></>;
            return <li key={item.id}>{item.kind === "freeze" ? <Snowflake className="is-freeze" aria-hidden="true" /> : <Pause className="is-pause" aria-hidden="true" />}
              {item.kind === "freeze" ? <span>{text}</span> : <button type="button" aria-label={`Change pause: ${name}, ${dates}`} onClick={() => editPause(item)}>{text}</button>}
              <button type="button" aria-label={`Remove ${name}, ${dates}`} onClick={() => remove(item)}><Trash2 /></button></li>;
          })}</ul>}
          <button type="button" className="streak-goal-row" aria-expanded={goalOpen} onClick={() => setGoalOpen((now) => !now)}><span>Goal: {count(goalDays, "day")} a week</span><b>{goalOpen ? "Close" : "Change"}</b></button>
          {goalOpen && <>
            <p className="text-sm font-semibold" aria-live="polite">{weeks > 0 ? `${weeks}-week streak · ` : ""}{daysThisWeek} of {targetDays} {targetDays === 1 ? "day" : "days"} this week</p>
            <div role="group" aria-label="Training days a week" className="grid grid-cols-7 gap-1">
              {STREAK_DAY_OPTIONS.map((days) => (
                <button key={days} type="button" aria-label={`${days} ${days === 1 ? "day" : "days"} a week`} aria-pressed={days === goalDays} onClick={() => onChoose(days)} className="context-chip justify-center !px-0">{days}</button>
              ))}
            </div>
            <p className="text-sm leading-5 text-white/65">{goalDays === 7 ? "Seven days leaves no rest day. An easy walk or mobility session counts. " : ""}A new goal starts this week. Earlier weeks keep the goal they had.</p>
          </>}
          <Button type="button" variant="ghost" onClick={onOpenCalendar} className="min-h-11 text-white/80"><CalendarDays /> Open training calendar</Button>
        </>}

        {view === "pause" && draft && <>
          <div role="group" aria-label="Why" className="streak-reasons">{PAUSE_REASONS.map(([id, label]) => <button key={id} type="button" aria-pressed={draft.kind === id} onClick={() => setDraft({ ...draft, kind: id })}>{label}</button>)}</div>
          <div className="streak-tiles is-dates"><p><small>From</small><b>{draft.start ? day(draft.start, true) : "–"}</b></p><p><small>To</small><b>{draft.start ? day(draft.end, true) : "–"}</b></p></div>
          {calendar}
          {note(<Pause className="is-pause" aria-hidden="true" />, tooLong ? "Choose a year or less." : entry ? effect.join(" ") : "Past days work too.")}
          <button type="button" className="streak-save is-pause" disabled={!entry || tooLong} onClick={savePause}>Save pause</button>
        </>}

        {view === "freeze" && <>
          {calendar}
          {note(<Snowflake className="is-freeze" aria-hidden="true" />, <>Uses {freezes > 1 ? "one of your freezes" : "your freeze"} for the whole week. If you reach your goal anyway, you keep it.{week && week > weekOf(today) ? " If a week before it goes wrong, the freeze is used there first." : ""}</>)}
          <button type="button" className="streak-save is-freeze" disabled={!week} onClick={saveFreeze}>{week ? `Freeze ${weekRange(week)}` : "Pick a week"}</button>
        </>}
      </DialogContent>
    </Dialog>
  );
}
