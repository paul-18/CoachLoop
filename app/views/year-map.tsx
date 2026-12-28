import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Share } from "lucide-react";
import { trainingDates } from "../domain/year-card";
import type { TrainingState } from "../domain/training-types";
import { countLabel } from "./shared";
import { YearCardDialog } from "./year-card-dialog";

/** One dot per day for a whole year. A month opens in the calendar above. */
export function YearMap({ state, today, onPickMonth }: { state: TrainingState; today: string; onPickMonth: (month: Date) => void }) {
  const dates = useMemo(() => trainingDates(state.workouts, today), [state.workouts, today]);
  const thisYear = Number(today.slice(0, 4));
  // On January 1 the new year is still empty, so start with the last one that has training.
  const [year, setYear] = useState(() => dates.size ? Math.max(...[...dates].map((date) => Number(date.slice(0, 4)))) : thisYear);
  const [cardOpen, setCardOpen] = useState(false);
  const first = useMemo(() => [...dates].reduce((least, date) => Math.min(least, Number(date.slice(0, 4))), thisYear), [dates, thisYear]);
  if (!dates.size) return null;
  const total = [...dates].filter((date) => date.startsWith(`${year}-`)).length;
  return <section className="progress-panel year-map" aria-labelledby="year-title">
    <div className="year-head">
      <div><h2 id="year-title">{year}</h2><p>{countLabel(total, "training day")}</p></div>
      {first < thisYear && <div className="calendar-nav">
        <button type="button" aria-label="Previous year" disabled={year <= first} onClick={() => setYear(year - 1)}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" aria-label="Next year" disabled={year >= thisYear} onClick={() => setYear(year + 1)}><ChevronRight aria-hidden="true" /></button>
      </div>}
    </div>
    <div className="year-months">{Array.from({ length: 12 }, (_, month) => {
      const start = new Date(year, month, 1);
      const offset = (start.getDay() + 6) % 7;
      const key = `${year}-${String(month + 1).padStart(2, "0")}`;
      const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, day) => `${key}-${String(day + 1).padStart(2, "0")}`);
      const count = days.filter((date) => dates.has(date)).length;
      return <button key={month} type="button" disabled={days[0]! > today} aria-label={`${start.toLocaleDateString(undefined, { month: "long", year: "numeric" })}, ${countLabel(count, "training day")}. Open month.`} onClick={() => onPickMonth(start)}>
        <span><strong>{start.toLocaleDateString(undefined, { month: "short" })}</strong>{count > 0 && <b>{count}</b>}</span>
        <i aria-hidden="true">{days.map((date, index) => <u key={date} className={dates.has(date) ? "is-on" : date > today ? "is-later" : ""} style={index === 0 ? { gridColumnStart: offset + 1 } : undefined} />)}</i>
      </button>;
    })}</div>
    {total > 0 && <button type="button" className="start-second" onClick={() => setCardOpen(true)}><Share aria-hidden="true" /> Your {year} in one card</button>}
    {cardOpen && <YearCardDialog state={state} year={year} today={today} onClose={() => setCardOpen(false)} />}
  </section>;
}
