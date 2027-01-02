"use client";
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TrainingState } from "../domain/training-types";
import { restoreDetails } from "../persistence/backup-review";

/** Parts of the log in plain words. */
export const SECTION_NAMES: Partial<Record<keyof TrainingState, string>> = { settings: "settings", goals: "goals", coachProfile: "coach profile", bodyweightEntries: "bodyweight", waistEntries: "waist", benchmarks: "tests", exerciseAliases: "exercise names", exerciseMuscleOverrides: "muscles", loadIncrements: "weight steps", scheduleContext: "events", trainingContext: "travel and sleep notes", streakBreaks: "streak pauses and freezes", customExercises: "your own exercises" };

const PAGE = 50;
const preview = (value: unknown) => {
  const json = JSON.stringify(value) ?? "";
  return json.length > 800 ? `${json.slice(0, 800)}… (${json.length.toLocaleString()} chars)` : json;
};

function Lines({ title, lines }: { title: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  return <details className="sheet-more" onToggle={(event) => { if (event.currentTarget.open) setOpen(true); }}><summary><span>{title}</span><ChevronDown aria-hidden="true" /></summary>{open && <ul className="list-disc space-y-2 pl-5 text-sm">{lines.map((line, index) => <li key={index}>{line}</li>)}</ul>}</details>;
}

function Changes({ base, next, sections }: { base: TrainingState; next: TrainingState; sections: readonly (keyof TrainingState)[] }) {
  const details = useMemo(() => restoreDetails(base, next), [base, next]);
  const [limit, setLimit] = useState(PAGE);
  return (
    <div className="space-y-3 break-words text-sm text-white/70">
      {details.slice(0, limit).map((item) => <Lines key={item.id} title={`${item.date} · ${item.name}`} lines={item.lines} />)}
      {details.length > limit && <Button type="button" variant="outline" onClick={() => setLimit((value) => value + PAGE)}>Show {Math.min(PAGE, details.length - limit)} more of {details.length}</Button>}
      {sections.map((key) => <details key={key} className="sheet-more"><summary><span className="first-letter:uppercase">{SECTION_NAMES[key] ?? key}</span><ChevronDown aria-hidden="true" /></summary><p className="break-words text-sm">Current: {preview(base[key])}</p><p className="break-words text-sm">After restore: {preview(next[key])}</p></details>)}
    </div>
  );
}

/** A long log has thousands of changes, so nothing is compared or drawn until it is opened. */
export function RestoreChanges(props: Parameters<typeof Changes>[0]) {
  const [open, setOpen] = useState(false);
  return <details className="sheet-more" onToggle={(event) => { if (event.target === event.currentTarget && event.currentTarget.open) setOpen(true); }}><summary><span>Review exact changes</span><ChevronDown aria-hidden="true" /></summary>{open && <Changes {...props} />}</details>;
}
