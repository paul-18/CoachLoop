"use client";

/** A few choices as buttons instead of a drop-down list. */
export function ChoiceChips<T extends string>({ label, options, value, disabled, onChange }: {
  label: string; options: ReadonlyArray<readonly [T, string]>; value: T | null; disabled?: boolean; onChange: (value: T) => void;
}) {
  return <div className="choice-field">
    <p className="field-label">{label}</p>
    <div className="choice-chips" role="group" aria-label={label}>{options.map(([id, text]) =>
      <button key={id} type="button" disabled={disabled} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>
  </div>;
}
