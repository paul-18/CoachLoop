import { hasCompletedActivityWork } from "./completion";
import { localDate, makeBlankWorkout, makeCardio, type CardioEntry, type Unit, type WorkoutSession } from "./training-types";

export type WodFormat = "for_time" | "amrap" | "emom" | "rounds";
/** A CrossFit workout. It is saved as one line of plain text, so summaries, copies and older versions all read it. */
export type Wod = { format: WodFormat; /** AMRAP and EMOM length, or the time cap. */ minutes: number | null; rounds: number | null; /** "21-15-9" */ scheme: string; moves: string[] };

export const WOD_FORMATS: ReadonlyArray<{ id: WodFormat; label: string; note: string }> = [
  { id: "for_time", label: "For time", note: "Finish the work as fast as you can." },
  { id: "amrap", label: "AMRAP", note: "As many rounds as you can before time runs out." },
  { id: "emom", label: "EMOM", note: "Start the work again at the top of every minute." },
  { id: "rounds", label: "Rounds", note: "A set number of rounds, no race." },
];
export const DEFAULT_WOD: Wod = { format: "amrap", minutes: 20, rounds: null, scheme: "", moves: [] };
const LIMITS = { minutes: 180, rounds: 100, moves: 30 };

export const isCrossfit = (activity: Pick<CardioEntry, "activityType" | "name" | "segments" | "efforts">) =>
  activity.activityType === "circuit" && /\bcross ?fit\b|\bwod\b/i.test(activity.name) && !activity.segments?.length && !activity.efforts?.length;

/** Switching format keeps the moves and starts from a usual length. */
export function withFormat(wod: Wod, format: WodFormat): Wod {
  if (format === "amrap") return { ...wod, format, minutes: wod.minutes ?? 20, rounds: null, scheme: "" };
  if (format === "emom") return { ...wod, format, minutes: wod.minutes ?? 10, rounds: null, scheme: "" };
  if (format === "rounds") return { ...wod, format, minutes: null, rounds: (wod.rounds ?? 0) > 1 ? wod.rounds : 5, scheme: "" };
  return { ...wod, format, minutes: null, rounds: wod.rounds, scheme: wod.scheme };
}

/** "1,000 m row" is one number; the comma does not part two moves. */
export const joinThousands = (text: string) => text.replace(/(?<![\d.,])([1-9]\d?),(\d{3})(?![\d,])/g, "$1$2");
const cleanMove = (text: string) => joinThousands(text).replace(/[|\r\n]+/g, " ").replace(/^\s*(?:[-–—•*·▪]+|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").replace(/[.;,]+$/, "").trim().slice(0, 120);

export function wodHeading(wod: Wod): string {
  if (wod.format === "amrap") return `${wod.minutes ?? "?"} min AMRAP`;
  if (wod.format === "emom") return `${wod.minutes ?? "?"} min EMOM`;
  if (wod.format === "rounds") return `${wod.rounds ?? 1} rounds`;
  return `${wod.scheme ? `${wod.scheme} for time` : (wod.rounds ?? 0) > 1 ? `${wod.rounds} rounds for time` : "For time"}${wod.minutes ? `, ${wod.minutes} min cap` : ""}`;
}
/** Commas part the moves, so a comma inside one becomes "and". */
export const wodText = (wod: Wod) => {
  const moves = wod.moves.map(cleanMove).filter(Boolean).map((move) => move.replace(/,\s*(?![^()]*\))/g, " and "));
  return `${wodHeading(wod)}${moves.length ? `: ${moves.join(", ")}` : ""}`;
};

const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const inRange = (value: string | undefined, most: number) => { const n = Number(value); return value && Number.isFinite(n) && n > 0 && n <= most ? n : null; };
const MIN = String.raw`(\d{1,3}(?:\.\d)?)\s*(?:-\s*)?(?:min(?:ute)?s?\b|['′’])`;

const SCHEME = /^\d{1,3}(?:\s*-\s*\d{1,3}){2,}(?:\s*reps?)?$/i;

/** Reads one heading such as "AMRAP 20", "20 min AMRAP", "3 rounds for time" or "21-15-9 reps for time". */
function readHeading(line: string): Omit<Wod, "moves"> | null {
  const text = line.replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b(?=\s+rounds?\b)/gi, (word) => String(WORDS[word.toLowerCase()]));
  const scheme = /\b\d{1,3}(?:\s*-\s*\d{1,3}){2,}\b/.exec(text)?.[0].replace(/\s+/g, "") ?? "";
  const minutes = inRange(new RegExp(MIN, "i").exec(text)?.[1], LIMITS.minutes);
  if (/\bamrap\b|\bas many (?:rounds|reps)/i.test(text)) {
    const length = minutes ?? inRange(/\bamrap\s*[-:]?\s*(\d{1,3})\b(?!\s*(?:rounds|reps))/i.exec(text)?.[1] ?? /\b(\d{1,3})\s*amrap\b/i.exec(text)?.[1], LIMITS.minutes);
    return { format: "amrap", minutes: length, rounds: null, scheme: "" };
  }
  if (/\bemom\b|\bevery minute\b/i.test(text)) {
    const length = minutes ?? inRange(/\bemom\s*[-:]?\s*(\d{1,3})\b/i.exec(text)?.[1] ?? /\b(\d{1,3})\s*emom\b/i.exec(text)?.[1], LIMITS.minutes);
    return { format: "emom", minutes: length, rounds: null, scheme: "" };
  }
  const rounds = inRange(/\b(\d{1,3})\s*(?:rounds?\b|rft\b|x\s*rounds?\b)/i.exec(text)?.[1], LIMITS.rounds);
  if (/\bfor time\b|\brft\b/i.test(text)) return { format: "for_time", minutes, rounds, scheme };
  if (rounds && rounds > 1 && /^\W*\d{1,3}\s*rounds?\b(?:\s*(?:of|:|$))/i.test(text)) return { format: "rounds", minutes: null, rounds, scheme: "" };
  return null;
}

/** A heading that runs straight into its first move: "20 min AMRAP 5 pull-ups", "AMRAP 20 5 pull-ups", "3 rounds for time 10 burpees". */
const RUN_ON = new RegExp(String.raw`^((?:(?:${MIN}\s*(?:amrap|emom))|(?:amrap|emom)\s*${MIN}|(?:amrap|emom)\s+\d{1,3}(?=\s+\d)|(?:[\d-]+\s*(?:rounds?|reps?)?\s*)?for time|\d{1,3}\s*rft))[\s,;-]+(\d.*)$`, "i");
/** "cap 20 min", "time cap: 20", "20 min cap". */
const CAP = /[\s,;(-]*(?:(?:\btime\s*)?\bcap\b(?:\s+(?:of|at|is))?\s*[:=]?\s*(\d{1,3})(?::\d{2})?(?:\s*-?\s*min(?:ute)?s?\b)?|\b(\d{1,3})\s*-?\s*min(?:ute)?s?\s*(?:time\s*)?cap\b)\)?/i;

/** Boards write one thing many ways: "3 RDS", "AMRAP10", "5RFT", "20:00 cap", "EMOM 12 - 5 V-ups". */
const minutesOf = (minutes: number) => String(Number(minutes.toFixed(1)));
const plainHeadings = (text: string) => text
  .replace(/\b(emom)\s*[x×]\s*(?=\d)/gi, "$1 ")
  // Lengths that are not whole minutes: "AMRAP 7:30", "90 sec AMRAP", "AMRAP 1 hour".
  .replace(/\b(amrap|emom)(\s*[:=]?\s*)(\d{1,2}):([0-5]\d)(?!\d|:\d)/gi, (all, word: string, _gap, min: string, sec: string) => sec === "00" ? all : `${word} ${minutesOf(Number(min) + Number(sec) / 60)} min`)
  .replace(/(?<![\d:])(\d{1,2}):([0-5]\d)(?=\s*(?:amrap|emom)\b)/gi, (all, min: string, sec: string) => sec === "00" ? all : `${minutesOf(Number(min) + Number(sec) / 60)} min`)
  .replace(/\b(amrap)(\s*[:=]?\s*)(\d{2,3})\s*-?\s*(?:secs?|seconds?|s)\b/gi, (_all, word: string, _gap, sec: string) => `${word} ${minutesOf(Number(sec) / 60)} min`)
  .replace(/\b(\d{2,3})\s*-?\s*(?:secs?|seconds?|s)(?=\s*amrap\b)/gi, (_all, sec: string) => `${minutesOf(Number(sec) / 60)} min`)
  .replace(/\b(amrap|emom)(\s*[:=]?\s*)(\d(?:\.\d)?)\s*-?\s*(?:h|hrs?|hours?)\b/gi, (_all, word: string, _gap, hours: string) => `${word} ${Number(hours) * 60} min`)
  .replace(/\b(\d(?:\.\d)?)\s*-?\s*(?:h|hrs?|hours?)(?=\s*(?:amrap|emom)\b)/gi, (_all, hours: string) => `${Number(hours) * 60} min`)
  .replace(/\b(\d{1,3})\s*rds?\b/gi, "$1 rounds")
  .replace(/\b(amrap|emom)(?=\d)/gi, "$1 ")
  .replace(/\b(\d{1,3})(?=(?:rft|amrap|emom)\b)/gi, "$1 ")
  .replace(/(?<![\d:])(\d{1,3}):00(?:\s*min(?:ute)?s?)?(?=\s*(?:(?:time\s*)?cap|amrap|emom)\b)/gi, "$1 min")
  .replace(/\b(cap|amrap|emom)(\s*[:=]?\s*)(\d{1,3}):00(?![\d:])(?:\s*min(?:ute)?s?\b)?/gi, "$1 $3 min")
  .replace(/\b((?:amrap|emom)\s+\d{1,3})\s+[-–—]\s+/gi, "$1: ");

/** Boards leave out "for time" after a count-down such as 21-15-9. Smaller ones without a cap may be lifting, so they are not guessed. */
const withForTime = (lines: string[]) => {
  if (lines.some((line) => readHeading(line) !== null)) return lines;
  const at = lines.findIndex((line) => /^\d{1,3}(?:\s*-\s*\d{1,3}){2,}(?![\d-])/.test(line));
  const match = /^(\d{1,3}(?:\s*-\s*\d{1,3}){2,})(?:\s*reps?\b)?(?:\s+of\b)?[\s:,]*(.*)$/i.exec(lines[at] ?? "");
  if (!match || at > 3) return lines;
  const counts = match[1]!.split("-").map(Number), capped = lines.some((line) => CAP.test(line));
  const moves = [match[2]!, ...lines.slice(at + 1)].flatMap((line) => line.replace(CAP, " ").split(",")).filter((move) => /\p{L}{3}/u.test(move));
  if (!counts.every((count, index) => index === 0 || count < counts[index - 1]!) || (counts[0]! < 21 && !capped) || moves.length < 2) return lines;
  return lines.map((line, index) => index === at ? `${match[1]} for time: ${match[2]}` : line);
};

/** "Back squat 5 x 5": sets and reps. Read as part of a timed workout it would be lost, so such a plan is not guessed. */
const isLift = (line: string) => /\b\d{1,2}\s*[x×]\s*\d{1,3}\b/i.test(line);

/** Turns "20 min AMRAP: 5 pull-ups, 10 push-ups", on one line or many, into a format and its moves. Null when it is something else. */
export function parseWod(source: string): (Wod & { name: string }) | null {
  if (source.length > 3000 || /\[FITLOG|\bCARDIO\||\bEXERCISE\|/i.test(source)) return null;
  const lines = withForTime(plainHeadings(joinThousands(source)).replace(/\r/g, "\n").replace(/(\d),(\d)(?=\s*-?\s*(?:min|km|kg|mi(?:les?)?\b|m\b|lbs?\b|pood))/gi, "$1.$2").split("\n").map((line) => line.replace(/[*_#`]+/g, "").replace(/^["“”]+|["“”]+$/g, "").trim()).filter(Boolean));
  const at = lines.findIndex((line) => readHeading(line) !== null);
  if (at < 0 || at > 3 || lines.slice(0, at).some(isLift)) return null;
  // "Helen: 3 rounds for time: …" starts with the name.
  const named = at === 0 ? /^([^:\d]{2,40}):\s*(.+)$/.exec(lines[0]!) : null;
  const ownName = named && !readHeading(named[1]!) && readHeading(named[2]!) ? named[1]!.trim() : "";
  const line = (ownName ? named![2]! : lines[at]!).replace(/\b(amrap|emom|for time|rft)\s+[-–—]\s+/i, "$1: ");
  // The heading ends at a colon or "of"; what follows on the same line is already a move.
  const split = /^(.*?(?:amrap|emom|every minute|for time|rft|rounds?|cap|min(?:ute)?s?|\d)\b[^:]*?)(?::\s*|\s+of\s*:?\s+)(.*)$/i.exec(line);
  const runOn = split ? null : RUN_ON.exec(line) ?? /^(\d+(?:\s*-\s*\d+){2,}\s*(?:reps?\s*)?for time)[\s,;-]+(\D.*)$/i.exec(line);
  const heading = readHeading(split?.[1] ?? runOn?.[1] ?? line) ?? readHeading(line)!;
  const rest = [split?.[2] ?? runOn?.at(-1) ?? "", ...lines.slice(at + 1)];
  let cap = heading.minutes;
  let scheme = heading.scheme;
  const moves: string[] = [];
  for (const written of rest) {
    const capped = CAP.exec(written), capMinutes = inRange(capped?.[1] ?? capped?.[2], LIMITS.minutes);
    if (capMinutes && heading.format === "for_time") cap = capMinutes;
    const part = capped && capMinutes ? written.replace(capped[0], " ") : written;
    if (SCHEME.test(part.trim())) { if (heading.format === "for_time") scheme = part.replace(/[^\d-]/g, ""); continue; }
    if (/^(?:rx|scaled?|score|notes?|goal|post)\b/i.test(part)) break;
    const pieces = part.split(/,\s*(?![^()]*\))|;|\s\+\s|\s+(?:and\s+)?then\s+(?=\d)|\s+\/\s+(?=\d+\s+(?!(?:lbs?|kg|pood|in|inch|cm|m|km|cals?)\b)\p{L})/iu);
    const reps = heading.format === "for_time" ? pieces.find((piece) => SCHEME.test(piece.trim())) : undefined;
    if (reps) scheme ||= reps.replace(/[^\d-]/g, "");
    moves.push(...pieces.map(cleanMove).filter((move) => /\p{L}[\d&]?\p{L}/u.test(move)));
  }
  if (!moves.length || (heading.format === "rounds" && !moves.some((move) => /\d/.test(move)))) return null;
  const name = ownName || (at > 0 ? lines[0]!.replace(/^(?:wod|workout(?: of the day)?|crossfit)\s*[-:]\s*/i, "").replace(/:$/, "").trim().slice(0, 80) : "");
  const wod: Wod = { ...heading, scheme, minutes: cap, moves: moves.slice(0, LIMITS.moves) };
  return { ...(wod.format === "emom" || wod.format === "amrap" ? { ...wod, minutes: wod.minutes ?? (wod.format === "amrap" ? 20 : 10) } : wod), name };
}

/** Exactly what wodText writes, so a move such as "Row for time" or "Score: total reps" never changes the workout. Anything looser is read like a gym's board. */
function savedWod(text: string): Wod | null {
  const line = /^(?:(\d{1,3}(?:\.\d)?) min (AMRAP|EMOM)|(\d{1,3}) rounds|(?:(\d{1,3}(?:-\d{1,3}){2,}) for time|(\d{1,3}) rounds for time|For time)(?:, (\d{1,3}) min cap)?)(?:: (.+))?$/.exec(text.trim());
  if (!line) return null;
  const pieces = joinThousands(line[7] ?? "").split(/,\s*(?![^()]*\))/).map((piece) => piece.trim()).filter(Boolean);
  if (pieces.some((piece) => /;|\s\+\s|\bcap\b/i.test(piece) || SCHEME.test(piece))) return null;
  const moves = pieces.map(cleanMove).filter(Boolean).slice(0, LIMITS.moves);
  if (line[2]) return { format: line[2] === "AMRAP" ? "amrap" : "emom", minutes: Number(line[1]), rounds: null, scheme: "", moves };
  if (line[3]) return { format: "rounds", minutes: null, rounds: Number(line[3]), scheme: "", moves };
  return { format: "for_time", minutes: line[6] ? Number(line[6]) : null, rounds: line[5] ? Number(line[5]) : null, scheme: line[4] ?? "", moves };
}

/** The saved line of an activity, or a fresh start. */
export const wodOf = (activity: Pick<CardioEntry, "intervals">): Wod => {
  const saved = savedWod(activity.intervals);
  if (saved) return saved;
  const parsed = parseWod(activity.intervals);
  if (parsed) { const { name: _name, ...wod } = parsed; return wod; }
  const heading = activity.intervals.trim() ? readHeading(activity.intervals) : null;
  return heading ? { ...heading, moves: [] } : DEFAULT_WOD;
};

export const makeCrossfit = (wod: Wod): CardioEntry => ({ ...makeCardio("circuit", "CrossFit"), intervals: wodText(wod), plannedDurationMin: wod.format === "amrap" || wod.format === "emom" ? wod.minutes : null });

/** A whole planned workout from pasted text. */
export function workoutFromWod(source: string, unit: Unit, restSec: number): WorkoutSession | null {
  const wod = parseWod(source);
  if (!wod) return null;
  const activity = { ...makeCrossfit(wod), effortLoadUnit: unit, ruckLoadUnit: unit };
  return { ...makeBlankWorkout(unit, restSec), name: wod.name || "CrossFit", date: localDate(), status: "planned", startedAt: null, exercises: [], cardio: [activity], blockOrder: [{ type: "activity", id: activity.id }] };
}

/** What the clock says after so many seconds. */
export function wodClock(wod: Wod, seconds: number): { shown: number; label: string; minute: number | null; over: boolean } {
  const limit = (wod.minutes ?? 0) * 60;
  // Without a length there is nothing to run out, so the clock counts up.
  if (wod.format === "amrap" && !limit) return { shown: seconds, label: "so far", minute: null, over: false };
  if (wod.format === "emom" && !limit) return { shown: 60 - Math.floor(seconds) % 60, label: `left in minute ${Math.floor(seconds / 60) + 1}`, minute: Math.floor(seconds / 60) + 1, over: false };
  if (wod.format === "amrap") return { shown: Math.max(0, limit - seconds), label: "left", minute: null, over: seconds >= limit };
  if (wod.format === "emom") {
    const minute = Math.min(wod.minutes ?? 1, Math.floor(seconds / 60) + 1);
    return { shown: Math.max(0, Math.min(60, minute * 60 - seconds)), label: `left in minute ${minute} of ${wod.minutes}`, minute, over: seconds >= limit };
  }
  return { shown: seconds, label: limit ? `of ${wod.minutes} min` : "so far", minute: null, over: limit > 0 && seconds >= limit };
}

/** The last time this same workout was done, to beat or match. */
export function lastSameWod(activity: Pick<CardioEntry, "id" | "intervals">, workouts: readonly WorkoutSession[]): { activity: CardioEntry; date: string } | null {
  const key = activity.intervals.trim().toLowerCase();
  if (!key || !key.includes(":")) return null;
  return workouts.filter((workout) => workout.status === "completed" && !workout.isTemplate)
    .flatMap((workout) => workout.cardio.filter((item) => item.id !== activity.id && item.intervals.trim().toLowerCase() === key && hasCompletedActivityWork(item)).map((item) => ({ activity: item, date: workout.date })))
    .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}
