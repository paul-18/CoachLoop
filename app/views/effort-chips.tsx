/** The three buttons save a number, so charts and the summary for your AI keep working the same way. */
const EFFORT_CHOICES = [
  { label: "Easy", value: "4", from: 1, to: 4.9 },
  { label: "Medium", value: "6", from: 5, to: 7.4 },
  { label: "Hard", value: "8", from: 7.5, to: 10 },
];

export function EffortChips({ effort, onEffort }: { effort: string; onEffort: (effort: string) => void }) {
  const number = /^\d+(\.\d+)?$/.test(effort.trim()) ? Number(effort) : null;
  return <fieldset className="mt-5">
    <legend className="text-base font-bold text-white">How hard was it?</legend>
    <div className="choice-chips mt-2">
      {EFFORT_CHOICES.map((choice) => {
        const on = number !== null && number >= choice.from && number <= choice.to;
        return <button key={choice.label} type="button" aria-pressed={on} onClick={() => onEffort(on ? "" : choice.value)}>{choice.label}</button>;
      })}
    </div>
  </fieldset>;
}
