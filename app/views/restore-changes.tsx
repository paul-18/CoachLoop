"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { TrainingState } from "../domain/training-types";
import { restoreDetails } from "../persistence/backup-review";

const PAGE = 50;
const preview = (value: unknown) => {
  const json = JSON.stringify(value) ?? "";
  return json.length > 800 ? `${json.slice(0, 800)}… (${json.length.toLocaleString()} chars)` : json;
};

function Lines({ title, lines }: { title: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => { if (event.currentTarget.open) setOpen(true); }}><summary className="min-h-11 cursor-pointer">{title}</summary>{open && <ul className="list-disc space-y-2 pl-5">{lines.map((line, index) => <li key={index}>{line}</li>)}</ul>}</details>;
}

function Changes({ base, next, sections }: { base: TrainingState; next: TrainingState; sections: readonly (keyof TrainingState)[] }) {
  const details = useMemo(() => restoreDetails(base, next), [base, next]);
  const [limit, setLimit] = useState(PAGE);
  return (
    <div className="space-y-3 break-words text-sm text-white/70">
      {details.slice(0, limit).map((item) => <Lines key={item.id} title={`${item.date} · ${item.name}`} lines={item.lines} />)}
      {details.length > limit && <Button type="button" variant="outline" onClick={() => setLimit((value) => value + PAGE)}>Show {Math.min(PAGE, details.length - limit)} more of {details.length}</Button>}
      {sections.map((key) => <details key={key}><summary className="min-h-11 cursor-pointer">{key}</summary><p>Current: {preview(base[key])}</p><p>After restore: {preview(next[key])}</p></details>)}
    </div>
  );
}

/** A long log has thousands of changes, so nothing is compared or drawn until it is opened. */
export function RestoreChanges(props: Parameters<typeof Changes>[0]) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => { if (event.target === event.currentTarget && event.currentTarget.open) setOpen(true); }}><summary className="min-h-11 cursor-pointer">Review exact changes</summary>{open && <Changes {...props} />}</details>;
}
