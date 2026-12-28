import { hasDoneWork, isRecordedWorkingSet } from "./completion";
import { buildWorkoutItemFromCatalog } from "./exercise-catalog";
import { exerciseIdentity } from "./exercise-identity";
import { newestFirst } from "./personal-records";
import { coverageTarget, MUSCLE_GROUPS, type MuscleGroup } from "./training-coverage";
import { localDateDaysEarlier } from "./training-insights";
import { makeWorkout, type ExerciseBlock, type ExerciseTrackingType, type TrainingState, type WorkoutSession } from "./training-types";
import { repeatWorkoutDraft } from "./workout-copy";

type Known = { name: string; slug: string; reps: string; tracking?: ExerciseTrackingType };
const lift = (name: string, slug: string, reps = "10"): Known => ({ name, slug, reps });
/** For a muscle you have no exercise for yet, from the exercise list. Weights stay empty: the app does not know them. */
export const USUAL_CHOICES: Record<MuscleGroup, readonly Known[]> = {
  Chest: [lift("Barbell Bench Press", "bench-press", "8"), lift("Incline Dumbbell Press", "incline-dumbbell-press"), lift("Cable Fly", "cable-fly", "12")],
  Lats: [lift("Lat Pulldown", "lat-pulldown"), { ...lift("Pull-Up", "pull-up", "6"), tracking: "bodyweight_optional_load" }, lift("Straight-Arm Cable Pulldown", "straight-arm-pulldown", "12")],
  "Upper back": [lift("Seated Cable Row", "seated-cable-row"), lift("Barbell Bent-Over Row", "barbell-row", "8"), lift("Chest-Supported Row", "chest-supported-row")],
  "Front delts": [lift("Dumbbell Shoulder Press", "dumbbell-shoulder-press"), lift("Arnold Press", "arnold-press"), lift("Dumbbell Front Raise", "front-raise", "12")],
  "Side delts": [lift("Dumbbell Lateral Raise", "lateral-raise", "12"), lift("Cable Lateral Raise", "cable-lateral-raise", "12")],
  "Rear delts": [lift("Rear Delt Fly Machine", "reverse-pec-deck", "12")],
  Biceps: [lift("Dumbbell Biceps Curl", "bicep-curl"), lift("Dumbbell Hammer Curl", "hammer-curl"), lift("Cable Curl", "cable-curl", "12")],
  Triceps: [lift("Cable Triceps Pushdown", "triceps-pushdown", "12"), lift("Overhead Cable Triceps Extension", "low-cable-triceps-extension", "12"), lift("Skull Crusher", "skull-crusher")],
  Forearms: [lift("Seated Dumbbell Wrist Curl", "wrist-curl", "12"), lift("Seated Dumbbell Reverse Wrist Curl", "reverse-wrist-curl", "12")],
  Abs: [lift("Cable Crunch", "cable-crunch", "12"), { ...lift("Hanging Leg Raise", "hanging-leg-raise", "8"), tracking: "bodyweight_optional_load" }, { ...lift("Plank", "plank", "30 sec"), tracking: "bodyweight_optional_load_time" }],
  Quads: [lift("Barbell Back Squat", "back-squat", "8"), lift("Leg Press Machine", "leg-press"), lift("Leg Extension Machine", "leg-extension", "12")],
  Hamstrings: [lift("Barbell Romanian Deadlift", "romanian-deadlift", "8"), lift("Seated Hamstring Curl", "seated-leg-curl", "12"), lift("Lying Leg Curl", "lying-leg-curl", "12")],
  Glutes: [lift("Barbell Hip Thrust", "hip-thrust"), lift("Dumbbell Glute Bridge", "glute-bridge", "12"), lift("Hip Abductor Machine", "hip-abduction", "12")],
  Calves: [lift("Standing Calf Raise", "standing-calf-raise", "12"), lift("Seated Calf Raise", "seated-calf-raise", "12")],
};

/** Other names of the exercises above, as in the exercise list, so one exercise is never offered twice. */
const OTHER_NAMES: Record<string, readonly string[]> = {
  "Pull-Up": ["Weighted Pull-Up"],
  "Seated Cable Row": ["Cable Row"],
  "Barbell Bent-Over Row": ["Barbell Row"],
  "Dumbbell Shoulder Press": ["Seated Dumbbell Shoulder Press", "Overhead Shoulder Press"],
  "Dumbbell Front Raise": ["Front Raise"],
  "Dumbbell Lateral Raise": ["Lateral Raise"],
  "Rear Delt Fly Machine": ["Rear Delt Fly"],
  "Dumbbell Biceps Curl": ["Bicep Curl"],
  "Dumbbell Hammer Curl": ["Hammer Curl"],
  "Cable Triceps Pushdown": ["Triceps Pushdown", "Rope Pushdown", "Cable Triceps Pressdown", "Cable Tricep Pulldown"],
  "Overhead Cable Triceps Extension": ["Overhead Triceps Extension"],
  "Skull Crusher": ["Lying Triceps Extension"],
  "Seated Dumbbell Wrist Curl": ["Wrist Curl"],
  "Seated Dumbbell Reverse Wrist Curl": ["Reverse Wrist Curl"],
  "Hanging Leg Raise": ["Leg Raise"],
  "Barbell Back Squat": ["Back Squat"],
  "Leg Press Machine": ["Leg Press"],
  "Leg Extension Machine": ["Leg Extension"],
  "Barbell Romanian Deadlift": ["Romanian Deadlift", "RDL"],
  "Seated Hamstring Curl": ["Seated Leg Curl", "Hamstring Curl"],
  "Barbell Hip Thrust": ["Hip Thrust"],
  "Dumbbell Glute Bridge": ["Glute Bridge"],
  "Hip Abductor Machine": ["Hip Abductor"],
  "Standing Calf Raise": ["Calf Raise"],
};
const SAME = new Map(Object.entries(OTHER_NAMES).flatMap(([name, others]) => others.map((other) => [exerciseIdentity(other), exerciseIdentity(name)] as const)));
const keyOf = (name: string, state: TrainingState) => { const key = exerciseIdentity(name, state.exerciseAliases); return SAME.get(key) ?? key; };

const RECENT_DAYS = 90, MOST_SETS = 5;
interface Option { key: string; exercise: ExerciseBlock; muscles: readonly MuscleGroup[]; score: number }

/** Every exercise you have done, as you did it last time, the ones done most lately first. */
function yourExercises(state: TrainingState, today: string): Option[] {
  const from = localDateDaysEarlier(RECENT_DAYS, today);
  const found = new Map<string, Option>();
  for (const workout of state.workouts.filter((item) => item.status === "completed" && !item.isTemplate && item.date <= today && hasDoneWork(item)).sort(newestFirst)) {
    for (const exercise of workout.exercises) {
      const sets = exercise.sets.filter(isRecordedWorkingSet), key = keyOf(exercise.name, state);
      if (!key || !sets.length) continue;
      const held = found.get(key), score = workout.date >= from ? 1 : 0.1;
      if (held) { held.score += score; continue; }
      const muscles = coverageTarget(state, exercise.name)?.primary ?? [];
      if (muscles.length) found.set(key, { key, muscles, score, exercise: { ...exercise, supersetId: undefined, substitutedFor: undefined, substitutedForId: undefined, substitutionReason: undefined, coachNotes: "", sets: sets.slice(0, MOST_SETS) } });
    }
  }
  return [...found.values()].sort((a, b) => b.score - a.score);
}

const perMuscle = (picked: number) => picked === 1 ? 3 : picked <= 3 ? 2 : 1;

/** Exercises for the picked muscles, your own first, then a usual one with the weight left empty. */
function chooseExercises(state: TrainingState, picked: readonly MuscleGroup[], today: string): ExerciseBlock[] {
  const own = yourExercises(state, today), chosen = new Map<string, Option>();
  const { defaultUnit, defaultRestSec } = state.settings;
  const usual = (muscle: MuscleGroup): Option[] => USUAL_CHOICES[muscle].flatMap((item) => {
    const built = buildWorkoutItemFromCatalog({ id: item.slug, slug: item.slug, name: item.name, category: "", svg: "", trackingType: item.tracking ?? "weight_reps", aliases: [] }, defaultUnit, defaultRestSec);
    return built.kind === "exercise" ? [{ key: keyOf(item.name, state), muscles: [muscle], score: 0, exercise: { ...built.exercise, sets: built.exercise.sets.map((set) => ({ ...set, plannedReps: item.reps })) } }] : [];
  });
  // One round at a time, so every muscle has its first exercise before any has its second.
  for (let round = 1; round <= perMuscle(picked.length); round += 1) for (const muscle of picked) {
    if ([...chosen.values()].filter((option) => option.muscles.includes(muscle)).length >= round) continue;
    const next = [...own.filter((option) => option.muscles.includes(muscle)), ...usual(muscle)].find((option) => !chosen.has(option.key));
    if (next) chosen.set(next.key, next);
  }
  return [...chosen.values()].map((option) => option.exercise);
}

const LEGS: readonly MuscleGroup[] = ["Quads", "Hamstrings", "Glutes", "Calves"];
/** "Chest and triceps", "Legs", "Full body". */
export function muscleWorkoutName(picked: readonly MuscleGroup[]): string {
  const names = MUSCLE_GROUPS.filter((muscle) => picked.includes(muscle)), legs = names.filter((muscle) => LEGS.includes(muscle)).length;
  if (legs >= 3 && legs === names.length) return "Legs";
  if (names.length > 3) return legs > 0 && legs < names.length ? "Full body" : `${names[0]}, ${names[1]!.toLowerCase()} and more`;
  const [first = "Workout", ...rest] = names;
  const lower = rest.map((name) => name.toLowerCase());
  return lower.length ? `${[first, ...lower.slice(0, -1)].join(", ")} and ${lower.at(-1)!}` : first;
}

/** A workout ready to start for the picked muscles. Null until one is picked. */
export function muscleWorkout(state: TrainingState, picked: readonly MuscleGroup[], today: string): WorkoutSession | null {
  if (!picked.length) return null;
  const exercises = chooseExercises(state, MUSCLE_GROUPS.filter((muscle) => picked.includes(muscle)), today);
  const { defaultUnit, defaultRestSec } = state.settings;
  // The same copy as "Do one again": last time's results become today's targets, never today's results.
  return repeatWorkoutDraft({ ...makeWorkout(defaultUnit, defaultRestSec, muscleWorkoutName(picked)), exercises, blockOrder: exercises.map((exercise) => ({ type: "exercise" as const, id: exercise.id })) });
}
