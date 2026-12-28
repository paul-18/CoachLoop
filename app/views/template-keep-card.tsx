import { useState } from "react";
import type { TemplateChange } from "../domain/template-update";

/** After a workout started from a template: the heavier or extra sets, to keep for next time. */
export function TemplateKeepCard({ changes, onKeep, onSkip }: { changes: readonly TemplateChange[]; onKeep: (exerciseIds: string[]) => void; onSkip: () => void }) {
  const [left, setLeft] = useState<readonly string[]>([]);
  const wanted = changes.filter((change) => !left.includes(change.exerciseId)).map((change) => change.exerciseId);
  return <section className="keep-card" aria-labelledby="keep-title">
    <h2 id="keep-title">Keep for next time?</h2>
    <p>You did more than your template says.</p>
    <ul>{changes.map((change) => <li key={change.exerciseId}><label>
      <input type="checkbox" checked={!left.includes(change.exerciseId)} onChange={(event) => { const on = event.target.checked; setLeft((ids) => on ? ids.filter((id) => id !== change.exerciseId) : [...ids, change.exerciseId]); }} />
      <span>{change.name}</span><b>{change.text}</b>
    </label></li>)}</ul>
    <div className="same-answers">
      <button type="button" className="same-yes" disabled={!wanted.length} onClick={() => onKeep(wanted)}>Keep</button>
      <button type="button" className="same-no" onClick={onSkip}>Not now</button>
    </div>
  </section>;
}
