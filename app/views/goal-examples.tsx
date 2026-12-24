import { ChevronDown, Plus } from "lucide-react";
import type { Unit } from "../domain/training-types";

export function starterGoals(unit: Unit = "lb") {
  return unit === "kg"
    ? ["Bench press 100 kg", "Run a 5k under 30 minutes"]
    : ["Bench press 225 lb", "Run a 5k under 30 minutes"];
}

export const STARTER_GOALS = starterGoals("lb");

export function goalsAreStarter(goals: string[], _unit: Unit = "lb") {
  void _unit;
  return (["lb", "kg"] as const).some((u) => {
    const expected = starterGoals(u);
    return goals.length === expected.length && goals.every((goal, index) => goal === expected[index]);
  });
}

/** Stable list key without adding an id to saved goals. Unique text stays with the goal when it moves. */
export function goalListKey(goals: readonly string[], index: number) {
  const goal = goals[index] ?? "";
  if (!goal) return `empty-${index}`;
  const occurrence = goals.slice(0, index).filter(item => item === goal).length;
  return occurrence === 0 ? goal : `${goal}\u0000${occurrence}`;
}

/** Drafts only: the existing goal editor owns explicit Save and Cancel. */
export function GoalExamples({ unit = "lb", onChoose }: { unit?: Unit; onChoose: (text: string) => void }) {
  const examples = [...starterGoals(unit).map((text, index) => ({ label: index === 0 ? "Bench" : "5k", text })), { label: "Pull-up", text: "Do 10 pull-ups in a row" }, { label: "Bodyweight", text: unit === "kg" ? "Reach 80 kg bodyweight" : "Reach 175 lb bodyweight" }, { label: "Streak", text: "Train 3 days a week for 2 months" }];
  return <details className="sheet-more">
    <summary><span>Need ideas? Example goals</span><ChevronDown aria-hidden="true" /></summary>
    <p className="mb-3 text-sm leading-6 text-white/60">Pick one to edit, then Save. Nothing is added until you save.</p>
    <div className="goal-ideas">{examples.map(example => <button key={example.label} type="button" aria-label={`Try ${example.label.toLowerCase()} goal`} onClick={() => onChoose(example.text)}><span>{example.text}</span><Plus aria-hidden="true" /></button>)}</div>
  </details>;
}
