import { benchmarkAttempts } from "./benchmarks";
import { hasCompletedActivityWork, hasTrainingEvidence, performedDistance, performedDuration, performedReps, performedWeight } from "./completion";
import { canonicalExerciseName, foldedName } from "./exercise-identity";
import { testValue } from "./test-trend";
import { convertWeight, hasAddedLoad, hasAssist, isHelpUnknown } from "./training-metrics";
import { localDate, type CardioEntry, type PinnedBenchmark, type TrainingSet, type TrainingState, type Unit } from "./training-types";
import { monSunBounds } from "./weekly-summary";

/** How far along a goal is. `percent` is null when a bar would say nothing useful. */
export type GoalProgress = { label: string; percent: number | null; done: boolean };

const WEIGHT = /(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)\b/gi;
const DISTANCE = /(\d+(?:\.\d+)?)\s*-?\s*(k|km|kms|kilomet(?:er|re)s?|mi|miles?|m|met(?:er|re)s?)\b/gi;
const MOVES: Array<[RegExp, CardioEntry["activityType"]]> = [
  [/\b(?:run|running|jog|jogging)\b/i, "run"], [/\b(?:row|rowing|erg)\b/i, "row"], [/\b(?:swim|swimming)\b/i, "swim"],
  [/\b(?:bike|cycle|cycling|ride)\b/i, "bike"], [/\b(?:ruck|rucking)\b/i, "ruck"], [/\b(?:walk|walking)\b/i, "walk"], [/\b(?:hike|hiking)\b/i, "hike"],
  // On its own a 5k is a run, but "Row 5k" is rowing, so this comes last.
  [/\b(?:5k|10k|marathon)\b/i, "run"],
];
/** Words that make it a different lift: "Bench 225" must never be measured by an incline or dumbbell bench. */
const VARIATIONS = ["incline", "decline", "dumbbell", "db", "kettlebell", "kb", "machine", "smith", "cable", "front", "romanian", "rdl", "sumo", "split", "hack", "goblet", "single", "close", "leg", "push", "deficit", "rack", "pause", "paused", "box", "trap", "hex", "stiff", "overhead", "jump", "bulgarian", "seated", "assisted", "banded", "negative", "wall", "zercher", "landmine", "floor", "chest", "supported", "side", "arm", "knee", "pin", "board"];
const FILLER = new Set(["a", "an", "the", "to", "for", "of", "at", "my", "i", "want", "with", "do", "get", "hit", "reach", "lift", "be", "able", "can", "in", "rep", "reps", "set", "sets", "x", "max", "1rm", "one", "by", "and", "on", "strict", "good", "full", "unbroken", "straight", "consecutive", "without", "stopping", "each", "total", "weighted", "added", "plus", "extra", "kg", "lb", "hold", "least", "minimum"]);

const BODY_WORDS = new Set(["weigh", "weight", "bodyweight", "body", "bw", "cut", "bulk", "down", "up", "slim", "gain", "lose", "drop", "stay", "under", "below", "over", "above", "around", "about", "maintain", "from", "back", "keep", "until"]);

/** What a goal that is only about covering a distance may say. Any other word ("prep block", "injury free", "race") asks for something the log cannot confirm. */
const DISTANCE_WORDS = new Set(["run", "running", "jog", "jogging", "row", "rowing", "erg", "swim", "swimming", "bike", "biking", "cycle", "cycling", "ride", "riding", "ruck", "rucking", "walk", "walking", "hike", "hiking",
  "half", "full", "marathon", "mile", "distance", "finish", "complete", "cover", "go", "first", "ever", "again", "once", "longest", "long", "single", "non", "stop", "nonstop", "break", "breaks", "continuous", "continuously", "outside", "outdoor", "outdoors", "treadmill",
  "before", "until", "within", "end", "next", "this", "new", "day", "days", "week", "weeks", "month", "months", "year", "years", "spring", "summer", "autumn", "fall", "winter", "christma", // foldedName drops a last s
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec"]);

/** "5,5 km" is 5.5 km and "1,000 m" is 1000 m. */
const plainNumbers = (text: string) => text.replace(/(\d),(\d{3})(?!\d)/g, "$1$2").replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2");
const percentOf = (part: number) => Math.max(0, Math.min(99, Math.round(part * 100)));
const clock = (seconds: number) => {
  const whole = Math.round(seconds), hours = Math.floor(whole / 3600), minutes = Math.floor((whole % 3600) / 60);
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${String(whole % 60).padStart(2, "0")}`;
};
const number = (value: number) => String(Number(value.toFixed(1)));
const kmOf = (value: number, unit: string) => /^mi/i.test(unit) ? value * 1.609344 : /^k/i.test(unit) ? value : value / 1000;

/** A distance written in the text, in km. Null when there are none or two different ones. */
function distanceIn(text: string): number | null {
  if (/half[- ]marathon/i.test(text)) return 21.0975;
  if (/marathon/i.test(text)) return 42.195;
  const found = [...text.matchAll(DISTANCE)];
  if (!found.length && /\bmile\b/i.test(text)) return 1.609344;
  return found.length === 1 ? kmOf(Number(found[0]![1]), found[0]![2]!.toLowerCase()) : null;
}
/** A time written in the text, in seconds: "22:30", "1:45:00", "30 minutes", "sub-20", "1 h 45". */
function timeIn(text: string, assumeMinutes: boolean): number | null {
  const long = /\b(\d+):(\d{2}):(\d{2})\b/.exec(text);
  if (long) return Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]);
  const short = /\b(\d{1,3}):(\d{2})\b/.exec(text);
  if (short) return Number(short[1]) * 60 + Number(short[2]);
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b(?:\s*(\d{1,2})\s*(?:m|min|minutes?)?\b)?/i.exec(text);
  if (hours) return Number(hours[1]) * 3600 + Number(hours[2] ?? 0) * 60;
  const minutes = /(\d+(?:\.\d+)?)\s*-?\s*(?:min|mins|minutes?)\b(?:\s*(\d{1,2})\s*(?:s|sec|seconds?)\b)?/i.exec(text);
  if (minutes) return Number(minutes[1]) * 60 + Number(minutes[2] ?? 0);
  const seconds = /(\d+)\s*-?\s*(?:s|secs?|seconds?)\b/i.exec(text);
  if (seconds) return Number(seconds[1]);
  const bare = assumeMinutes ? /\b(?:sub|under|below)[- ]?(\d{1,3})\b(?!\s*(?:k|km|m|mi|miles?)\b)/i.exec(text)
    // "10k in 50" is a time; "in 8 weeks" and "in 2027" are dates.
    ?? /\bin (\d{1,3})(?=\s*(?:$|[,.;(]|by\b|before\b))/i.exec(text) : null;
  return bare ? Number(bare[1]) * 60 : null;
}
/** Minutes per kilometre nobody goes under, so "sub 4 marathon" and "half marathon in 1:45" are hours. */
const FASTEST: Partial<Record<CardioEntry["activityType"], number>> = { run: 2, row: 1.5, swim: 4, bike: 0.6, ruck: 3, walk: 3, hike: 3 };
function raceTime(written: string, km: number, type: CardioEntry["activityType"]): number | null {
  // "From 24:00 to 22:00": the first time is where you are, not where you want to be.
  const text = written.replace(/\bfrom\s+(?:about\s+)?\d[\d:.]*\s*(?:min(?:ute)?s?|h(?:ou)?rs?|s(?:ec(?:ond)?s?)?)?\s*(?:down\s+)?to\b/i, " ");
  const seconds = timeIn(text, true);
  if (seconds === null || km < 3 || seconds >= km * 60 * (FASTEST[type] ?? 0)) return seconds;
  return /\d:\d{2}:\d{2}|\d\s*-?\s*(?:h|hr|hrs|hours?|min|mins|minutes?|s|secs?|seconds?)\b/i.test(text) ? seconds : seconds * 60;
}
const wordsOf = (text: string) => foldedName(text.replace(/\b(?:in a row|up to|down to)\b/gi, " ")).split(" ").filter((word) => word && !/^\d/.test(word) && !FILLER.has(word));

/** "pull up" and "pullup" are the same words, but "row" is not part of "narrow". */
const joinedWords = (parts: readonly string[], wanted: string) => parts.some((_, from) => {
  let joined = "";
  for (const part of parts.slice(from)) { joined += part; if (joined.length >= wanted.length) break; }
  return joined === wanted;
});

/** The words of a goal name this exercise, and not a variation of it. */
function wordsName(written: string[], exercise: string): boolean {
  if (!written.length) return false;
  // "Press 135" is the standing press; a bench or leg press is always named.
  const words = written.length === 1 && written[0] === "bench" ? ["bench", "press"] : written.length === 1 && written[0] === "press" ? ["overhead", "press"] : written;
  const parts = foldedName(exercise).split(" ");
  return (words.every((word) => parts.includes(word)) || joinedWords(parts, words.join(""))) && !parts.some((part) => VARIATIONS.includes(part) && !words.includes(part));
}

/** Finished sets of the exercise a goal names, or nothing when the log holds no clear match. */
function setsNamed(state: TrainingState, words: string[], today: string) {
  if (!words.length) return [];
  return state.workouts.filter((workout) => workout.status === "completed" && workout.date <= today).flatMap((workout) => workout.exercises).flatMap((exercise) => {
    if (!wordsName(words, canonicalExerciseName(exercise.name, state.exerciseAliases))) return [];
    return exercise.sets.filter((set) => set.completed && !set.skipped && !set.warmup);
  });
}
const repsOf = (set: TrainingSet) => { const text = performedReps(set).trim(); return /^[1-9]\d*$/.test(text) ? Number(text) : null; };

function weekly(text: string, state: TrainingState, today: string): GoalProgress | null {
  const found = /\b(\d)\s*(?:x|days?|times?|workouts?|sessions?|runs?|swims?|rides?|walks?|rucks?|hikes?)?\s*(?:a|per|each|every|\/)\s*week\b/i.exec(text);
  const target = found ? Number(found[1]) : 0;
  if (!target || (text.match(/\d+/g) ?? []).length > 1) return null;
  const type = MOVES.find(([pattern]) => pattern.test(text) || pattern.test(text.replace(/s\b/g, "")))?.[1];
  if (!type && !/\b(?:train|training|work ?outs?|working out|lift|lifting|gym|exercise|days?|times?|sessions?)\b/i.test(text)) return null;
  // Habits the app cannot see, such as stretching or sleep, never get a number.
  if (!type && /\b(?:stretch|mobility|yoga|sleep|eat|cook|drink|meditat|sauna|read|protein|cardio|legs?|abs|core|climb|box|martial|class)/i.test(text)) return null;
  const { start } = monSunBounds(today);
  const days = new Set(state.workouts.filter((workout) => workout.status === "completed" && workout.date >= start && workout.date <= today && hasTrainingEvidence(workout)
    && (!type || workout.cardio.some((activity) => activity.activityType === type && hasCompletedActivityWork(activity)))).map((workout) => workout.date)).size;
  return { label: `This week: ${days} of ${target}`, percent: Math.min(100, Math.round((days / target) * 100)), done: days >= target };
}

/** Farther than this in kilometres is not one session for most people. */
const ONE_GO: Partial<Record<CardioEntry["activityType"], number>> = { run: 50, walk: 50, hike: 50, ruck: 50, row: 45, swim: 10, bike: 200 };
function distanceGoal(text: string, state: TrainingState, today: string): GoalProgress | null {
  const type = MOVES.find(([pattern]) => pattern.test(text))?.[1];
  const km = distanceIn(text);
  if (!type || km === null || km <= 0 || /\b(?:a|per|each|every)\s+(?:day|week|month|year)\b/i.test(text)) return null;
  // "Run 100 km this month" adds up many runs, so the longest one says nothing about it.
  if (km > (ONE_GO[type] ?? Infinity) && /\b(?:this|in a|in one|within a|next|before|by|until|in)\s+(?:the\s+)?(?:end\s+of\s+)?(?:the\s+|this\s+)?(?:day|week|month|year|spring|summer|autumn|fall|winter|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|20\d\d)/i.test(text)) return null;
  const target = raceTime(text.replace(DISTANCE, " "), km, type);
  const done = state.workouts.filter((workout) => workout.status === "completed" && workout.date <= today)
    .flatMap((workout) => workout.cardio).filter((activity) => activity.activityType === type && hasCompletedActivityWork(activity));
  if (target === null) {
    if (/\b(?:under|below|sub|faster)\b/i.test(text)) return null;
    if (wordsOf(text.replace(DISTANCE, " ")).some((word) => !DISTANCE_WORDS.has(word))) return null;
    const longest = Math.max(0, ...done.map((activity) => performedDistance(activity) ?? 0));
    if (longest <= 0) return null;
    const metres = km < 3 && !/\b(?:km?|mi|miles?)\b/i.test(text);
    return { label: `Longest: ${metres ? `${Math.round(longest * 1000)} m` : `${number(longest)} km`}`, percent: longest >= km * 0.995 ? 100 : percentOf(longest / km), done: longest >= km * 0.995 };
  }
  // Only the same distance counts: a time from a longer or shorter one would be a guess.
  const near = (value: number | null) => value !== null && value >= km * 0.995 && value <= km * 1.03;
  const times = done.flatMap((activity) => { const minutes = performedDuration(activity); return near(performedDistance(activity)) && minutes ? [minutes * 60] : []; });
  for (const test of state.benchmarks ?? []) {
    if (test.deletedAt || MOVES.find(([pattern]) => pattern.test(`${test.name} ${test.protocol}`))?.[1] !== type) continue;
    for (const attempt of benchmarkAttempts(test)) {
      const value = testValue(attempt.result);
      if (near(distanceIn(test.name) ?? distanceIn(attempt.protocol)) && value?.time) times.push(value.value);
    }
  }
  if (!times.length) return null;
  const best = Math.min(...times);
  return { label: `Best: ${clock(best)}`, percent: best <= target ? 100 : percentOf(target / best), done: best <= target };
}

/** "Lose 10 lb" is an amount to change by, not a weight to reach. */
const isChange = (text: string) => /\b(?:lose|gain|drop|cut|bulk|slim|down|up)\b/i.test(text) && !/\b(?:to|under|below|over|above|at|around|about)\s+(?:(?:about|around|under|below|over|above)\s+)?\d/i.test(text);

/** How to write a goal such as "Cut 10 lb" so its progress can show. */
export function goalHint(goal: string, state: TrainingState, today = localDate()): GoalProgress | null {
  const text = plainNumbers(goal.trim()), weights = [...text.matchAll(WEIGHT)];
  if (weights.length !== 1 || !isChange(text)) return null;
  const rest = text.replace(WEIGHT, " ");
  if (/\d/.test(rest) || wordsOf(rest).some((word) => !BODY_WORDS.has(word))) return null;
  const amount = Number(weights[0]![1]), unit: Unit = /^k/i.test(weights[0]![2]!) ? "kg" : "lb";
  const latest = state.bodyweightEntries.filter((entry) => entry.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return null;
  const up = /\b(?:gain|bulk|up)\b/i.test(text), now = Math.round(convertWeight(latest.weight, latest.unit, unit)), target = now + (up ? amount : -amount);
  if (!(amount > 0) || amount > now / 3) return null;
  return { label: `Write “${up ? "Bulk" : "Cut"} to ${number(target)} ${unit}” to see progress`, percent: null, done: false };
}

function bodyweightGoal(text: string, target: number, unit: Unit, state: TrainingState, today: string): GoalProgress | null {
  const rest = text.replace(WEIGHT, " ");
  // "Get my bench up to 225 lb" is a lift, so every word left over has to be about body weight.
  if (/\d/.test(rest) || wordsOf(rest).some((word) => !BODY_WORDS.has(word)) || !/\b(?:weigh|weight|bodyweight|body|bw|cut|bulk|down|slim|gain|lose|drop)\b/i.test(rest) || isChange(text)) return null;
  const latest = state.bodyweightEntries.filter((entry) => entry.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return null;
  const now = convertWeight(latest.weight, latest.unit, unit), left = Math.abs(now - target);
  const losing = /\b(?:lose|cut|down|under|below|slim|drop)\b/i.test(text), gaining = /\b(?:gain|bulk|up|over|above)\b/i.test(text);
  const done = left < 0.25 || (losing && now <= target) || (gaining && now >= target);
  return { label: done ? `Now: ${number(now)} ${unit}` : `Now: ${number(now)} ${unit}, ${number(left)} to go`, percent: null, done };
}

/** The goal without its weight and its date, with short names written out. */
const liftText = (text: string) => text.replace(WEIGHT, " ").replace(/\b(?:by|before|until)\b.*$/i, " ").replace(/\bohp\b/i, "overhead press").replace(/\b(?:rdl)\b/i, "romanian deadlift");

/** Whether a goal such as "Bench 225 by May" is about this exercise. */
export const goalNamesLift = (goal: string, exercise: string) => wordsName(wordsOf(liftText(plainNumbers(goal))), exercise);

/** Whether a goal is about this test: the same distance done the same way, or the same words. */
export function goalNamesTest(goal: string, test: Pick<PinnedBenchmark, "name" | "protocol">): boolean {
  const text = plainNumbers(goal), type = MOVES.find(([pattern]) => pattern.test(text))?.[1], km = distanceIn(text);
  if (type && km !== null) {
    const tested = distanceIn(test.name) ?? distanceIn(test.protocol);
    return tested !== null && Math.abs(tested - km) <= km * 0.005 && MOVES.find(([pattern]) => pattern.test(`${test.name} ${test.protocol}`))?.[1] === type;
  }
  return wordsName(wordsOf(liftText(text)), test.name);
}

function liftGoal(text: string, target: number, unit: Unit, state: TrainingState, today: string): GoalProgress | null {
  const plain = liftText(text);
  const written = /(?:\bx|×|\bfor|\*)\s*(\d{1,2})\b/i.exec(plain) ?? /\b(\d{1,2})\s*(?:reps?|times)\b/i.exec(plain);
  const reps = written ? Number(written[1]) : 1;
  // Any other number (a date, a pace, sets) means the goal says more than this can measure.
  if (reps < 1 || (plain.match(/\d+(?:\.\d+)?/g) ?? []).length > (written ? 1 : 0)) return null;
  const words = wordsOf(plain);
  const added = /\+|\b(?:added|weighted|extra)\b/i.test(text) || /pullup|chinup|dip$/.test(words.join(""));
  const strength = (weight: number, count: number) => count === 1 ? weight : weight * (1 + Math.min(count, 12) / 30);
  let best: { weight: number; reps: number; unit: Unit; score: number } | null = null, done = false;
  for (const set of setsNamed(state, words, today)) {
    const count = repsOf(set), raw = performedWeight(set);
    if (count === null || raw === null || raw <= 0 || hasAssist(set, raw) || (added ? !hasAddedLoad(set, raw) : set.loadType !== "weighted" || set.weightMode === "added")) continue;
    const weight = convertWeight(raw, set.unit, unit), score = strength(weight, count);
    if (weight >= target - 0.05 && count >= reps) done = true;
    if (!best || score > best.score) best = { weight: raw, reps: count, unit: set.unit, score };
  }
  if (!best) return null;
  return { label: `Best: ${added ? "+" : ""}${number(best.weight)} ${best.unit} × ${best.reps}`, percent: done ? 100 : percentOf(best.score / strength(target, reps)), done };
}

function countGoal(text: string, state: TrainingState, today: string): GoalProgress | null {
  const hold = /\b(?:plank|hang|hold|wall[- ]?sit|l-?sit|handstand)\b/i.test(text);
  if (hold) {
    const target = timeIn(text, false);
    if (!target) return null;
    const words = wordsOf(text.replace(/\d+(?::\d+)*(?:\.\d+)?\s*-?\s*(?:h|hours?|m|mins?|minutes?|s|secs?|seconds?)?\b/gi, " "));
    const times = setsNamed(state, words, today).flatMap((set) => { const value = testValue(performedReps(set)); return value?.time ? [value.value] : []; });
    if (!times.length) return null;
    const best = Math.max(...times);
    return { label: `Best: ${best < 60 ? `${Math.round(best)} sec` : clock(best)}`, percent: best >= target ? 100 : percentOf(best / target), done: best >= target };
  }
  const numbers = text.match(/\d+(?:\.\d+)?/g) ?? [];
  if (numbers.length !== 1 || !/^\d{1,3}$/.test(numbers[0]!) || /\b(?:a|per|each|every)\s+(?:day|week|month|year)\b|\bdaily\b|%/i.test(text)) return null;
  // "Squat 225" is a weight, even when only bodyweight squats are logged.
  if (Number(numbers[0]) >= 40 && /\b(?:squat|bench|deadlift|press|row|clean|snatch|curl)\s+\d+\s*$/i.test(text.trim())) return null;
  const target = Number(numbers[0]);
  const words = wordsOf(text.replace(numbers[0]!, " "));
  const counts = setsNamed(state, words, today).flatMap((set) => hasAssist(set, performedWeight(set)) || isHelpUnknown(set, performedWeight(set)) ? [] : set.loadType === "bodyweight" || set.weightMode === "added" ? repsOf(set) ?? [] : []);
  if (!counts.length || target < 1) return null;
  const best = Math.max(...counts);
  return { label: `Best: ${best} ${best === 1 ? "rep" : "reps"}`, percent: best >= target ? 100 : percentOf(best / target), done: best >= target };
}

/** Reads a goal written in plain words and finds how close the log is. Null whenever that would be a guess. */
export function goalProgress(goal: string, state: TrainingState, today = localDate()): GoalProgress | null {
  const text = plainNumbers(goal.trim().replace(/[–—]/g, "-"));
  if (!text || text.length > 160 || text.includes("\n")) return null;
  const byWeek = weekly(text, state, today);
  if (byWeek) return byWeek;
  if (/\bweek\b/i.test(text)) return null;
  const weights = [...text.matchAll(WEIGHT)];
  if (weights.length > 1) return null;
  if (weights.length === 1) {
    const target = Number(weights[0]![1]), unit: Unit = /^k/i.test(weights[0]![2]!) ? "kg" : "lb";
    if (!(target > 0) || distanceIn(text.replace(WEIGHT, " ")) !== null) return null;
    return bodyweightGoal(text, target, unit, state, today) ?? liftGoal(text, target, unit, state, today);
  }
  const measured = distanceGoal(text, state, today) ?? countGoal(text, state, today);
  if (measured) return measured;
  // "Bench 225 for 5": a big bare number next to a lift that is logged with weight is that weight.
  const bare = distanceIn(text) === null ? /\b(\d{2,3}(?:\.\d)?)\b/.exec(text) : null;
  const target = bare ? Number(bare[1]) : 0, unit = state.settings.defaultUnit;
  return target >= 40 && !/\b(?:pull|chin|push|press)[- ]?ups?\b|\bdips?\b|%|:/i.test(text) ? liftGoal(text.replace(bare![0], " "), target, unit, state, today) : null;
}
