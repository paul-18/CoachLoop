/** One scale for lifts, runs and CrossFit. The number is saved as RPE, so charts and the summary for your AI read it the same way. */
export const EFFORT_SCALE = [
  { value: "6", word: "Easy", left: "4 or more reps left", rir: "4" },
  { value: "7", word: "Comfortable", left: "3 reps left", rir: "3" },
  { value: "8", word: "Hard", left: "2 reps left", rir: "2" },
  { value: "9", word: "Very hard", left: "1 rep left", rir: "1" },
  { value: "10", word: "Everything I had", left: "0 reps left", rir: "0" },
] as const;

export type EffortStep = (typeof EFFORT_SCALE)[number];

/** The word for a typed number: 7.5 is Hard, and anything under 6.5 is Easy. */
export function effortStep(rpe: string): EffortStep | null {
  const text = rpe.trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  if (number < 1 || number > 10) return null;
  return EFFORT_SCALE[Math.min(4, Math.max(0, Math.floor(number + 0.5) - 6))]!;
}

/** Reps left are the same scale read from the other end: 2 left is an 8. */
export const effortStepForRir = (rir: string): EffortStep | null => {
  const text = rir.trim();
  return /^\d+(?:\.\d+)?$/.test(text) && Number(text) <= 10 ? effortStep(String(Math.max(1, 10 - Number(text)))) : null;
};
