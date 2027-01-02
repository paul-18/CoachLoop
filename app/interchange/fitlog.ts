import { parseRepTarget, validRepTarget } from "../domain/rep-target";
import { canonicalExerciseName } from "../domain/exercise-identity";
import { hasAssist, isAssistedName, isHelpUnknown } from "../domain/training-metrics";
import { normalizedBlockOrder } from "../domain/block-order";
import { hasCompletedActivityWork, performedDistance, performedDuration, performedReps, roundsScore, supersetLabels, swappedOriginalExerciseMap } from "../domain/completion";
import { z } from "zod";
import { validateSyncedState } from "../persistence/training-validation";
import {
  localDate,
  defaultState,
  makeCardio,
  makeSet,
  uid,
  type CardioEntry,
  type ActivitySegment,
  type ExerciseBlock,
  type TrainingSet,
  type Unit,
  type WorkoutSession,
} from "../domain/training-types";
import { isCrossfit, joinThousands, makeCrossfit, parseWod, wodText } from "../domain/crossfit";
import { validMeasurementDate } from "../domain/training-workflow";

/** The words a FITLOG line may start with. */
const FITLOG_COMMANDS = "WORKOUT|EXERCISE|SET|REST|NOTES|CARDIO|MOBILITY|MOVE|TYPE|MODE|DURATION|DISTANCE|RUCKLOAD|HR|ELEVATION|PACE|INTENSITY|INTERVALS|EFFORT|SUPERSET|SEGMENT|REPEAT|WOD";
/** AI chats like to decorate: "- **SET | 5 | 100 lb total**" is still a SET line. */
const DECORATED_LINE = new RegExp(String.raw`^[ \t]*(?:(?:[-*>•]+|\d{1,3}[.)])[ \t]+)?([*_\x60]{0,3})(?:(${FITLOG_COMMANDS})([*_\x60]{0,3})[ \t]*(\|.*)|(ENDREPEAT|\[\/?FITLOG(?::\d)?\])[*_\x60]{0,3}[ \t]*)$`, "gmi");
const plainFitlogLine = (_line: string, opening: string, command?: string, closing?: string, rest = "", bare?: string) => {
  if (bare) return bare;
  // Only marks that were opened on this line are closed, so a note that ends in * keeps it.
  const text = opening && !closing ? rest.trimEnd().replace(/[*_\x60]{1,3}$/, "") : rest;
  return `${command}${text}`;
};

/** Fields each line can hold, so a stray | at the end of a line is not one more. */
const FIELDS: Record<string, number> = { WORKOUT: 2, EXERCISE: 1, CARDIO: 1, MOBILITY: 1, MOVE: 2, REST: 1, TYPE: 1, MODE: 1, DURATION: 1, DISTANCE: 1, RUCKLOAD: 1, HR: 1, ELEVATION: 1, PACE: 1, INTENSITY: 1, INTERVALS: 1, NOTES: 1, SUPERSET: 1, REPEAT: 1, SET: 4, EFFORT: 4 };
const TYPE_WORDS: Record<string, string> = { running: "run", jog: "run", jogging: "run", cycling: "bike", cycle: "bike", biking: "bike", rowing: "row", walking: "walk", hiking: "hike", swimming: "swim", rucking: "ruck" };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "Saturday, January 2, 2027" and "2 Jan 2027" are clear. 01/02/2027 could be two dates, so it is left alone. */
const writtenDate = (text: string) => {
  const day = text.replace(/^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?\s+/i, "").trim();
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(day);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
  const monthFirst = /^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(day), dayFirst = /^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})\.?,? (\d{4})$/i.exec(day);
  const [word, number, year] = monthFirst ? [monthFirst[1]!, monthFirst[2]!, monthFirst[3]!] : dayFirst ? [dayFirst[2]!, dayFirst[1]!, dayFirst[3]!] : [];
  if (!word || !number || !year) return text;
  const month = MONTHS.indexOf(word.slice(0, 3).toLowerCase());
  const full = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][month];
  return full && (full.startsWith(word.toLowerCase()) || word.toLowerCase() === "sept") ? `${year}-${String(month + 1).padStart(2, "0")}-${number.padStart(2, "0")}` : text;
};
const setTypeWord = /^(?:warm[\s_-]*up|drop(?:[\s_-]*set)?|(?:to[\s_-]*)?failure|drop[\s_-]+failure)$/i;
/** Other ways AI chats write the same thing. Anything that could mean two things is left for the reader to refuse. */
const tidyFitlogLine = (written: string) => {
  const line = written.replace(/^([ \t]*SET)[ \t]*#?\d{1,2}(?=[ \t]*\|)/i, "$1");
  const parts = line.split("|"), command = parts[0]!.trim().toUpperCase(), most = FIELDS[command];
  if (parts.length < 2 || most === undefined) return line;
  while (parts.length > most + 1 && !parts.at(-1)!.trim()) parts.pop();
  const edit = (at: number, change: (text: string) => string) => { if (parts[at] !== undefined) parts[at] = change(parts[at]!.trim()); };
  if (command === "WORKOUT") edit(2, writtenDate);
  else if (command === "TYPE") edit(1, (text) => TYPE_WORDS[text.toLowerCase()] ?? text);
  else if (command === "REST") edit(1, (text) => { const both = /^(\d+) ?m(?:in(?:ute)?s?)?(?: (\d+) ?s(?:ec(?:ond)?s?)?)?$/i.exec(text); return both ? String(Number(both[1]) * 60 + Number(both[2] ?? 0)) : text; });
  else if (command === "DURATION") edit(1, (text) => { const both = /^(\d+(?:\.\d+)?) ?h(?:(?:ou)?rs?)?(?: (\d+) ?m(?:in(?:ute)?s?)?)?$/i.exec(text); return both ? String(Number(both[1]) * 60 + Number(both[2] ?? 0)) : text; });
  else if (command === "SET") {
    edit(1, (text) => /^max(?: reps)?$/i.test(text) ? "AMRAP" : text.replace(/^(\d+(?:\s*-\s*\d+)?) ?reps?(?= |\/|$)/i, "$1").replace(/^0?0:(?:0([1-9])|([1-5]\d))(?=\D|$)/, "$1$2 sec"));
    edit(2, (text) => /^(?:-|n\/?a|none)$/i.test(text) ? "" : text.replace(/^(.*\d) ?(?:pounds?)\b/i, "$1 lb").replace(/^(.*\d) ?(?:kgs|kilos?|kilograms?)\b/i, "$1 kg").replace(/ (?:per|each) (?:dumbbell|db|arm)$/i, " each"));
    edit(3, (text) => text.replace(/ ?\[(?:cite: ?)?\d[\d, ]*\]$/i, "").replace(/^@ ?(?=\d)/, "RPE ").replace(/^(\d+(?:\.\d+)?(?: ?- ?\d+(?:\.\d+)?)?) ?(RPE|RIR)$/i, "$2 $1").replace(/^(RPE|RIR) ?[@~:]? ?(\d.*?)(?:\/10)?$/i, "$1 $2"));
    // The kind of set one column too early.
    if (setTypeWord.test(parts[3]?.trim() ?? "") && !parts[4]?.trim()) parts.splice(3, 2, "", parts[3]!);
  }
  return parts.join("|");
};

const COMMAND_CELL = String.raw`[*_\x60]{0,3}(?:${FITLOG_COMMANDS})[*_\x60]{0,3}[ \t]*\|`;
/** A reply copied as a table: "| SET | 5 | 100 lb |" is the line without its outer pipes. */
const TABLE_ROW = new RegExp(String.raw`^[ \t]*\|[ \t]*(${COMMAND_CELL}.*?)[ \t]*\|?[ \t]*$`, "gmi");
/** Near misses of the two tags, only on a line of their own. */
const plainTags = (text: string) => {
  // Short lines only: a tag is never long, and long junk must not slow the app down.
  const lines = text.split("\n").map((line) => line.length > 60 || !/FITLOG/i.test(line) ? line : line
    .replace(/^[ \t>*_\x60|-]*\[[ \t]*(?:END[ \t:/]*FITLOG|[/\\][ \t]*FITLOG[ \t:]*v?\d?|FITLOG[ \t:/]*END)[ \t]*\][ \t*_\x60|]*$/i, "[/FITLOG]")
    .replace(/^[ \t>*_\x60|-]*\[[ \t]*FITLOG[ \t:]+v?[ \t]*([123])[ \t]*\][ \t*_\x60|]*$/i, "[FITLOG:$1]"));
  // [FITLOG] with no number opens a workout when WORKOUT follows, and closes the one that is still open.
  let open = false;
  return lines.map((line, index) => {
    if (/^[ \t]*\[FITLOG:/i.test(line)) open = true;
    if (/\[\/FITLOG\]/i.test(line)) open = false;
    if (line.length > 60 || !/^[ \t>*_\x60|-]*\[[ \t]*FITLOG[ \t]*\][ \t*_\x60|]*$/i.test(line)) return line;
    if (/^[ \t>*_\x60|-]*WORKOUT\b/i.test(lines.slice(index + 1).find((next) => next.trim()) ?? "")) { open = true; return "[FITLOG:3]"; }
    if (!open) return line;
    open = false;
    return "[/FITLOG]";
  }).join("\n");
};

/** A note may mention [/FITLOG]. While the real closing line still follows, the one in the note closes nothing. */
const plainNoteTags = (text: string) => {
  if (!/^NOTES[ \t]*\|.*\[\/FITLOG\]/im.test(text)) return text;
  const lines = text.split("\n");
  let closes = false;
  for (let at = lines.length - 1; at >= 0; at -= 1) {
    const line = lines[at]!;
    if (closes && /^[ \t]*NOTES[ \t]*\|/i.test(line)) lines[at] = line.replace(/\[\/FITLOG\]/gi, "(/FITLOG)");
    else if (/^[ \t]*\[\/FITLOG\][ \t]*$/i.test(line)) closes = true;
    else if (/\[\/?FITLOG/i.test(line)) closes = false;
  }
  return lines.join("\n");
};

const normalizedFitlogText = (source: string) => plainNoteTags(plainTags(source
  .replace(/\r\n?/g, "\n")
  .replace(/[\u200B\u2060]/g, "")
  .replace(/\\([|[\]_])/g, "$1")
  .replace(/\uFEFF/g, "")
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
  .replace(/\u00a0/g, " ")
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2013\u2014]/g, "-")
  .replace(/\uFF5C/g, "|")
  // The heading of a table and the dashes under it.
  .replace(/^[ \t]*\|(?![^\n]*FITLOG)[^\n]*\n(?=[ \t]*\|[ \t]*:?-{2,})/gm, "\n")
  .replace(/^[ \t]*\|[-:| \t]*-{2}[-:| \t]*$/gm, "")
  .replace(/^[ \t]*\|[ \t]*ENDREPEAT[ \t|]*$/gmi, "ENDREPEAT")
  .replace(TABLE_ROW, "$1"))
  .replace(DECORATED_LINE, plainFitlogLine)
  .split("\n").map(tidyFitlogLine).join("\n"));

/** Stable enough to warn about an exact accidental re-paste; it is not a security hash. */
export const fitlogFingerprint = (source: string) => {
  const match = normalizedFitlogText(source).match(/\[FITLOG:[123]\]([\s\S]*?)\[\/FITLOG\]/i);
  const value = (match?.[0] ?? source).replace(/\s+/g, " ").trim().toLowerCase();
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fitlog-${(hash >>> 0).toString(16)}`;
};

const parsedWorkoutSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exercises: z.array(z.object({ name: z.string().min(1), sets: z.array(z.any()) })),
  cardio: z.array(z.object({ name: z.string().min(1) })),
});

/** "12,5" is 12.5 in much of the world. Only on lines that hold nothing but numbers. */
const NUMBER_LINES = new Set(["DURATION", "DISTANCE", "RUCKLOAD", "REST", "EFFORT"]);
const decimalPoint = (text: string) => text.replace(/(?<![\d.,])(\d+),(\d{1,2})(?![\d,])/g, "$1.$2");
/** "30 min" in a box that is already in minutes is 30. */
const bareNumber = (value: string, withUnit: RegExp) => withUnit.exec(value.trim())?.[1] ?? value;

const parseNonNegativeNumber = (value: string, field: string, max?: number): number | null => {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+(?:\.\d+)?$/.test(text)) {
    throw new Error(`${field}: expected one non-negative number.`);
  }
  const number = Number(text);
  if (!Number.isFinite(number)) {
    throw new Error(`${field}: number is outside the supported range.`);
  }
  if (max !== undefined && number > max) {
    throw new Error(`${field}: maximum supported value is ${max}.`);
  }
  return number;
};

const normalizeType = (name: string): CardioEntry["activityType"] => {
  const value = name.toLowerCase();
  if (/water[ _-]?polo/.test(value)) return "water_polo";
  if (/\bswim/.test(value)) return "swim";
  if (/\bbik(e|ing)|\b(bi)?cycl/.test(value)) return "bike";
  if (/\brow(s|ing|er|erg)?\b/.test(value)) return "row";
  if (/\bwalk/.test(value)) return "walk";
  if (/\bhik(e|ing)/.test(value)) return "hike";
  if (/\bruck/.test(value)) return "ruck";
  if (value.includes("mobility") || value.includes("stretch")) return "mobility";
  if (value.includes("yoga")) return "yoga";
  if (/\bforce/.test(value)) return "force";
  if (value.includes("soccer") || value.includes("football")) return "soccer";
  if (value.includes("grappl") || value.includes("wrestl") || value.includes("jiu jitsu")) return "grappling";
  if (value.includes("circuit")) return "circuit";
  if (/\b(run|jog)/.test(value)) return "run";
  return "other";
};

/** Trailing " -", ":", or "—" groups only. Linear so a long almost-match cannot backtrack. */
const stripTrailingSeparators = (value: string) => {
  let end = value.length;
  while (end > 0) {
    const mark = value[end - 1];
    if (mark !== "-" && mark !== ":" && mark !== "—") break;
    let cursor = end - 1;
    while (cursor > 0 && /\s/.test(value[cursor - 1])) cursor -= 1;
    end = cursor;
  }
  return value.slice(0, end);
};

const parseMobilityMove = (value: string) => {
  const trimmed = value.trim().replace(/\s+/g, " ");
  const counted = / (\d+ ?[x×] ?.+)$/i.exec(trimmed);
  const timed = / (\d+(?:\.\d+)? (?:sec|secs|seconds|min|mins|minutes)(?:\/side)?)$/i.exec(trimmed);
  const tail = [counted, timed].filter((match): match is RegExpExecArray => match !== null).sort((left, right) => left.index - right.index)[0];
  const name = stripTrailingSeparators(tail ? trimmed.slice(0, tail.index) : trimmed).trim();
  return {
    id: uid("move"),
    name: name || "Movement",
    prescription: tail?.[1]?.trim() || "",
  };
};

/** "1.000 lb": a thousand to some people, one to the reader. */
const dottedThousands = /^\D*[1-9]\d{0,2}\.\d{3}(?!\d)/;

const parseRestSeconds = (value: string) => {
  const text = value.trim();
  if (!text) return null;
  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const amount = /^(\d+(?:\.\d+)?)\s*(s|sec|seconds?|min|minutes?)?$/i.exec(text);
  if (!amount) {
    throw new Error("REST: use seconds, 2 min, or 1:30.");
  }
  return Number(amount[1]) * (/^min/i.test(amount[2] ?? "") ? 60 : 1);
};

const loadPattern = /^(?:(?:body\s*weight|bw)\s*[+\-\u2212\u2013]\s*)?(\d+(?:\.\d+)?)\s*(kg|lbs?)(?:\s+(total|combined|each|per hand|each hand|added|assisted|assist|assistance|help))?$/i;
const ruckLoadPattern = /^(\d+(?:\.\d+)?)\s*(kg|lbs?)$/i;

/** The last SET column: blank, WARMUP, DROP, FAILURE, or DROP FAILURE. Null when it says anything else. */
const parseSetType = (value: string): Partial<TrainingSet> | null => {
  const text = value.trim().toLowerCase();
  if (/^warm[\s_-]*up$/.test(text)) return { warmup: true };
  const rest = text.replace(/\bdrop(?:[\s_-]*set)?\b/, "D").replace(/\b(?:to[\s_-]*)?failure\b/, "F").replace(/[\s,+&/]+/g, "");
  if (!/^(?:D?F?|FD)$/.test(rest)) return null;
  return {
    warmup: false,
    ...(rest.includes("D") ? { dropSet: true, plannedDropSet: true } : {}),
    ...(rest.includes("F") ? { failure: true, plannedFailure: true } : {}),
  };
};

const parseEffortTarget = (value: string) => {
  const text = value.trim();
  if (!text) return { plannedRpe: "", plannedRir: "" };
  const match = /^(RPE|RIR)\s*(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/i.exec(text);
  if (!match) {
    throw new Error("SET effort: use RPE 7-8 or RIR 2, or leave the field blank.");
  }
  const minAllowed = /^rpe$/i.test(match[1]) ? 1 : 0;
  const low = Number(match[2]);
  const high = match[3] ? Number(match[3]) : low;
  if (low < minAllowed || low > 10 || high > 10 || high < low) {
    throw new Error("SET effort: use RPE 7-8 or RIR 2, or leave the field blank.");
  }
  const target = match[3] ? `${match[2]}-${match[3]}` : match[2];
  return /^rpe$/i.test(match[1])
    ? { plannedRpe: target, plannedRir: "" }
    : { plannedRpe: "", plannedRir: target };
};

/** Several workouts come back in one box, so one tap on Copy takes them all. The label lines sit outside the tags and import skips them. */
export const ONE_COPY_BOX = "all together in ONE fenced plain-text code block, so I can copy them with one tap. Never use a separate code block per workout, even if earlier answers in this chat did. Above each workout write its number on its own line: (FITLOG 1), (FITLOG 2) and so on. That number is only a label: the 3 in [FITLOG:3] is the format version and stays 3 in every workout.";

export function fitlogOutputRules(blockCount = 1): string {
  const count = Math.max(1, Math.round(blockCount));
  const blockLine = count > 1
    ? `Return exactly ${count} complete FITLOG workouts, ${ONE_COPY_BOX} Open it once with \`\`\`text before the first workout and close it once with \`\`\` after the last. Put any explanation outside that code block.`
    : "Return exactly one complete FITLOG workout inside one fenced plain-text code block: open with ```text and close with ``` on separate lines. Put any explanation outside that code block.";
  return [
    "OUTPUT FORMAT — mandatory for every workout, including corrections:",
    blockLine,
    "Put [FITLOG:1] and [/FITLOG] on their own lines. Inside them, start with WORKOUT|name|YYYY-MM-DD.",
    "Put EVERY command on its own actual newline (WORKOUT, EXERCISE, SET, REST, NOTES, CARDIO, TYPE, EFFORT, MOBILITY, MOVE and the rest), never joined into a paragraph. Word wrapping is not a newline, and neither is a literal \\n.",
    "Inside the block use no bullets, tables or HTML, and no pipe characters in names or notes. Keep blank columns and their pipes.",
    "Before responding, check that every line has one command and only its permitted fields. On a correction, return the entire corrected multiline block.",
  ].join("\n");
}


export function fitlogV3Instructions(blockCount = 1): string {
  const count = Math.max(1, Math.round(blockCount));
  const closingLine = count > 1
    ? `Only include fields relevant to the requested workouts. Give each of the ${count} requested workouts its own [FITLOG:3] and [/FITLOG] tags, all inside the one code block, and leave out these examples.`
    : "Only include fields relevant to the requested workout. Wrap the chosen workout in one FITLOG block, not all of these examples.";
  return `${fitlogOutputRules(count).replaceAll("FITLOG:1", "FITLOG:3")}

Use FITLOG version 3 for every workout. Blocks appear in performance order.

RULES
- Write prescriptions, never completed results. Leave out anything unspecified; do not invent loads, distances, times, HR or elevation.
- Keep exercise names exact and consistent, including the variation (barbell, dumbbell, assisted).
- NOTES under an exercise or activity are short technique cues. NOTES before the first block are session coach cues. Both stay separate from the athlete's own notes.

STRENGTH
EXERCISE|name, then one SET|reps|load|effort|type line per prescribed set, then one REST line per exercise in seconds. REST covers the whole block; put exceptions in NOTES.
- Reps: a positive whole number or increasing range (10 or 8-10), plus /side for unilateral work (10/side), or a time (30 sec). No other text: SET|10 slow reps|10 lb total|RPE 7 is invalid. Do not double 10/side into 20; the app counts both sides in volume. The athlete enters actual reps when logging.
- Holds (plank, dead hang) are EXERCISE blocks: SET|30 sec|Bodyweight|RPE 7, or 30 sec/side. Never CARDIO or EFFORT.
- Load: 185 lb total, 40 lb each, 25 lb added, 40 lb assisted, Bodyweight (unweighted only), or blank if unspecified. Assisted is the help a machine or band takes off the athlete, as on assisted pull-ups and dips: less is harder. Never write it as added or total load.
- Effort: RPE 7-8, RIR 2, or blank.
- Type, optional: WARMUP (minimal and clearly lighter), DROP, FAILURE or DROP FAILURE. A DROP set follows the set above it with less load and no rest. Use DROP and FAILURE only when they serve the goal, never on warm-ups.
- Supersets: add SUPERSET|A (or SUPERSET|B) under each paired EXERCISE.
EXERCISE|Barbell Bench Press
SET|5|135 lb total||WARMUP
SET|6-8|185 lb total|RIR 2
SET|10-12|135 lb total||DROP FAILURE
REST|180
NOTES|Keep the descent controlled.
EXERCISE|Pallof Press
SET|10/side|10 lb total|RPE 7
REST|45

ACTIVITIES
Start with CARDIO|name or MOBILITY|name, then one TYPE line and one MODE line.
- TYPE: run, swim, water_polo, bike, row, walk, hike, ruck, mobility, circuit, crossfit, force, soccer, grappling, yoga or other. Mixed run/walk is normally TYPE|run.
- MODE|summary has no SEGMENT lines. MODE|segments has one or more.
- CARDIO needs DURATION|minutes, DISTANCE|km (also for swim and row) or SEGMENT lines. DURATION and DISTANCE cover the whole session with recovery, warm-up and cool-down, never one repeat.
- Optional: INTENSITY|description, HR|145, ELEVATION|100, PACE|5:30/km, RUCKLOAD|45 lb.
- Runs with intervals in summary mode: INTERVALS|6 x (3 min run / 1 min walk), in this single stage format with ASCII x.
- MOBILITY: one MOVE|name|prescription line per move, as N x .../side or N x ... sec, such as MOVE|Adductor rock-back|2 x 8/side or MOVE|Hip flexor stretch|2 x 30 sec. Never SEGMENT lines.
- Yoga, grappling, soccer and water polo are post-session: MODE|summary with DURATION and NOTES, never SEGMENT lines.

CROSSFIT, and any workout board or photo of one: CARDIO|name, TYPE|crossfit, then one WOD line and no MODE, SEGMENT or MOVE lines.
- WOD|format: moves, parted by commas. Formats: 20 min AMRAP, 12 min EMOM, 21-15-9 for time, 5 rounds for time, For time, or 4 rounds. A time cap goes in the format: 5 rounds for time, 15 min cap.
- Copy the reps, loads and distances as written on the board, with units. If something cannot be read, ask; do not guess. Do not write scores or times already done.
- Strength work on the same board is its own EXERCISE block, in the order it is done.
CARDIO|Cindy
TYPE|crossfit
WOD|20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats

SEGMENTS, one line per planned interval or station: SEGMENT|kind|duration|distance|label
- Kind: run, walk, rest or other. For bike, row, hike, and other non-run activities, use kind other.
- Duration: blank, or with a unit or clock (30 sec, 4 min, 4:30). Distance: blank, or with m or km. A bare number is invalid.
- Label: optional, without | (Tempo, Freestyle, Push-ups x15).
- REPEAT|N ... ENDREPEAT repeats a pattern: N from 2 to 50, no nesting, at most 100 expanded segments in the workout. One iteration is one run repetition, circuit round or swim set.
- Circuits: one labeled station per line, kind rest for rests, blank duration for rep stations. Session time goes in DURATION. AMRAP has no fixed rounds: use TYPE|crossfit with a WOD line, never REPEAT with an invented round count.
- Swim: distances in m; label each set with the stroke.
CARDIO|Garage circuit
TYPE|circuit
MODE|segments
DURATION|20
REPEAT|4
SEGMENT|other|||Push-ups x15
SEGMENT|rest|20 sec||
ENDREPEAT

REPEATED DRAGS, CARRIES, SLED WORK OR SPRINTS: one EFFORT|distance m|load lb or kg|target seconds line per effort. Leave unused columns blank, use one load unit, and one REST line per activity.
CARDIO|Sandbag drag practice
TYPE|force
EFFORT|20 m|90 lb|10 sec
EFFORT|20 m|90 lb|10 sec
REST|120

${closingLine}`;
}

export const FITLOG_V3_INSTRUCTIONS = fitlogV3Instructions(1);

/** Sent to the same chat after an answer the app could not read. */
export const FITLOG_FIX_REQUEST = `My workout app could not read your last answer. Write the same workout again, using exactly this format. If it had several workouts, send all of them again, each with its own [FITLOG:3] and [/FITLOG] tags, together in the one code block.\n\n${FITLOG_V3_INSTRUCTIONS}`;

export function fitlogV3Reminder(blockCount = 1): string {
  return `${fitlogOutputRules(blockCount).replaceAll("FITLOG:1", "FITLOG:3")}
Keep version 3 fields and separators. Blocks appear in performance order. The examples below describe separate lines, not a semicolon-separated paragraph.
Strength: EXERCISE|consistent exact name; one SET|whole reps or range, /side if unilateral|explicit load|RPE 7-8 or RIR 2|optional WARMUP, DROP, FAILURE or DROP FAILURE per set (DROP = less load straight after the set above, no rest); one REST|seconds per exercise (whole-block target, not per-set rest; exceptions in NOTES). Loads: 185 lb total, 40 lb each, 25 lb added, Bodyweight, or blank if unspecified. Minimal lighter warm-ups. The athlete enters actual reps during logging.
SET reps must be a positive whole number or increasing range (10 or 8-10), with /side added for unilateral work: SET|10/side|10 lb total|RPE 7. Holds such as a plank or dead hang are EXERCISE blocks with a time there: SET|30 sec|Bodyweight|RPE 7, never CARDIO or EFFORT. Never write other text in the reps column. Do not double per-side reps; the app counts both sides in volume.
CrossFit or a photo of a workout board: CARDIO|name; TYPE|crossfit; one WOD|format: moves line, such as WOD|20 min AMRAP: 5 pull-ups, 10 push-ups or WOD|21-15-9 for time: thrusters 95 lb, pull-ups; no MODE line. Copy the board as written; never guess what cannot be read.
Activities: CARDIO|name; TYPE|run/ruck/bike/swim/water_polo/row/walk/hike/circuit/mobility/force/soccer/grappling/yoga/other; exactly one MODE|summary or MODE|segments per activity; optional DURATION|minutes, DISTANCE|km, INTENSITY|description. Mixed run/walk requires an explicit TYPE line, normally TYPE|run. Summary runs: INTERVALS|6 x (3 min run / 1 min walk), using this single stage format and ASCII x. Segmented runs: MODE|segments with REPEAT. Segments: SEGMENT|kind|duration|distance|optional label, kind run/walk/rest/other, duration blank or with unit/clock, distance blank or with m/km, label never | or newlines; the 4-field form still parses. REPEAT|N ... ENDREPEAT, N from 2 to 50, no nesting, at most 100 expanded segments; one iteration is one round, set, or pattern repetition. Circuits: REPEAT rounds with labeled stations, kind rest for rests, blank duration for rep stations, session time in DURATION. AMRAP has no fixed rounds: use TYPE|crossfit with a WOD line, never REPEAT with an invented round count. Swim: REPEAT sets, distances in m. Ruck: RUCKLOAD|weight lb/kg. Repeated drags/carries/sprints: EFFORT|20 m|90 lb|10 sec, one line per effort; blank unused columns; same load unit; one REST|seconds per activity (whole-block target, not per-effort rest). Mobility: MOVE|name|prescription using N x .../side or N x ... sec, never SEGMENT lines. Yoga, grappling, soccer, and water polo are post-session only: MODE|summary with DURATION and NOTES, never SEGMENT lines.
Omit unspecified targets instead of inventing them. Put short NOTES directly below their exercise/activity, or at workout level before the first block for session coach cues. Targets and coach cues never become actual results until accepted during logging.`;
}

export const FITLOG_V3_REMINDER = fitlogV3Reminder(1);

/** Looks like a plan someone wrote by hand, not a FITLOG with a mistake in it. */
export const isPlainPlan = (source: string) => source.trim().length >= 6 && !/\[\/?FITLOG|^[ \t>*_`\u2022-]*(?:WORKOUT|EXERCISE|SET|CARDIO|MOBILITY|SEGMENT)[ \t*_`]*\|/im.test(source);

/** What to send to any AI chat so a plan in normal words, or a photo of a board, comes back as something the app reads. */
export function fitlogRequest(plan: string, date = localDate()): string {
  const written = plan.trim();
  return `${written
    ? "Turn the workout below into FITLOG so I can paste it into Coach Loop."
    : "I am sending a photo of a workout. Read it and turn it into FITLOG so I can paste it into Coach Loop."}
Keep every exercise, set, rep, load and time as written. Do not add anything, and ask me if something is unclear.
Today is ${date}. If it covers more than one day, give each day its own [FITLOG:3] and [/FITLOG] tags and its own date, all together in the one code block.
${written ? `\nMY WORKOUT\n${written}\n` : ""}
${FITLOG_V3_INSTRUCTIONS}`;
}

export function exampleFitlogV3(date = localDate()) {
  return `[FITLOG:3]
WORKOUT|Squats and an easy run|${date}
EXERCISE|Barbell Back Squat
SET|5|135 lb total||WARMUP
SET|5|185 lb total|RPE 7
SET|5|185 lb total|RPE 8
NOTES|Brace hard at the bottom.
CARDIO|Easy run
TYPE|run
MODE|summary
DURATION|20
INTENSITY|Easy conversational effort
[/FITLOG]`;
}

export const FITLOG_EXAMPLE_SNIPPET = `[FITLOG:1]
WORKOUT|Bench practice|2026-01-15
EXERCISE|Barbell Bench Press
SET|5|135 lb total|RPE 7
REST|120
[/FITLOG]`;

export function exampleFitlog(unit: Unit = "lb") {
  const bench = unit === "kg"
    ? `SET|5|20 kg total||WARMUP
SET|5|60 kg total|RPE 7
SET|5|70 kg total|RPE 7
SET|5|75 kg total|RPE 8
SET|5|80 kg total|RPE 8
SET|3|85 kg total|RPE 8`
    : `SET|5|45 lb total||WARMUP
SET|5|135 lb total|RPE 7
SET|5|155 lb total|RPE 7
SET|5|175 lb total|RPE 8
SET|3|185 lb total|RPE 8`;
  const raise = unit === "kg" ? "4 kg each" : "10 lb each";
  return `[FITLOG:1]
WORKOUT|Example session — change it before you start|${localDate()}
CARDIO|Easy bike
TYPE|bike
DURATION|5
INTENSITY|Easy
NOTES|Five easy minutes first. Shorten it if you need to.
EXERCISE|Barbell Bench Press
${bench}
REST|120
NOTES|One light warm-up, then heavier sets. Change a load if it is too much today.
EXERCISE|Pull-up
SET|5|Bodyweight|RPE 6
REST|90
NOTES|Bodyweight. Use a shorter range if a full pull-up is not available yet.
EXERCISE|Dip
SET|6|Bodyweight|RPE 6
REST|90
NOTES|Bodyweight. Skip it if your shoulders are unhappy.
EXERCISE|Dumbbell Lateral Raise
SET|10|${raise}|RPE 6
REST|60
NOTES|Light dumbbells, per hand. Change the load.
MOBILITY|Easy mobility
MOVE|Hip flexor stretch|2 x 30 sec
MOVE|Doorway chest stretch|2 x 30 sec
NOTES|Comfortable range only.
[/FITLOG]`;
}

export function exampleSafeImportFitlog(unit: Unit = "lb") {
  const bench = unit === "kg"
    ? `SET|5|20 kg total||WARMUP
SET|5|60 kg total|RPE 7
SET|5|70 kg total|RPE 7
SET|3|80 kg total|RPE 8`
    : `SET|5|45 lb total||WARMUP
SET|5|135 lb total|RPE 7
SET|5|155 lb total|RPE 7
SET|3|175 lb total|RPE 8`;

  const legPress = unit === "kg"
    ? `SET|10|80 kg total|RPE 7
SET|10|120 kg total|RPE 8
SET|8|160 kg total|RPE 8`
    : `SET|10|180 lb total|RPE 7
SET|10|270 lb total|RPE 8
SET|8|360 lb total|RPE 8`;

  return `[FITLOG:3]
WORKOUT|Example session — change it before you start|${localDate()}
EXERCISE|Barbell Bench Press
${bench}
REST|120
NOTES|One light warm-up, then heavier sets. Change a load if it does not fit you today.
EXERCISE|Leg Press
${legPress}
REST|90
NOTES|Plate math calculates automatically from total weight.
CARDIO|Interval run
TYPE|run
MODE|summary
DURATION|20
DISTANCE|3.2
INTERVALS|4 x (3 min run / 1 min walk)
INTENSITY|Comfortable tempo pace
NOTES|Brisk walk recovery between run intervals.
CARDIO|Easy mobility
TYPE|mobility
MODE|summary
MOVE|Hip flexor stretch|2 x 30 sec
MOVE|Doorway chest stretch|2 x 30 sec
NOTES|Comfortable range only.
[/FITLOG]`;
}

export function exampleFitlogV2() {
  return `[FITLOG:2]
WORKOUT|Run/walk intervals|2026-01-15
CARDIO|Run/walk session
TYPE|run
MODE|segments
REPEAT|6
SEGMENT|run|4 min|
SEGMENT|walk|1 min|
ENDREPEAT
SEGMENT|run|10 min|
[/FITLOG]`;
}

export const MAX_BATCH_FITLOG_WORKOUTS = 14;

/** Extracts individual complete FITLOG v1/v2/v3 blocks from a single paste for multi-day or template imports. */
export const extractFitlogBlocks = (source: string): string[] => {
  if (source.length > 500_000) {
    throw new Error("This paste is too large to import. Keep batches within 14 workouts.");
  }
  const cleaned = normalizedFitlogText(source);
  const openingTags = [...cleaned.matchAll(/^[^\S\n]*\[FITLOG:([^\]]+)\]/gmi)];
  const malformed = openingTags.find((tag) => !["1", "2", "3"].includes(tag[1] ?? ""));
  if (malformed) {
    const rawVer = malformed[1] ?? "";
    if (["1", "2", "3"].includes(rawVer.trim())) {
      throw new Error(`Malformed FITLOG version tag [FITLOG:${rawVer}]. Use [FITLOG:1], [FITLOG:2], or [FITLOG:3] with no spaces.`);
    }
    throw new Error(`Unsupported FITLOG version ${rawVer}. Use FITLOG:1, FITLOG:2, or FITLOG:3.`);
  }
  const blocks: string[] = [];
  const lower = cleaned.toLowerCase();
  let pos = 0;
  while (pos < cleaned.length) {
    const start1 = lower.indexOf("[fitlog:1]", pos);
    const start2 = lower.indexOf("[fitlog:2]", pos);
    const start3 = lower.indexOf("[fitlog:3]", pos);
    const candidates = [start1, start2, start3].filter((idx) => idx >= 0);
    if (!candidates.length) break;
    const start = Math.min(...candidates);
    const end = lower.indexOf("[/fitlog]", start + 10);
    if (end < 0) break;
    blocks.push(cleaned.slice(start, end + "[/fitlog]".length));
    pos = end + "[/fitlog]".length;
  }
  if (openingTags.length > 0 && blocks.length !== openingTags.length) {
    if (openingTags.length > 1) {
      const cut = openingTags.findIndex((tag, index) => !/\[\/FITLOG\]/i.test(cleaned.slice(tag.index, openingTags[index + 1]?.index)));
      if (cut >= 0) {
        const name = /^\s*WORKOUT\|([^|\r\n]+)/im.exec(cleaned.slice(openingTags[cut]!.index, openingTags[cut + 1]?.index))?.[1]?.trim();
        throw new Error(`Workout ${cut + 1}${name ? ` (${name})` : ""} is cut off: missing closing [/FITLOG] line.`);
      }
    }
    throw new Error("Incomplete FITLOG block: missing closing [/FITLOG] tag. Check that every block finishes with [/FITLOG].");
  }
  return blocks;
};

const blockName = (text: string) => /^\s*WORKOUT\|([^|\r\n]+)/im.exec(text)?.[1]?.trim() ?? "";
const openingTagsOf = (cleaned: string) => [...cleaned.matchAll(/^[^\S\n]*\[FITLOG:([^\]]+)\]/gmi)];
/** How many workouts a paste starts, whether or not each one is complete. */
export const countFitlogStarts = (source: string) => openingTagsOf(normalizedFitlogText(source)).length;

/** Every workout in a paste. One that is cut off or has a wrong version keeps its place, with the reason it cannot be read. */
const fitlogBlocksForBatch = (source: string): Array<{ text: string; error?: string }> => {
  try { return extractFitlogBlocks(source).map((text) => ({ text })); } catch (cause) {
    const cleaned = source.length > 500_000 ? "" : normalizedFitlogText(source), tags = openingTagsOf(cleaned);
    if (tags.length < 2) throw cause;
    return tags.map((tag, index) => {
      const slice = cleaned.slice(tag.index, tags[index + 1]?.index), end = /\[\/FITLOG\]/i.exec(slice), name = blockName(slice);
      if (!["1", "2", "3"].includes(tag[1] ?? "")) return { text: slice, error: `Unsupported FITLOG version ${tag[1]}. Use FITLOG:1, FITLOG:2, or FITLOG:3.` };
      return end ? { text: slice.slice(0, end.index + end[0].length) } : { text: slice, error: `Workout ${index + 1}${name ? ` (${name})` : ""} is cut off: missing closing [/FITLOG] line.` };
    });
  }
};

/** Parses 1 to 14 complete FITLOG blocks independently, preserving per-workout recovery and fingerprints. */
export const parseFitlogBatch = (source: string, defaultUnit: Unit = "lb", aliases: Record<string, string> = {}): WorkoutSession[] => {
  const blocks = extractFitlogBlocks(source);
  if (!blocks.length) {
    throw new Error("No complete [FITLOG]...[/FITLOG] workouts found. Check that each block starts with [FITLOG:3] and ends with [/FITLOG].");
  }
  if (blocks.length > MAX_BATCH_FITLOG_WORKOUTS) {
    throw new Error(`Import up to ${MAX_BATCH_FITLOG_WORKOUTS} workouts at once (found ${blocks.length}).`);
  }
  return blocks.map((block, index) => {
    try {
      return parseFitlogWithRecovery(block, defaultUnit, aliases);
    } catch (error) {
      if (blocks.length === 1) throw error;
      const reason = error instanceof Error ? error.message : "Could not read this workout.";
      throw new Error(`Workout ${index + 1}: ${reason}`);
    }
  });
};

/** Parses 1 to 14 FITLOG blocks independently, skipping malformed blocks while returning valid workouts. */
export const parseFitlogBatchWithRecovery = (
  source: string,
  defaultUnit: Unit = "lb",
  aliases: Record<string, string> = {},
  knownNames: ReadonlySet<string> = new Set(),
): { workouts: WorkoutSession[]; skippedBlocks: Array<{ index: number; name: string; error: string }> } => {
  const blocks = fitlogBlocksForBatch(source);
  if (!blocks.length) {
    throw new Error("No complete [FITLOG]...[/FITLOG] workouts found. Check that each block starts with [FITLOG:3] and ends with [/FITLOG].");
  }
  if (blocks.length > MAX_BATCH_FITLOG_WORKOUTS) {
    throw new Error(`Import up to ${MAX_BATCH_FITLOG_WORKOUTS} workouts at once (found ${blocks.length}).`);
  }
  const workouts: WorkoutSession[] = [];
  const skippedBlocks: Array<{ index: number; name: string; error: string }> = [];
  blocks.forEach(({ text, error: broken }, index) => {
    try {
      if (broken) throw new Error(broken);
      workouts.push(parseFitlogWithRecovery(text, defaultUnit, aliases, knownNames));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Could not read this workout.";
      if (blocks.length === 1) throw error;
      skippedBlocks.push({ index: index + 1, name: blockName(text), error: reason });
    }
  });
  if (!workouts.length) {
    throw new Error(skippedBlocks[0]?.error ?? "None of these workouts could be read.");
  }
  return { workouts, skippedBlocks };
};

export const parseFitlog = (source: string, defaultUnit: Unit = "lb", aliases: Record<string, string> = {}): WorkoutSession => {
  if (source.length > 250_000) throw new Error("This workout text is too large. Paste one workout at a time.");
  const cleaned = normalizedFitlogText(source);
  const firstTag = cleaned.match(/^[^\S\n]*\[FITLOG:([^\]]+)\]/im)?.[1] ?? cleaned.match(/\[FITLOG:([^\]]+)\]/i)?.[1];
  if (firstTag && !["1", "2", "3"].includes(firstTag) && ["1", "2", "3"].includes(firstTag.trim())) {
    throw new Error(`Malformed FITLOG version tag [FITLOG:${firstTag}]. Use [FITLOG:1], [FITLOG:2], or [FITLOG:3] with no spaces.`);
  }
  if (/^[^\S\n]*\[FITLOG:[123]\]/im.test(cleaned) && !/\[FITLOG:[123]\][\s\S]*?\[\/FITLOG\]/i.test(cleaned)) {
    throw new Error("Incomplete FITLOG block: missing closing [/FITLOG] tag. Your AI response may have been cut off—ask your AI to output the complete block.");
  }
  const firstVersion = firstTag;
  if (firstVersion === "2") return parseFitlogV2(source, defaultUnit, aliases);
  if (firstVersion === "3") return parseFitlogV3(source, defaultUnit, aliases);
  return parseFitlogV1(source, defaultUnit, aliases);
};

/** A message that only says how something was read. Nothing is missing, so the plan is still ready to import. */
export const isReadingNote = (warning: string) => /^“[^”]+”(?: and “[^”]+”)* (?:is|are) read as /.test(warning);

const WORKING_WORD = /^(?:(?:working|work|normal|regular|straight|main)(?: sets?)?|-|n\/?a|none)$/i;
const LOAD_WORD = /^(.*\d ?(?:kg|lbs?)(?: (?:total|each|added|assisted))?) \(?(barbell|machine|cable|stack|kettlebell|approx\.?|moderate|light|heavy|easy|hard)\)?$/i;
const isReadable = (read: () => unknown) => { try { return Boolean(read()); } catch { return false; } };
const isLoad = (text: string) => !text || /^(?:body\s*weight|bw)$/i.test(text) || loadPattern.test(joinThousands(text).replace(/(\d),(\d{1,2})(?!\d)/, "$1.$2"));

/** One SET line the reader refused. Null when the numbers themselves are unclear: those are never guessed. */
const repairSetLine = (line: string): { line: string; times: number; words: string[]; warmup: boolean; reads: string[] } | null => {
  const fields = line.split("|").slice(1).map((field) => field.trim());
  if (!fields.length || fields.some((field) => new RegExp(`^(?:${FITLOG_COMMANDS})$`, "i").test(field))) return null;
  let [reps = "", load = "", effort = "", type = ""] = fields;
  const words: string[] = [], reads: string[] = [];
  // An effort one column late is still an effort.
  if (!effort && type && isReadable(() => parseEffortTarget(type))) { effort = type; type = ""; fields[3] = ""; }
  const several = parseRepTarget(reps) ? null : /^(\d{1,2}) ?(?:[x×]|sets? ?(?:of|[x×])?) ?(\S.*)$/i.exec(reps);
  if (several) {
    const one = tidyFitlogLine(`SET|${several[2]}`).split("|")[1]!.trim(), target = parseRepTarget(one);
    // "5 x 185" is a weight, not 185 reps.
    if (!target || Number(several[1]) < 1 || Number(several[1]) > 10 || (target.kind === "reps" && target.high > 100)) return null;
    reads.push(`“${reps}” is read as ${several[1]} ${several[1] === "1" ? "set" : "sets"} of ${one}`);
    reps = one;
  }
  if (!parseRepTarget(reps)) return null;
  if (!isLoad(load)) {
    const word = LOAD_WORD.exec(load);
    if (word && isLoad(word[1]!)) { load = word[1]!; words.push(word[2]!); }
    else if (!/\d/.test(load) && !/^(?:RPE|RIR)\b/i.test(load)) { words.push(load); reads.push(`“${load}” is read as a note, so no weight is set`); load = ""; }
    else return null;
  }
  if (!isReadable(() => parseEffortTarget(effort))) {
    const first = /^((?:RPE|RIR) ?\d+(?:\.\d+)?(?: ?- ?\d+(?:\.\d+)?)?)[ ,;/(]+([a-z].*|\d+(?:\.\d+)?(?: ?- ?\d+(?:\.\d+)?)? ?(?:RPE|RIR)\b.*)$/i.exec(effort);
    if (first && isReadable(() => parseEffortTarget(first[1]!))) { effort = first[1]!; words.push(first[2]!.replace(/\)$/, "")); }
    else {
      // A bare 7 could be RPE or RIR, and RPE 70 is a slip: never guessed.
      if (/\d/.test(effort)) return null;
      if (!WORKING_WORD.test(effort)) words.push(effort);
      effort = "";
    }
  }
  const extra = [...(parseSetType(type) ? [] : [type]), ...fields.slice(4)].filter(Boolean);
  if (extra.length) {
    const said = extra.join(", "), sure = !/\b(?:no|not|never|without|before|short of)\b/i.test(said);
    if (!parseSetType(type)) {
      const warm = sure && /\bwarm[\s_-]*up\b/i.test(said), drop = sure && /\bdrop(?:[\s_-]*set)?\b/i.test(said), fail = sure && /\bfailure\b/i.test(said);
      type = warm ? "WARMUP" : [drop && "DROP", fail && "FAILURE"].filter(Boolean).join(" ");
    }
    if (!WORKING_WORD.test(said)) words.push(said);
  }
  return { line: `SET|${reps}|${load}|${effort}|${type}`, times: several ? Number(several[1]) : 1, words, warmup: Boolean(parseSetType(type)?.warmup), reads };
};

type FitlogLine = { text: string; /** The line in what was pasted. */ origin: number };
/** Mends lines that mean one clear thing. Words with no place of their own go to the exercise's notes, so nothing is lost. */
const repairFitlog = (cleaned: string): { lines: FitlogLine[]; reads: string[] } => {
  const lines: FitlogLine[] = [], reads: string[] = [];
  let name = "", sets: Array<{ label: string; words: string }> = [], working = 0, warmups = 0, at = 0;
  const say = (text: string) => { const line = name && !text.startsWith("No date") ? `${text} (${name}).` : `${text}.`; if (!reads.includes(line)) reads.push(line); };
  const writeNotes = () => {
    const said = [...new Set(sets.map((set) => set.words).filter(Boolean))];
    const note = said.map((words) => {
      const labels = sets.filter((set) => set.words === words).map((set) => set.label);
      return `${labels.length === sets.length && labels.length > 1 ? "All sets" : `${labels.length > 1 ? "Sets" : "Set"} ${labels.join(", ")}`}: ${words}.`;
    }).join(" ");
    // Straight after the last set, so it never lands under the next exercise.
    if (note) lines.splice(at, 0, { text: `NOTES|${note}`, origin: lines[at - 1]!.origin });
    sets = []; working = 0; warmups = 0;
  };
  cleaned.split("\n").forEach((text, index) => {
    const origin = index + 1, [command = "", value = ""] = text.split("|").map((part) => part.trim()), kind = command.toUpperCase();
    if (["WORKOUT", "EXERCISE", "CARDIO", "MOBILITY"].includes(kind) || /^\[\/FITLOG\]/i.test(command)) { writeNotes(); name = kind === "WORKOUT" ? "" : value; }
    if (kind === "WORKOUT" && value) {
      const date = text.split("|").slice(2).join("|").trim();
      if (!date || /^(?:today|YYYY-MM-DD|date|TBD)$/i.test(date)) {
        if (!/^today$/i.test(date)) say("No date was given, so today is used");
        lines.push({ text: `WORKOUT|${value}|${localDate()}`, origin });
        return;
      }
    }
    // Real lines are short; long junk is left for the reader to refuse.
    if (text.length > 400) { lines.push({ text, origin }); return; }
    if (kind === "REST" && !isReadable(() => parseRestSeconds(decimalPoint(value)) !== null)) {
      const plain = value.replace(/\s*\[[^\]]*\]$/, "").replace(/ (?:rest|between sets|per set)$/i, "");
      const range = /^(\d+(?:\.\d+)?) ?(s|sec|secs|seconds|m|min|mins|minutes)? ?(?:-|to) ?(\d+(?:\.\d+)?) ?(s|sec|secs|seconds|m|min|mins|minutes)?$/i.exec(plain);
      const minutes = /^m/i.test(range?.[4] ?? ""), seconds = range ? Number(range[3]) * (minutes ? 60 : 1) : null;
      // "2-3" alone could be minutes or seconds.
      if (range && Number(range[3]) > Number(range[1]) && (range[4] || Number(range[1]) >= 20)) {
        say(`“${plain}” is read as ${minutes ? `${range[3]} min` : `${range[3]} seconds`} of rest`);
        lines.push({ text: `REST|${seconds}`, origin });
        return;
      }
      if (plain !== value && isReadable(() => parseRestSeconds(plain) !== null)) { lines.push({ text: tidyFitlogLine(`REST|${plain}`), origin }); return; }
    }
    if (kind === "SET") {
      const repaired = repairSetLine(text);
      if (repaired) {
        repaired.reads.forEach(say);
        for (let copy = 0; copy < repaired.times; copy += 1) {
          sets.push({ label: repaired.warmup ? `W${warmups += 1}` : String(working += 1), words: repaired.words.join(", ") });
          lines.push({ text: repaired.line, origin });
        }
        at = lines.length;
        return;
      }
    }
    lines.push({ text, origin });
  });
  return { lines, reads };
};

const NAME_LABEL = /^(?:([A-H])(\d{1,2})|(\d{1,2})([A-H])?)[ \t]*(?:[.):]|[ \t]-)[ \t]*(?=\p{L})|^([A-H])(\d)[ \t]+(?=\p{L})/iu;
/** "A1. Barbell Row" is Barbell Row. A1 with A2, or 1a with 1b, is how coaches write a superset. */
const withoutNameLabels = (workout: WorkoutSession, aliases: Record<string, string>, knownNames: ReadonlySet<string>): WorkoutSession => {
  const groups = new Map<string, Array<{ id: string; label: string }>>(), renamed = new Map<string, string>();
  const exercises = workout.exercises.map((exercise) => {
    const match = NAME_LABEL.exec(exercise.name);
    if (!match) return exercise;
    // C2 Rower is a machine. Without a dot, a label counts only next to its partner, such as A1 Row and A2 Curl.
    if (match[5] && !workout.exercises.some((other) => { const label = NAME_LABEL.exec(other.name); return label?.[5]?.toUpperCase() === match[5]!.toUpperCase() && label[6] !== match[6]; })) return exercise;
    const bare = exercise.name.slice(match[0].length).trim();
    // Your own "1. My lift" keeps its number, unless it only got there from an older paste.
    if (knownNames.has(exercise.name.trim().toLowerCase()) && !knownNames.has(bare.toLowerCase())) return exercise;
    const name = canonicalExerciseName(bare, aliases) || bare;
    const group = match[1] ?? (match[4] ? match[3] : match[5]);
    if (group) groups.set(group.toUpperCase(), [...(groups.get(group.toUpperCase()) ?? []), { id: exercise.id, label: `${match[1] ?? match[3] ?? match[5]}${match[2] ?? match[4] ?? match[6]}` }]);
    renamed.set(exercise.name, name);
    return { ...exercise, name };
  });
  if (!renamed.size) return workout;
  const warnings = (workout.importWarnings ?? []).map((warning) => [...renamed].reduce((text, [from, to]) => text.replace(from, () => to), warning));
  const paired = new Map<string, string>();
  if (!exercises.some((exercise) => exercise.supersetId)) for (const members of groups.values()) {
    if (members.length < 2 || new Set(members.map((member) => member.label.toUpperCase())).size !== members.length) continue;
    const supersetId = uid("superset");
    members.forEach((member) => {
      paired.set(member.id, supersetId);
      const lost = `${exercises.find((exercise) => exercise.id === member.id)!.name} is not in a superset.`, at = warnings.findIndex((warning) => warning.startsWith(lost));
      if (at >= 0) warnings.splice(at, 1);
    });
    warnings.push(`${members.map((member) => `“${member.label}”`).join(" and ")} are read as one superset (${members.map((member) => exercises.find((exercise) => exercise.id === member.id)!.name).join(", ")}).`);
  }
  return { ...workout, importWarnings: warnings, exercises: exercises.map((exercise) => paired.has(exercise.id) ? { ...exercise, supersetId: paired.get(exercise.id) } : exercise) };
};

/** What a line that had to be left out was about, in plain words. */
const leftOutLine = (cleaned: readonly string[], number: number) => {
  const text = cleaned[number - 1]!.trim(), quote = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  const block = cleaned.slice(0, number - 1).reverse().find((line) => /^\s*(?:EXERCISE|CARDIO|MOBILITY|WORKOUT)\|/i.test(line));
  const owner = block && !/^\s*WORKOUT/i.test(block) ? block.split("|")[1]!.trim() : "";
  const what = /^SET\|/i.test(text) ? "1 set was left out" : /^REST\|/i.test(text) ? "its rest was left out" : /^SUPERSET\|/i.test(text) ? "its superset was left out" : "1 line was left out";
  return `${owner ? `${owner}: ${what}` : what.replace(/^./, (first) => first.toUpperCase())}. Line ${number} says “${quote}”.`;
};

/** Try strict parsing first. When only some lines are refused, mend the ones that are clear, leave out the rest,
 * and say so, so the user can review before importing. */
export const parseFitlogWithRecovery = (source: string, defaultUnit: Unit = "lb", aliases: Record<string, string> = {}, knownNames: ReadonlySet<string> = new Set()): WorkoutSession => {
  try {
    return withoutNameLabels(parseFitlog(source, defaultUnit, aliases), aliases, knownNames);
  } catch (initialError) {
    const cleaned = normalizedFitlogText(source), written = cleaned.split("\n");
    const { lines, reads } = repairFitlog(cleaned);
    const removed = new Set<number>();
    const skippedWarnings: string[] = [];
    const atOrigin = (message: string) => message.replace(/^Line (\d+)/, (whole, number: string) => lines[Number(number) - 1] ? `Line ${lines[Number(number) - 1]!.origin}` : whole);
    // What still stops the import once the clear lines are mended.
    let stopped: unknown = null;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        const recovered = parseFitlog(lines.map((line) => line.text).join("\n"), defaultUnit, aliases);
        if (recovered.exercises.length + recovered.cardio.length === 0) throw stopped ?? initialError;
        return withoutNameLabels({
          ...recovered,
          importFingerprint: fitlogFingerprint(cleaned),
          importWarnings: [...skippedWarnings, ...reads, ...(recovered.importWarnings ?? []).map(atOrigin)],
        }, aliases, knownNames);
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        stopped ??= new Error(atOrigin(message));
        const match = /^Line (\d+)(?:\s*·[^:]*)?:\s*(.+)$/.exec(message);
        if (!match) throw stopped;
        const lineNum = Number(match[1]);
        if (!Number.isInteger(lineNum) || lineNum < 1 || lineNum > lines.length || removed.has(lineNum)) {
          throw stopped;
        }
        if (/^(?:\[\/?FITLOG[^\]]*\]|(?:WORKOUT|EXERCISE|CARDIO|MOBILITY|REPEAT)\|)|^ENDREPEAT\b/i.test(lines[lineNum - 1]!.text.trim())) throw stopped;
        removed.add(lineNum);
        skippedWarnings.push(leftOutLine(written, lines[lineNum - 1]!.origin));
        lines[lineNum - 1] = { ...lines[lineNum - 1]!, text: "" };
      }
    }
    throw stopped;
  }
};

/** The reader's own messages about lines it accepted, in everyday words. */
export const plainImportWarning = (warning: string): string => {
  const load = /^Line \d+ · (.+), set \d+: loads without [^(]*\(such as (.+)\) are treated as (per hand|added load|help \(assisted\)|total load)\./.exec(warning);
  if (load) return `“${load[2]}” is read as ${({ "per hand": "the weight in each hand", "added load": "weight added to your body", "help (assisted)": "help from the machine", "total load": "the total weight" })[load[3]!]} (${load[1]}).`;
  const unknown = /^Line (\d+): unsupported field (.+?) was ignored\./.exec(warning);
  return unknown ? `Line ${unknown[1]} was left out. The app does not know “${unknown[2]}”.` : warning;
};

/** One-line fix for the most common AI mistakes, shown under an import error. Returns null when the error already says what to do. */
export const suggestFitlogFix = (message: string): string | null => {
  if (/^Workout \d+.* is cut off:/.test(message)) return "Ask your AI to send all the workouts again, or add [/FITLOG] on its own line where that workout ends.";
  if (/missing closing \[\/FITLOG\]/i.test(message)) return "Add [/FITLOG] on its own last line — the reply may have been cut off.";
  if (/EFFORT lines cannot be combined with MODE\|segments/i.test(message)) return "Remove MODE|segments when using EFFORT lines, or switch to MODE|summary.";
  if (/MODE must follow a CARDIO or MOBILITY line/i.test(message)) return "Place MODE|summary or MODE|segments directly under a CARDIO or MOBILITY block.";
  if (/each activity may have only one MODE line/i.test(message)) return "Keep only one MODE line inside each CARDIO or MOBILITY block.";
  if (/REPEAT requires an activity with MODE\|segments/i.test(message)) return "Put MODE|segments above the REPEAT block inside the activity.";
  if (/needs MODE\|summary or MODE\|segments/i.test(message)) return "Add MODE|summary for single-total sessions or MODE|segments when listing SEGMENT lines.";
  if (/MODE\|summary cannot contain SEGMENT lines/i.test(message)) return "Switch MODE|summary to MODE|segments if you want individual SEGMENT rows, or remove SEGMENT lines.";
  if (/MODE\|segments requires at least one SEGMENT line/i.test(message)) return "Add at least one SEGMENT|kind|duration|distance line or change MODE|segments to MODE|summary.";
  if (/recorded after the session:.*SEGMENT lines/i.test(message) || /Mobility uses MOVE lines, not SEGMENT lines/i.test(message)) return "Use MODE|summary with DURATION/NOTES (or MOVE lines for mobility) instead of SEGMENT lines.";
  if (/MODE must be summary or segments/i.test(message)) return "The MODE line takes only summary or segments — put duration and distance on DURATION and DISTANCE lines as bare numbers (minutes, km).";
  if (/RPE.*from 1 to 10/i.test(message)) return "Set RPE or target RPE to a number from 1 to 10 (e.g. RPE|8).";
  if (/\bWOD\b/.test(message)) return "Write it on one line, such as WOD|20 min AMRAP: 5 pull-ups, 10 push-ups. Other formats: 12 min EMOM, 21-15-9 for time, 5 rounds for time.";
  if (/missing date/i.test(message)) return "The WORKOUT line needs a name and a date, such as WORKOUT|Push day|2026-09-14. Add the date, then try again.";
  if (/pipe-separated|pipe characters/i.test(message)) return "Remove the | inside a name or note — use a comma instead, and keep one command per line.";
  if (/SET:.*rep target/i.test(message)) return "Reps take a whole number, a range (6-8), a per-side target (10 each side) or a time (30 sec). Put other instructions in NOTES and use 40 lb each for per-hand weight.";
  return null;
};

/** Farther or longer than this without a unit is more likely metres or seconds. It is still read as written, with a note. */
const LONGEST_KM: Partial<Record<CardioEntry["activityType"], number>> = { run: 60, walk: 60, hike: 60, ruck: 60, row: 50, swim: 15 };
const LONGEST_MIN = 900;

const parseFitlogV1 = (
  source: string,
  defaultUnit: Unit,
  aliases: Record<string, string>,
): WorkoutSession => {
  if (source.length > 250_000) throw new Error("This workout text is too large. Paste one workout at a time.");
  const cleanedSource = normalizedFitlogText(source);
  // Version dispatch applies only to new imports. Stored workouts are structured
  // evidence and must never be reparsed using this or a future FITLOG grammar.
  const blocks = [...cleanedSource.matchAll(/^[ \t]*\[FITLOG:1\]([\s\S]*?)\[\/FITLOG\]/gmi)];
  const versionSlice = blocks.length ? cleanedSource.slice(blocks[0].index!) : cleanedSource;
  const versions = [...versionSlice.matchAll(/\[FITLOG:([^\]]+)\]/gi)].map((match) => match[1]);
  if (versions.some((version) => version !== "1")) throw new Error("This app currently accepts FITLOG version 1, 2, or 3. Your saved history is unchanged.");
  const openingTags = cleanedSource.match(/^[^\S\n]*\[FITLOG:1\]/gmi) ?? [];
  if (blocks.length !== 1 || openingTags.length !== 1) {
    throw new Error("Paste exactly one complete FITLOG workout at a time.");
  }

  const firstLine = cleanedSource.slice(0, blocks[0].index! + "[FITLOG:1]".length).split(/\r?\n/).length;
  const lines = blocks[0][1]
    .split(/\r?\n/)
    .map((line, index) => ({ text: line.trim(), number: firstLine + index }))
    .filter((line) => line.text);
  const workoutHeaders = lines.filter((line) => /^WORKOUT\|/i.test(line.text));
  if (workoutHeaders.length !== 1) {
    throw new Error("Each FITLOG block must contain exactly one WORKOUT line.");
  }
  if (lines[0] !== workoutHeaders[0]) throw new Error(`Line ${lines[0]?.number}: WORKOUT must be the first line inside FITLOG.`);

  let name = "Imported workout";
  let date = localDate();
  const exercises: ExerciseBlock[] = [];
  const cardio: CardioEntry[] = [];
  const blockOrder: WorkoutSession["blockOrder"] = [];
  const warnings: string[] = [];
  const warnedLoadSemantics = new Set<string>();
  let currentExercise: ExerciseBlock | null = null;
  let currentCardio: CardioEntry | null = null;
  let workoutCoachNotes = "";
  const scalarFields = new Set<string>();
  const blockRest = new Map<string, number>();
  /** Distances and times written without a unit, checked once the activity type is known. */
  const bareTotals: Array<{ activity: CardioEntry; line: number; what: "distance" | "time" }> = [];
  const inferredActivities: { activity: CardioEntry; line: number; explicit: boolean }[] = [];
  const inferredMovesFromIntervals = new Set<CardioEntry>();
  const appendCoachNote = (current: ExerciseBlock | CardioEntry, note: string) => {
    current.coachNotes = [current.coachNotes, note].filter(Boolean).join(" ");
  };

  for (const line of lines) {
    const parts = line.text.split("|").map((part) => part.trim());
    const command = parts.shift()?.toUpperCase();
    if (command && NUMBER_LINES.has(command)) parts.forEach((part, index) => { parts[index] = decimalPoint(part); });
    const value = parts.join("|").trim();

    try {
      const arity: Record<string, number> = { WORKOUT: 2, EXERCISE: 1, CARDIO: 1, MOBILITY: 1, MOVE: 2, REST: 1, TYPE: 1, DURATION: 1, DISTANCE: 1, RUCKLOAD: 1, HR: 1, ELEVATION: 1, PACE: 1, INTENSITY: 1, INTERVALS: 1, NOTES: 1 };
      const maxFields = command === "SET" ? 4 : command === "EFFORT" ? 4 : arity[command ?? ""];
      // Diagnose joined structured commands; never guess where free-text notes end.
      if (maxFields !== undefined && parts.length > maxFields && !["NOTES", "INTERVALS", "MOVE"].includes(command ?? "") && /\s(?:WORKOUT|EXERCISE|SET|REST|NOTES|CARDIO|TYPE|EFFORT|MOBILITY|MOVE|DURATION|DISTANCE|INTENSITY|RUCKLOAD|HR|ELEVATION|PACE|INTERVALS)\|/i.test(line.text)) {
        throw new Error("Multiple FITLOG commands appear on one line. Each command needs an actual newline, not visual word wrapping. Ask your AI for the complete workout in a multiline text code block and copy it using the code block's Copy button.");
      }
      if (command === "WORKOUT" && parts.length !== arity.WORKOUT) {
        throw new Error("WORKOUT: expected 2 pipe-separated fields: WORKOUT|Name|YYYY-MM-DD (missing date or extra pipe).");
      }
      if (command && arity[command] !== undefined && parts.length !== arity[command]) throw new Error(`${command}: expected ${arity[command]} pipe-separated field${arity[command] === 1 ? "" : "s"}. Do not put pipe characters inside text.`);
      if (["EXERCISE", "CARDIO", "MOBILITY"].includes(command ?? "")) scalarFields.clear();
      if (command && ["TYPE", "DURATION", "DISTANCE", "RUCKLOAD", "HR", "ELEVATION", "PACE", "INTENSITY", "INTERVALS"].includes(command) && currentCardio) {
        if (scalarFields.has(command)) throw new Error(`${command}: this field was already supplied for this activity. Use one value.`);
        scalarFields.add(command);
      }
      if (command === "WORKOUT") {
        if (!parts[0]) throw new Error("WORKOUT: enter a workout name");
        const importedDate = parts[1] ?? "";
        if (!validMeasurementDate(importedDate)) {
          throw new Error("WORKOUT: use a valid calendar date in YYYY-MM-DD format.");
        }
        name = parts[0]?.trim() || "Imported workout";
        date = importedDate;
        currentExercise = null;
        currentCardio = null;
      } else if (command === "EXERCISE") {
        const rawName = value || "Exercise";
        const canonicalName = canonicalExerciseName(rawName, aliases) || rawName;
        currentExercise = {
          id: uid("exercise"),
          name: canonicalName,
          restSec: 120,
          notes: "",
          coachNotes: "",
          sets: [],
          updatedAt: new Date().toISOString(),
        };
        const exercise = currentExercise;
        exercises.push(exercise);
        blockOrder.push({ type: "exercise", id: exercise.id });
        currentCardio = null;
      } else if (command === "SET") {
        if (!currentExercise) {
          throw new Error("A SET line appeared before an EXERCISE line.");
        }
        const reps = parts[0] || "";
        const repTarget = parseRepTarget(reps);
        if (!repTarget) throw new Error("SET: enter a rep target with positive whole reps or an increasing range, such as 6 or 6-8. Per-side and timed targets such as 12/side or 30 sec also work.");
        const highRep = repTarget.high;
        if (highRep > 5000) throw new Error("SET: reps must not exceed 5000.");
        if (currentExercise.sets.length >= 100) throw new Error("EXERCISE: maximum supported sets is 100.");
        const setType = parseSetType(parts[3] ?? "");
        if (parts.length > 4 || !setType) throw new Error("SET: use reps|load|RPE or RIR|optional WARMUP, DROP or FAILURE. Put instructions on a NOTES line.");
        // "1,000 lb" and "42,5 kg" are one number each.
        const weightText = joinThousands(parts[1] || "").replace(/(\d),(\d{1,2})(?!\d)/, "$1.$2");
        const effort = parts[2] || "";
        const effortTarget = parseEffortTarget(effort);
        const addedBodyweight = /(?:body\s*weight|bw)\s*\+\s*\d/i.test(weightText);
        const lessBodyweight = /(?:body\s*weight|bw)\s*[-\u2212\u2013]\s*\d/i.test(weightText);
        const isBodyweight = !addedBodyweight && /^(?:body\s*weight|bw)$/i.test(weightText.trim());
        const loadMatch = isBodyweight || !weightText.trim() ? null : loadPattern.exec(weightText.trim());
        if (!isBodyweight && weightText.trim() && !loadMatch) {
          throw new Error(`SET: use Bodyweight or a load such as 175 lb, 80 kg, 40 lb each, Bodyweight + 45 lb, or 40 lb assisted.`);
        }
        const unit: Unit = loadMatch
          ? /^kg$/i.test(loadMatch[2]) ? "kg" : "lb"
          : defaultUnit;
        const numericWeight = loadMatch ? Number(loadMatch[1]) : null;
        if (numericWeight !== null && (!Number.isFinite(numericWeight) || numericWeight < 0 || numericWeight > 5000)) throw new Error("SET load must be between 0 and 5000 lb/kg.");
        const loadMeaning = loadMatch?.[3] ?? "";
        const assisted = /^(?:assist|help)/i.test(loadMeaning) || lessBodyweight || (!isBodyweight && !loadMeaning && !addedBodyweight && isAssistedName(currentExercise.name));
        if (loadMatch && (addedBodyweight && /^(?:assist|help)/i.test(loadMeaning) || lessBodyweight && loadMeaning && !/^(?:assist|help)/i.test(loadMeaning))) throw new Error("SET: a load is either added or assisted, not both. Use Bodyweight + 45 lb, or 40 lb assisted.");
        const weightMode = assisted
          ? "assisted"
          // "Bodyweight + 25 lb total" is 25 lb on top of your body.
          : /^(?:total|combined)$/i.test(loadMeaning) && !addedBodyweight
          ? "total"
          : /^(?:each|per hand|each hand)$/i.test(loadMeaning)
            ? "per_hand"
              : /^added$/i.test(loadMeaning) || addedBodyweight
              ? "added"
              : /dumbbell|\bdb\b/i.test(currentExercise.name)
                ? "per_hand"
                : /weighted (dip|pull|chin)/i.test(currentExercise.name)
                  ? "added"
                  : "total";
        const setLabel = `Line ${line.number} · ${currentExercise.name}, set ${currentExercise.sets.length + 1}`;
        if (loadMatch && dottedThousands.test(weightText)) warnings.push(`${setLabel}: ${weightText.trim()} is read as ${numericWeight} ${unit}. For a thousand or more, write it without the dot.`);
        if (numericWeight && loadMeaning && weightMode !== "assisted" && isAssistedName(currentExercise.name)) warnings.push(`${setLabel}: ${weightText.trim()} is read as weight you lift. If the machine helps you with it, write ${numericWeight} ${unit} assisted.`);
        if (loadMatch && !loadMeaning && !addedBodyweight && !lessBodyweight && !warnedLoadSemantics.has(currentExercise.id)) {
          warnedLoadSemantics.add(currentExercise.id);
          warnings.push(`Line ${line.number} · ${currentExercise.name}, set ${currentExercise.sets.length + 1}: loads without total/each/added/assisted (such as ${weightText}) are treated as ${weightMode === "per_hand" ? "per hand" : weightMode === "added" ? "added load" : weightMode === "assisted" ? "help (assisted)" : "total load"}. Make the meaning explicit if this is wrong.`);
        }
        currentExercise.sets.push(
          makeSet(unit, {
            plannedReps: reps,
            plannedWeight: numericWeight,
            loadType: isBodyweight || weightMode === "assisted" ? "bodyweight" : numericWeight === null ? "unrecorded" : "weighted",
            weightMode,
            ...effortTarget,
            ...setType,
          }),
        );
      } else if (command === "REST" && (currentExercise || currentCardio)) {
        const block = currentExercise ?? currentCardio!;
        const seconds = parseRestSeconds(value);
        if (seconds === null || !Number.isFinite(seconds)) throw new Error("REST: enter a finite rest target, such as 60, 2 min or 1:30; omit the line if unspecified.");
        if (seconds > 86400) throw new Error("REST: maximum supported rest is 86400 seconds (24 hours).");
        if (blockRest.has(block.id) && blockRest.get(block.id) !== seconds) throw new Error("REST: conflicting values in one block. This format stores one rest target per exercise/activity, not per set or effort. Use one REST line; explain any exceptions in NOTES.");
        if (!blockRest.has(block.id) && seconds > 0 && seconds < 10 && /^\d+(?:\.\d+)?$/.test(value.trim())) warnings.push(`Line ${line.number} · ${block.name}: rest is read as ${seconds} seconds. For minutes, write ${seconds} min.`);
        blockRest.set(block.id, seconds);
        if (currentExercise) currentExercise.restSec = seconds;
        else currentCardio!.effortRestSec = seconds;
      } else if (command === "EFFORT" && currentCardio) {
        const distance = parts[0] ? /^(\d+(?:\.\d+)?)\s*m$/i.exec(parts[0]) : null;
        const load = parts[1] ? ruckLoadPattern.exec(parts[1]) : null;
        const seconds = parts[2] ? /^(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)$/i.exec(parts[2]) : null;
        const level = parts[3] ? /^(?:level|lvl)\s*(\d+(?:\.\d+)?)$/i.exec(parts[3]) : null;
        if ((parts[0] && !distance) || (parts[1] && !load) || (parts[2] && !seconds) || (parts[3] && !level) || parts.length > 4 || (!distance && !load && !seconds && !level)) {
          throw new Error("EFFORT: use metres, load with lb/kg, and optional seconds, such as EFFORT|20 m|90 lb|10 sec. Leave unused columns blank.");
        }
        const distNum = distance ? Number(distance[1]) : null;
        if (distNum !== null && distNum > 1000000) throw new Error("EFFORT: maximum supported distance is 1000000 m.");
        const loadNum = load ? Number(load[1]) : null;
        if (loadNum !== null && loadNum > 5000) throw new Error("EFFORT: maximum supported load is 5000 lb/kg.");
        const secNum = seconds ? Number(seconds[1]) : null;
        if (secNum !== null && secNum > 604800) throw new Error("EFFORT: maximum supported duration is 604800 seconds (7 days).");
        const levelNum = level ? Number(level[1]) : null;
        if (levelNum !== null && levelNum > 100) throw new Error("EFFORT: maximum supported level is 100.");
        const unit = load ? /^kg$/i.test(load[2]) ? "kg" : "lb" : null;
        if (unit && currentCardio.efforts?.some(e => e.plannedLoad !== null) && currentCardio.effortLoadUnit !== unit) {
          throw new Error("EFFORT: use the same load unit for every effort in an activity.");
        }
        if (unit) currentCardio.effortLoadUnit = unit;
        currentCardio.loggingStyle = "efforts";
        currentCardio.efforts = [...(currentCardio.efforts ?? []), {
          id: uid("effort"), plannedDistanceM: distNum,
          actualDistanceM: null, plannedLoad: loadNum,
          actualLoad: null, plannedDurationSec: secNum,
          actualDurationSec: null, ...(levelNum !== null ? { plannedLevel: levelNum } : {}), completed: false,
        }];
      } else if (command === "CARDIO") {
        currentCardio = { ...makeCardio(normalizeType(value), value || "Cardio"), effortLoadUnit: defaultUnit };
        inferredActivities.push({ activity: currentCardio, line: line.number, explicit: false });
        cardio.push(currentCardio);
        blockOrder.push({ type: "activity", id: currentCardio.id });
        currentExercise = null;
      } else if (command === "MOBILITY") {
        currentCardio = { ...makeCardio("mobility", value || "Mobility"), effortLoadUnit: defaultUnit };
        cardio.push(currentCardio);
        blockOrder.push({ type: "activity", id: currentCardio.id });
        currentExercise = null;
      } else if (command === "TYPE" && currentCardio) {
        const type = value.toLowerCase().replace(/[ -]/g, "_");
        const allowed = ["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"];
        if (!allowed.includes(type)) throw new Error("TYPE: choose a supported activity such as run, water_polo, circuit, or ruck");
        if (currentCardio.ruckLoad !== null && type !== "ruck") throw new Error("TYPE conflicts with RUCKLOAD; use ruck");
        currentCardio.activityType = type as CardioEntry["activityType"];
        const inferred = inferredActivities.find(item => item.activity === currentCardio);
        if (inferred) inferred.explicit = true;
        if (!(currentCardio.efforts?.length)) {
      currentCardio.loggingStyle = makeCardio(currentCardio.activityType).loggingStyle;
    }
      } else if (command === "DURATION" && currentCardio) {
        currentCardio.plannedDurationMin = parseNonNegativeNumber(bareNumber(value, /^(\d+(?:\.\d+)?) ?(?:min|mins|minutes?)\.?$/i), "DURATION", 10080);
        if (/^[\d.]+$/.test(value.trim())) bareTotals.push({ activity: currentCardio, line: line.number, what: "time" });
      } else if (command === "DISTANCE" && currentCardio) {
        const metres = /^(\d+(?:\.\d+)?)\s*m(?:et(?:er|re)s?)?$/i.exec(value.trim());
        currentCardio.plannedDistanceKm = metres ? parseNonNegativeNumber(String(Number(metres[1]) / 1000), "DISTANCE", 1000) : parseNonNegativeNumber(bareNumber(value, /^(\d+(?:\.\d+)?) ?(?:km|kilomet(?:er|re)s?)$/i), "DISTANCE", 1000);
        if (/^[\d.]+$/.test(value.trim())) bareTotals.push({ activity: currentCardio, line: line.number, what: "distance" });
      } else if (command === "RUCKLOAD" && currentCardio) {
        if (currentCardio.activityType !== "ruck" && currentCardio.activityType !== "other") throw new Error("RUCKLOAD is only valid for a ruck activity");
        const load = value ? ruckLoadPattern.exec(value) : null;
        if (value && !load) throw new Error("RUCKLOAD: use a non-negative number with lb or kg, such as 45 lb.");
        const ruckLoadNum = load ? Number(load[1]) : null;
        if (ruckLoadNum !== null && ruckLoadNum > 5000) throw new Error("RUCKLOAD: maximum supported load is 5000 lb/kg.");
        currentCardio.ruckLoad = ruckLoadNum;
        currentCardio.ruckLoadUnit = load ? /^kg$/i.test(load[2]) ? "kg" : "lb" : defaultUnit;
        currentCardio.activityType = "ruck";
      } else if (command === "HR" && currentCardio) {
        const target = parseNonNegativeNumber(value, "HR", 300);
        if (target !== null) appendCoachNote(currentCardio, `Target average HR: ${target} bpm.`);
      } else if (command === "ELEVATION" && currentCardio) {
        const target = parseNonNegativeNumber(value, "ELEVATION", 100000);
        if (target !== null) appendCoachNote(currentCardio, `Target total ascent: ${target} m.`);
      } else if (command === "PACE" && currentCardio) {
        if (value) appendCoachNote(currentCardio, `Target pace: ${value}.`);
      } else if (command === "INTENSITY" && currentCardio) {
        currentCardio.intensity = value;
      } else if (command === "INTERVALS" && currentCardio) {
        currentCardio.intervals = value;
        if (currentCardio.activityType === "mobility" && currentCardio.mobilityMoves.length === 0) {
          currentCardio.mobilityMoves = value.split(";").map(parseMobilityMove).filter((move) => move.name);
          if (currentCardio.mobilityMoves.length > 0) inferredMovesFromIntervals.add(currentCardio);
        }
      } else if (command === "MOVE" && currentCardio) {
        if (inferredMovesFromIntervals.has(currentCardio)) {
          currentCardio.mobilityMoves = [];
          inferredMovesFromIntervals.delete(currentCardio);
        }
        const inferred = inferredActivities.find(item => item.activity === currentCardio);
        if (!inferred?.explicit && currentCardio.activityType === "other") {
          currentCardio.activityType = "mobility";
          currentCardio.loggingStyle = "routine";
        } else if (inferred?.explicit && currentCardio.activityType !== "mobility") {
          warnings.push(`Line ${line.number}: MOVE added to ${currentCardio.activityType} activity "${currentCardio.name}".`);
        }
        currentCardio.mobilityMoves.push({
          id: uid("move"),
          name: parts[0] || "Movement",
          prescription: parts.slice(1).join("|").trim(),
        });
      } else if (command === "NOTES") {
        if (!currentExercise && !currentCardio && value) {
          workoutCoachNotes = [workoutCoachNotes, value].filter(Boolean).join(" ");
        }
        if (currentExercise) appendCoachNote(currentExercise, value);
        if (currentCardio) appendCoachNote(currentCardio, value);
      } else if (command) {
        if (["REST", "EFFORT", "TYPE", "DURATION", "DISTANCE", "RUCKLOAD", "HR", "ELEVATION", "PACE", "INTENSITY", "INTERVALS", "MOVE"].includes(command)) throw new Error(`${command}: this field is outside the block it belongs to.`);
        warnings.push(`Line ${line.number}: unsupported field ${command} was ignored. Check that no workout instructions were lost.`);
      }
    } catch (error) {
      const context = currentExercise ? `${currentExercise.name}${command === "SET" ? `, set ${currentExercise.sets.length + 1}` : ""}` : currentCardio?.name;
      throw new Error(`Line ${line.number}${context ? ` · ${context}` : ""}: ${error instanceof Error ? error.message : "This line could not be read."}`);
    }
  }

  for (const exercise of exercises) {
    if (!exercise.sets.length) {
      throw new Error(`${exercise.name} has no SET lines.`);
    }
  }
  for (const { activity, line, explicit } of inferredActivities) {
    if (!explicit) warnings.push(`Line ${line} · ${activity.name}: TYPE was omitted; activity type inferred as ${activity.activityType}. Check the preview or add TYPE explicitly (especially for run/walk or football).`);
  }

  for (const { activity, line, what } of bareTotals) {
    const km = activity.plannedDistanceKm ?? 0, minutes = activity.plannedDurationMin ?? 0;
    if (what === "distance" && km > (LONGEST_KM[activity.activityType] ?? 250)) warnings.push(`Line ${line} · ${activity.name}: the distance is read as ${km} km. For metres, write ${km} m.`);
    if (what === "time" && minutes > LONGEST_MIN) warnings.push(`Line ${line} · ${activity.name}: the time is read as ${minutes} minutes. For seconds, write ${Number((minutes / 60).toFixed(2))} min.`);
  }

  if (!exercises.length && !cardio.length) {
    throw new Error("The FITLOG block did not contain an exercise or activity.");
  }

  const workout: WorkoutSession = {
    id: uid("workout"),
    name,
    date,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    createdAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    status: "planned",
    exercises,
    cardio,
    blockOrder,
    notes: "",
    ...(workoutCoachNotes ? { coachNotes: workoutCoachNotes } : {}),
    sessionRpe: "",
    source: "fitlog",
    importWarnings: warnings,
    importFingerprint: fitlogFingerprint(cleanedSource),
  };

  if (exercises.length + cardio.length > 100 || exercises.some((e) => e.sets.length > 100) || cardio.some((a) => (a.efforts?.length ?? 0) > 100)) throw new Error("This plan is too large. Import at most 100 blocks and 100 sets or efforts per block.");
  parsedWorkoutSchema.parse(workout);
  validateSyncedState({ ...defaultState(), workouts: [workout] });
  return workout;
};

function parseSegmentDuration(value: string, line: number): number | null {
  const text = value.trim();
  if (!text) return null;
  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  if (clock) { const seconds = Number(clock[1]) * 60 + Number(clock[2]); if (seconds > 86400) throw new Error(`Line ${line}: SEGMENT duration must be between 0 and 24 hours.`); return seconds; }
  const amount = /^(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|min|mins|minutes?)$/i.exec(text);
  if (!amount) throw new Error(`Line ${line}: SEGMENT duration requires seconds, minutes or M:SS (for example 30 sec or 4:30); bare numbers are not accepted.`);
  const number = Number(amount[1]);
    const seconds = /^(s|sec)/i.test(amount[2]) ? number : number * 60;
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400) throw new Error(`Line ${line}: SEGMENT duration must be between 0 and 24 hours.`);
  return seconds;
}

function parseSegmentDistance(value: string, line: number): number | null {
  const text = value.trim();
  if (!text) return null;
  const amount = /^(\d+(?:\.\d+)?)\s*(m|km)$/i.exec(text);
  if (!amount) throw new Error(`Line ${line}: SEGMENT distance requires m or km (for example 800 m or 1.2 km); bare numbers are not accepted.`);
  const distance = Number(amount[1]) * (/^km$/i.test(amount[2]) ? 1000 : 1);
  if (!Number.isFinite(distance) || distance < 0 || distance > 1_000_000) throw new Error(`Line ${line}: SEGMENT distance must be between 0 and 1,000,000 m.`);
  return distance;
}

type FitlogV2Activity = { mode: "summary" | "segments" | null; modeLine: number; line: number; explicitType: boolean; effortCount: number; segments: ActivitySegment[]; /** TYPE|crossfit, or a WOD line under any activity. */ crossfit: boolean; wod: string[]; wodLines: number[]; typeLine?: number };
type RepeatPattern = { count: number; line: number; pattern: ActivitySegment[] };

const isCrossfitType = (type: string) => ["crossfit", "cross_fit", "wod", "metcon"].includes(type);

/** Shared segmented parser: v3 extends v2 (labels + post-session rejections), it does not copy it. */
function parseFitlogSegmented(source: string, defaultUnit: Unit, aliases: Record<string, string>, version: 2 | 3): WorkoutSession {
  const cleaned = normalizedFitlogText(source);
  const versions = [...cleaned.matchAll(/^[^\S\n]*\[FITLOG:([^\]]+)\]/gmi)].map(match => match[1]);
  const envelope = new RegExp(`(?:^|\\n|\\[\\/FITLOG\\])[^\\S\\n]*\\[FITLOG:${version}\\]([\\s\\S]*?)\\[\\/FITLOG\\]`, "gi");
  const blocks = [...cleaned.matchAll(envelope)];
  if (versions.length !== 1 || versions[0] !== String(version) || blocks.length !== 1) throw new Error(`Paste exactly one complete FITLOG version ${version} workout at a time.`);
  const openingCount = cleaned.match(new RegExp(`^[^\\S\\n]*\\[FITLOG:${version}\\]`, "gmi"))?.length ?? 0;
  if (openingCount !== 1) throw new Error(`Paste exactly one complete FITLOG version ${version} workout at a time.`);
  const block = blocks[0];
  const tagOffset = block[0].search(new RegExp(`\\[FITLOG:${version}\\]`, "i"));
  const tagStart = block.index! + tagOffset;
  const bodyStart = tagStart + `[FITLOG:${version}]`.length;
  const firstLine = cleaned.slice(0, bodyStart).split(/\r?\n/).length;
  const rawLines = block[1].split(/\r?\n/).map((text, index) => ({ raw: text, text: text.trim(), number: firstLine + index }));
  const specs: FitlogV2Activity[] = [];
  const segmentWarnings: string[] = [];
  let current: FitlogV2Activity | null = null;
  let repeat: RepeatPattern | null = null;
  let exerciseIndex = -1;
  let inExercise = false;
  const exerciseSupersets = new Map<number, string>();
  const expansionLimit = 100;

  for (const line of rawLines) {
    if (!line.text) continue;
    const fields = line.text.split("|").map(field => field.trim());
    const command = fields[0]?.toUpperCase();
    if (repeat && command !== "SEGMENT" && command !== "ENDREPEAT" && command !== "REPEAT") throw new Error(`Line ${line.number}: REPEAT may contain only SEGMENT lines before ENDREPEAT.`);
    if (command === "WORKOUT") { current = null; inExercise = false; }
    if (command === "EXERCISE") {
      current = null;
      inExercise = true;
      exerciseIndex += 1;
    }
    if (command === "CARDIO" || command === "MOBILITY") {
      inExercise = false;
      current = { mode: null, modeLine: line.number, line: line.number, explicitType: false, effortCount: 0, segments: [], crossfit: false, wod: [], wodLines: [] };
      specs.push(current);
    } else if (command === "SUPERSET") {
      if (version !== 3) throw new Error(`Line ${line.number}: SUPERSET is supported in FITLOG version 3.`);
      if (!inExercise || exerciseIndex < 0) throw new Error(`Line ${line.number}: SUPERSET must follow an EXERCISE line.`);
      if (fields.length !== 2 || !fields[1]) throw new Error(`Line ${line.number}: SUPERSET expects a group label such as SUPERSET|A.`);
      if (exerciseSupersets.has(exerciseIndex)) throw new Error(`Line ${line.number}: each EXERCISE may have only one SUPERSET line.`);
      exerciseSupersets.set(exerciseIndex, fields[1].toLowerCase());
    } else if (command === "EFFORT" && current) {
      if (current.mode === "segments") throw new Error(`Line ${line.number}: EFFORT lines cannot be combined with MODE|segments; use MODE|summary or omit MODE.`);
      current.effortCount += 1;
    } else if (command === "TYPE" && current) {
      const type = (fields[1] ?? "").toLowerCase().replace(/[ -]/g, "_");
      current.typeLine = line.number;
      if (isCrossfitType(type)) { current.crossfit = true; current.explicitType = true; continue; }
      if (!["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"].includes(type)) throw new Error(`Line ${line.number}: TYPE: choose a supported activity such as run, water_polo, circuit, or ruck`);
      current.explicitType = true;
    } else if (command === "WOD") {
      if (!current) throw new Error(`Line ${line.number}: WOD must follow a CARDIO line.`);
      current.crossfit = true;
      current.wod.push(fields.slice(1).join(" ").trim());
      current.wodLines.push(line.number);
    } else if (command === "MOVE" && current?.crossfit) {
      // MOVE|pull-ups|5 reads the same as "5 pull-ups" in the WOD line.
      current.wod.push([...fields.slice(2), fields[1] ?? ""].filter(Boolean).join(" "));
      current.wodLines.push(line.number);
    } else if (command === "MODE") {
      if (!current) throw new Error(`Line ${line.number}: MODE must follow a CARDIO or MOBILITY line.`);
      const modeWord = (fields[1] ?? "").toLowerCase();
      if (modeWord !== "summary" && modeWord !== "segments") throw new Error(`Line ${line.number}: MODE must be summary or segments.`);
      if (current.mode !== null) throw new Error(`Line ${line.number}: each activity may have only one MODE line.`);
      const extras = fields.slice(2).filter(Boolean).join(", ");
      if (extras) {
        segmentWarnings.push(modeWord === "summary"
          ? `Line ${line.number}: MODE|summary had extra values (${extras}) that were ignored — put them on DURATION and DISTANCE lines instead (bare numbers: minutes and kilometres).`
          : `Line ${line.number}: MODE|segments had extra values (${extras}) that were ignored — the MODE line takes only the mode word; each SEGMENT line carries its own duration and distance.`);
      }
      current.mode = modeWord;
      current.modeLine = line.number;
    } else if (command === "SEGMENT") {
      if (!current) throw new Error(`Line ${line.number}: SEGMENT must appear inside an activity block.`);
      if (version === 2 && fields.length !== 4) throw new Error(`Line ${line.number}: SEGMENT expects kind|duration|distance; keep blank fields and separators.`);
      if (version === 3 && (fields.length < 4 || fields.length > 5)) throw new Error(`Line ${line.number}: SEGMENT expects kind|duration|distance|optional label; labels cannot contain | or newlines. Keep blank fields and separators.`);
      const kind = fields[1]?.toLowerCase();
      if (!(["run", "walk", "rest", "other"] as const).includes(kind as ActivitySegment["kind"])) throw new Error(`Line ${line.number}: SEGMENT kind must be run, walk, rest or other.`);
      const label = version === 3 ? (fields[4]?.trim() || undefined) : undefined;
      const plannedDurationSec = parseSegmentDuration(decimalPoint(fields[2] ?? ""), line.number);
      const plannedDistanceM = parseSegmentDistance(decimalPoint(fields[3] ?? ""), line.number);
      if (kind === "rest" && plannedDistanceM !== null) {
        throw new Error(`Line ${line.number}: rest segments cannot have a distance.`);
      }
      if (kind === "other" && plannedDurationSec === null && plannedDistanceM === null && !label) {
        throw new Error(`Line ${line.number}: blank SEGMENT|other||| must include a duration, distance, or label.`);
      }
      const segment: ActivitySegment = {
        id: uid("segment"), kind: kind as ActivitySegment["kind"],
        plannedDurationSec, actualDurationSec: null,
        plannedDistanceM, actualDistanceM: null,
        status: "unknown",
        ...(label ? { label } : {}),
      };
      if (repeat) repeat.pattern.push(segment);
      else current.segments.push(segment);
      if (specs.reduce((sum, spec) => sum + spec.segments.length, 0) + (repeat ? repeat.pattern.length * repeat.count : 0) > expansionLimit) throw new Error(`Line ${line.number}: expanded workouts are limited to ${expansionLimit} segments.`);
    } else if (command === "REPEAT") {
      if (repeat) throw new Error(`Line ${line.number}: repeat blocks cannot be nested.`);
      if (!current || current.mode === "summary") throw new Error(`Line ${line.number}: REPEAT requires an activity with MODE|segments.`);
      if (fields.length !== 2 || !/^\d+$/.test(fields[1] ?? "")) throw new Error(`Line ${line.number}: REPEAT count must be a bare whole number from 2 to 50.`);
      const count = Number(fields[1]);
      if (count < 2 || count > 50) throw new Error(`Line ${line.number}: REPEAT count must be from 2 to 50.`);
      repeat = { count, line: line.number, pattern: [] };
    } else if (command === "ENDREPEAT") {
      if (fields.length !== 1 || !repeat || !current) throw new Error(`Line ${line.number}: ENDREPEAT has no matching REPEAT.`);
      if (!repeat.pattern.length) throw new Error(`Line ${repeat.line}: REPEAT needs at least one SEGMENT line.`);
      if (repeat.pattern.length * repeat.count + specs.reduce((sum, spec) => sum + spec.segments.length, 0) > expansionLimit) throw new Error(`Line ${repeat.line}: expanded workouts are limited to ${expansionLimit} segments.`);
      const groupId = uid("segment-group");
      for (let iteration = 1; iteration <= repeat.count; iteration += 1) {
        current.segments.push(...repeat.pattern.map(segment => ({ ...segment, id: uid("segment"), groupId, iteration })));
      }
      repeat = null;
    }
  }
  if (repeat) throw new Error(`Line ${repeat.line}: REPEAT is missing ENDREPEAT.`);
  const wods = specs.map((spec) => {
    if (!spec.crossfit) return null;
    if (spec.segments.length || spec.mode === "segments" || spec.effortCount) throw new Error(`Line ${spec.line}: CrossFit uses one WOD line, not SEGMENT or EFFORT lines.`);
    if (!spec.wod.length) throw new Error(`Line ${spec.line}: TYPE|crossfit needs one WOD line with the format and the moves.`);
    const wod = parseWod(spec.wod.join("\n"));
    if (!wod) throw new Error(`Line ${spec.wodLines[0]}: WOD: write the format, a colon, then the moves.`);
    return wod;
  });
  for (const spec of specs) {
    if (spec.mode === null && spec.effortCount === 0 && !spec.crossfit) throw new Error(`Line ${spec.modeLine}: every activity in FITLOG version ${version} needs MODE|summary or MODE|segments.`);
    if (spec.mode === "summary" && spec.segments.length) throw new Error(`Line ${spec.modeLine}: MODE|summary cannot contain SEGMENT lines.`);
    if (spec.mode === "segments" && !spec.segments.length) throw new Error(`Line ${spec.modeLine}: MODE|segments requires at least one SEGMENT line.`);
    const kinds = new Set(spec.segments.map(segment => segment.kind));
    if (kinds.has("run") && kinds.has("walk") && !spec.explicitType) throw new Error(`Line ${spec.line}: mixed run/walk sessions require an explicit TYPE line, normally TYPE|run.`);
  }

  const typeLines = new Set(specs.flatMap((spec) => spec.crossfit ? [spec.typeLine ?? spec.wodLines[0]!] : []));
  const wodLines = new Set(specs.flatMap((spec) => spec.wodLines));
  const v1Body = rawLines.map(line => typeLines.has(line.number) ? "TYPE|circuit" : wodLines.has(line.number) ? "" : /^(?:(?:MODE|SEGMENT|REPEAT|SUPERSET)\s*\||ENDREPEAT$)/i.test(line.text) ? "" : line.raw).join("\n");
  const v1Source = `${cleaned.slice(0, tagStart)}[FITLOG:1]${v1Body}[/FITLOG]`;
  const workout = parseFitlogV1(v1Source, defaultUnit, aliases);
  workout.importFingerprint = fitlogFingerprint(cleaned);
  if (segmentWarnings.length) workout.importWarnings = [...(workout.importWarnings ?? []), ...segmentWarnings];
  if (exerciseSupersets.size) {
    const counts = new Map<string, number>();
    const used = [...exerciseSupersets.values()];
    // Coaches write one pair as A1 and A2. A label used twice is a pair of its own.
    exerciseSupersets.forEach((group, index) => { if (used.filter((other) => other === group).length < 2) exerciseSupersets.set(index, group.replace(/^([a-z]+)\d+$/, "$1")); });
    // SUPERSET|Barbell Curl under Barbell Row names the partner. Joined only when the names match.
    const plainName = (name: string) => name.replace(NAME_LABEL, "").trim().toLowerCase();
    const alone = new Map([...exerciseSupersets].filter(([, group]) => [...exerciseSupersets.values()].filter((other) => other === group).length < 2));
    const partnerOf = (index: number) => { const named = alone.get(index); return named === undefined ? -1 : workout.exercises.findIndex((exercise, at) => at !== index && plainName(exercise.name) === plainName(named)); };
    for (const index of alone.keys()) {
      const partner = partnerOf(index), back = exerciseSupersets.get(partner);
      // The partner has a superset of its own already.
      if (partner < 0 || (back !== undefined && !back.startsWith("pair:") && partnerOf(partner) < 0)) continue;
      const pair = `pair:${index}`, joined = [exerciseSupersets.get(index), back].filter((group) => group?.startsWith("pair:"));
      exerciseSupersets.set(index, pair); exerciseSupersets.set(partner, pair);
      exerciseSupersets.forEach((group, at) => { if (joined.includes(group)) exerciseSupersets.set(at, pair); });
    }
    exerciseSupersets.forEach((group) => counts.set(group, (counts.get(group) ?? 0) + 1));
    exerciseSupersets.forEach((group, index) => {
      const name = workout.exercises[index]?.name;
      if (name && (counts.get(group) ?? 0) < 2) workout.importWarnings = [...(workout.importWarnings ?? []), `${name} is not in a superset. The plan pairs it with “${group.length < 3 ? group.toUpperCase() : group}”, but no other exercise has that.`];
    });
    const supersetIdForGroup = new Map<string, string>();
    counts.forEach((count, group) => { if (count >= 2) supersetIdForGroup.set(group, uid("superset")); });
    workout.exercises = workout.exercises.map((exercise, index) => {
      const group = exerciseSupersets.get(index);
      const supersetId = group ? supersetIdForGroup.get(group) : undefined;
      return supersetId ? { ...exercise, supersetId } : exercise;
    });
  }
  if (workout.cardio.length !== specs.length) throw new Error(`FITLOG version ${version} activity modes do not match its CARDIO and MOBILITY blocks.`);
  workout.cardio = workout.cardio.map((activity, index) => specs[index]?.mode === "segments" ? { ...activity, segments: specs[index].segments } : activity);
  workout.cardio = workout.cardio.map((activity, index) => {
    const wod = wods[index];
    if (!wod) return activity;
    const { intervals, plannedDurationMin } = makeCrossfit(wod);
    return { ...activity, name: isCrossfit({ ...activity, activityType: "circuit" }) ? activity.name : `CrossFit: ${activity.name}`, activityType: "circuit" as const, loggingStyle: "routine" as const, intervals, plannedDurationMin: plannedDurationMin ?? activity.plannedDurationMin };
  });
  if (workout.cardio.some(activity => (activity.efforts?.length ?? 0) > 0 && (activity.segments?.length ?? 0) > 0)) {
    throw new Error("EFFORT lines cannot be combined with SEGMENT lines in one activity.");
  }
  if (workout.cardio.some(activity => activity.activityType === "yoga" && (activity.segments?.length ?? 0) > 0)) throw new Error("Yoga is recorded after the session: use MODE|summary with DURATION and NOTES, not SEGMENT lines.");
  if (version === 3) {
    for (const [type, display] of [["grappling", "Grappling"], ["soccer", "Soccer"], ["water_polo", "Water polo"], ["force", "Force"]] as const) {
      if (workout.cardio.some(activity => activity.activityType === type && (activity.segments?.length ?? 0) > 0)) throw new Error(`${display} is recorded after the session: use MODE|summary with DURATION and NOTES, not SEGMENT lines.`);
    }
    if (workout.cardio.some(activity => activity.activityType === "mobility" && (activity.segments?.length ?? 0) > 0)) throw new Error("Mobility uses MOVE lines, not SEGMENT lines: use MOVE|name|prescription with MODE|summary.");
  }
  if (workout.cardio.reduce((sum, activity) => sum + (activity.segments?.length ?? 0), 0) > expansionLimit) throw new Error(`Expanded workouts are limited to ${expansionLimit} segments.`);
  validateSyncedState({ ...defaultState(), workouts: [workout] });
  return workout;
}

function parseFitlogV2(source: string, defaultUnit: Unit, aliases: Record<string, string>): WorkoutSession {
  return parseFitlogSegmented(source, defaultUnit, aliases, 2);
}

function parseFitlogV3(source: string, defaultUnit: Unit, aliases: Record<string, string>): WorkoutSession {
  return parseFitlogSegmented(source, defaultUnit, aliases, 3);
}

const cleanFitlogText = (value: string) => value
  .replace(/\|/g, ",")
  .replace(/\r?\n+/g, " ")
  // A tag inside a note would end or restart the block on re-import.
  .replace(/\[(\/?FITLOG(?::[^\]]*)?)\]/gi, "($1)")
  .trim();

const formatFitlogSegmentDuration = (seconds: number | null) => {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "";
  const rounded = Math.round(seconds * 100) / 100;
  return rounded > 0 && rounded % 60 === 0 ? `${rounded / 60} min` : `${rounded} sec`;
};

const formatFitlogSegmentDistance = (metres: number | null) => {
  if (metres === null || !Number.isFinite(metres) || metres < 0) return "";
  const rounded = Math.round(metres * 100) / 100;
  return rounded >= 1000 && rounded % 1000 === 0 ? `${rounded / 1000} km` : `${rounded} m`;
};

const formatFitlogSegmentLine = (segment: ActivitySegment, preferActuals = false) => {
  // "Completed" means done as planned; a changed interval keeps only what was measured.
  const asPlanned = segment.status !== "modified";
  const dur = preferActuals ? (segment.actualDurationSec ?? (asPlanned ? segment.plannedDurationSec : null) ?? null) : (segment.plannedDurationSec ?? segment.actualDurationSec ?? null);
  const dist = preferActuals ? (segment.actualDistanceM ?? (asPlanned ? segment.plannedDistanceM : null) ?? null) : (segment.plannedDistanceM ?? segment.actualDistanceM ?? null);
  const durText = formatFitlogSegmentDuration(dur);
  const distText = segment.kind === "rest" ? "" : formatFitlogSegmentDistance(dist);
  let labelText = cleanFitlogText(segment.label ?? "");
  if (segment.kind === "other" && !durText && !distText && !labelText) labelText = "Interval";
  return `SEGMENT|${segment.kind}|${durText}|${distText}|${labelText}`;
};

const fitlogReps = (set: TrainingSet, preferActuals: boolean) => {
  const planned = set.plannedReps.replace(/[\u2013\u2014]/g, "-").trim();
  const actual = set.actualReps.replace(/[\u2013\u2014]/g, "-").trim();
  // A recorded result that FITLOG cannot hold must not be replaced by the plan.
  const reps = preferActuals
    ? validRepTarget(actual) ? performedReps({ ...set, actualReps: actual }) : ""
    : [planned, actual].find(validRepTarget) ?? "";
  return (parseRepTarget(reps)?.high ?? 0) > 5000 ? "" : reps;
};

/** Null when the load is outside what FITLOG accepts. */
const fitlogWeight = (set: TrainingSet, preferActuals: boolean): { value: number | null } | null => {
  const weight = preferActuals ? set.actualWeight : (set.plannedWeight ?? set.actualWeight);
  if (weight === null) return { value: null };
  // A load too small for three decimals would be copied as 0, which is a different result.
  return weight === 0 || (weight >= 0.001 && weight <= 5000) ? { value: Number(weight.toFixed(3)) } : null;
};

const canCopySet = (set: TrainingSet, preferActuals: boolean) =>
  !set.skipped && (!preferActuals || set.completed) && Boolean(fitlogReps(set, preferActuals)) && fitlogWeight(set, preferActuals) !== null;

const isEffort = (text: string) => { try { parseEffortTarget(text); return true; } catch { return false; } };

/** A completed copy carries logged effort only; a target is not a result. One effort fits on a line, so the rest is reported. */
const fitlogEffort = (set: TrainingSet, preferActuals: boolean): { copied: string; left: string[] } => {
  const rpe = preferActuals ? set.rpe.trim() : (set.plannedRpe.trim() || set.rpe.trim());
  const rir = preferActuals ? set.rir.trim() : (set.plannedRir.trim() || set.rir.trim());
  const written = [rpe && `RPE ${rpe}`, rir && `RIR ${rir}`].filter(Boolean);
  const copied = written.find(isEffort) ?? "";
  return { copied, left: written.filter((text) => text !== copied) };
};

const OLD_SCORE = /\s*Score: (?:\d+ (?:rounds?|reps?)(?: \+ )?)+\./g;

/** A completed workout copies only what was done; a plan copies everything not skipped. */
const performedForFitlog = (activity: CardioEntry): CardioEntry | null => {
  if (!hasCompletedActivityWork(activity)) return null;
  const segments = activity.segments?.filter((segment) => segment.status === "completed" || segment.status === "modified");
  const efforts = activity.efforts?.filter((effort) => effort.completed);
  const partial = (segments?.length ?? 0) < (activity.segments?.length ?? 0)
    || (efforts?.length ?? 0) < (activity.efforts?.length ?? 0)
    || !activity.completed;
  const duration = performedDuration(activity), distance = performedDistance(activity);
  // The plan stands in only for an activity done as planned; next to a real number it would read as a result.
  const planStands = !partial && duration === null && distance === null;
  return {
    ...activity,
    ...(segments ? { segments } : {}),
    ...(efforts ? { efforts } : {}),
    actualDurationMin: planStands ? activity.plannedDurationMin : duration,
    actualDistanceKm: planStands ? activity.plannedDistanceKm : distance,
    ...(planStands ? {} : { plannedDurationMin: null, plannedDistanceKm: null }),
  };
};

const NOT_SEGMENTED = new Set<CardioEntry["activityType"]>(["yoga", "grappling", "soccer", "water_polo", "force", "mobility"]);

/** Personal details that FITLOG leaves out by design. */
export function fitlogKeepsPrivate(workout: WorkoutSession): boolean {
  return Boolean(workout.notes.trim() || workout.sessionRpe.trim())
    || workout.exercises.some((exercise) => exercise.notes.trim() || exercise.sets.some((set) => set.notes.trim()))
    || workout.cardio.some((activity) => activity.notes.trim() || activity.effort.trim());
}

/** What was measured. In a FITLOG a heart rate, climb or pace is a target, so a result is never written there. */
export function fitlogKeepsMeasured(workout: WorkoutSession): string[] {
  if (workout.status === "planned") return [];
  const some = (test: (activity: CardioEntry) => boolean) => workout.cardio.some((activity) => !activity.skipped && test(activity));
  return [some((a) => a.averageHr !== null) && "heart rate", some((a) => a.elevationM !== null) && "climb", some((a) => Boolean(a.pace.trim()) || a.speedKmh != null) && "pace", some((a) => Boolean(a.roundMinutes)) && "round length"].filter((item): item is string => Boolean(item));
}

/** Everything the copied block cannot carry, in words the athlete can act on. */
export function fitlogOmissions(workout: WorkoutSession): string[] {
  if (workout.status !== "completed" && workout.status !== "planned" && workout.status !== "active") return [];
  const preferActuals = workout.status === "completed";
  const swapped = preferActuals ? swappedOriginalExerciseMap(workout) : new Map<string, string>();
  const omitted: string[] = [];
  for (const exercise of workout.exercises) {
    if (!exercise.sets.length) omitted.push(`${exercise.name} (no sets)`);
    exercise.sets.forEach((set, index) => {
      if (set.skipped || (preferActuals && !set.completed)) {
        // Sets left behind by a swap were done under the new exercise.
        if (!swapped.has(exercise.id)) omitted.push(`${exercise.name}, set ${index + 1} (${preferActuals ? "not done" : "skipped"})`);
      } else if (fitlogWeight(set, preferActuals) === null) {
        omitted.push(`${exercise.name}, set ${index + 1} (load out of range)`);
      } else if (!fitlogReps(set, preferActuals)) {
        const text = (set.actualReps.trim() || set.plannedReps.trim());
        omitted.push(`${exercise.name}, set ${index + 1} (${text ? `reps “${text}”` : "no reps"})`);
      } else if (isHelpUnknown(set, preferActuals ? set.actualWeight : set.plannedWeight)) {
        omitted.push(`${exercise.name}, set ${index + 1} (help used, but not how much)`);
      } else {
        const { left } = fitlogEffort(set, preferActuals);
        if (left.length) omitted.push(`${exercise.name}, set ${index + 1} (${left.join(", ")})`);
      }
    });
  }
  for (const activity of workout.cardio) {
    const parts = activity.segments?.length ?? 0, moves = activity.mobilityMoves.length;
    if (activity.skipped) { if (!preferActuals) omitted.push(`${activity.name} (skipped)`); continue; }
    if (preferActuals && !performedForFitlog(activity)) continue;
    if (parts && (activity.efforts?.length || NOT_SEGMENTED.has(activity.activityType))) omitted.push(`${activity.name}, its ${parts} ${parts === 1 ? "part" : "parts"}`);
    if (moves && activity.efforts?.length) omitted.push(`${activity.name}, its ${moves} ${moves === 1 ? "move" : "moves"}`);
    if (!preferActuals) activity.efforts?.forEach((effort, index) => {
      if ([effort.plannedDistanceM ?? effort.actualDistanceM, effort.plannedLoad ?? effort.actualLoad, effort.plannedDurationSec ?? effort.actualDurationSec, effort.plannedLevel ?? effort.actualLevel].every((value) => value == null)) omitted.push(`${activity.name}, set ${index + 1} (empty)`);
    });
  }
  if (preferActuals) for (const activity of workout.cardio) {
    const done = performedForFitlog(activity);
    const dropped = done
      ? (activity.segments?.length ?? 0) - (done.segments?.length ?? 0) + (activity.efforts?.length ?? 0) - (done.efforts?.length ?? 0)
      : 0;
    if (!done) omitted.push(`${activity.name} (not done)`);
    else if (dropped > 0) omitted.push(`${activity.name}, ${dropped} unfinished ${dropped === 1 ? "part" : "parts"}`);
    done?.efforts?.forEach((effort, index) => {
      const missing = [effort.plannedDistanceM !== null && effort.actualDistanceM === null && "distance", effort.plannedLoad !== null && effort.actualLoad === null && "weight", effort.plannedDurationSec !== null && effort.actualDurationSec === null && "time"].filter(Boolean);
      if (missing.length) omitted.push(`${activity.name}, set ${index + 1} (${missing.join(" and ")} not recorded)`);
    });
  }
  return omitted;
}

export function canSerializeFitlogV3(workout: WorkoutSession): boolean {
  if (workout.hyrox) return false;
  const preferActuals = workout.status === "completed";
  const validExercises = workout.exercises.filter((exercise) => {
    const validSets = exercise.sets.filter((set) => canCopySet(set, preferActuals));
    return validSets.length > 0 && validSets.length <= 100;
  });
  const validActivities = workout.cardio.filter((activity) => {
    if (!preferActuals && activity.skipped) return false;
    if (preferActuals && !hasCompletedActivityWork(activity)) return false;
    if ((activity.efforts?.length ?? 0) > 100) return false;
    if ((activity.segments?.length ?? 0) > 100) return false;
    if (activity.segments?.some((seg) => (seg.actualDurationSec ?? seg.plannedDurationSec ?? 0) > 86_400)) return false;
    return true;
  });
  const totalBlocks = validExercises.length + validActivities.length;
  return totalBlocks > 0 && totalBlocks <= 100;
}

export function workoutToFitlogV3(workout: WorkoutSession): string {
  const name = cleanFitlogText(workout.name) || "Workout";
  const date = validMeasurementDate(workout.date) ? workout.date : localDate();
  const lines: string[] = ["[FITLOG:3]", `WORKOUT|${name}|${date}`];
  if (workout.coachNotes?.trim()) lines.push(`NOTES|${cleanFitlogText(workout.coachNotes)}`);

  const preferActuals = workout.status === "completed";
  const supersets = supersetLabels(workout);
  const exerciseById = new Map(workout.exercises.map((item) => [item.id, item]));
  const activityById = new Map(workout.cardio.map((item) => [item.id, item]));

  for (const block of normalizedBlockOrder(workout)) {
    if (block.type === "exercise") {
      const exercise = exerciseById.get(block.id);
      if (!exercise || exercise.sets.length === 0) continue;
      const setLines: string[] = [];
      for (const set of exercise.sets) {
        if (!canCopySet(set, preferActuals)) continue;
        const reps = fitlogReps(set, preferActuals);
        const weight = fitlogWeight(set, preferActuals)?.value ?? null;
        let load = "";
        if (hasAssist(set, weight)) {
          load = `${weight} ${set.unit} assisted`;
        } else if (isHelpUnknown(set, weight)) {
          load = "";
        } else if (set.loadType === "bodyweight") {
          load = set.weightMode === "added" && weight !== null ? `Bodyweight + ${weight} ${set.unit}` : "Bodyweight";
        } else if (set.loadType === "weighted" && weight !== null) {
          const suffix = set.weightMode === "per_hand" ? "each" : set.weightMode === "added" ? "added" : "total";
          load = `${weight} ${set.unit} ${suffix}`;
        }

        const { copied: effort } = fitlogEffort(set, preferActuals);

        const setType = set.warmup ? "WARMUP" : [set.dropSet ? "DROP" : "", set.failure ? "FAILURE" : ""].filter(Boolean).join(" ");
        setLines.push(`SET|${reps}|${load}|${effort}${setType ? `|${setType}` : ""}`);
      }
      if (setLines.length === 0) continue;
      lines.push(`EXERCISE|${cleanFitlogText(exercise.name) || "Exercise"}`);
      const supersetLabel = supersets.get(exercise.id);
      if (supersetLabel) lines.push(`SUPERSET|${supersetLabel.replace(/\d+$/, "")}`);
      lines.push(...setLines);

      if (Number.isFinite(exercise.restSec) && exercise.restSec >= 0 && exercise.restSec <= 86400) {
        lines.push(`REST|${Math.round(exercise.restSec)}`);
      }
      const notes = cleanFitlogText(exercise.coachNotes);
      if (notes) lines.push(`NOTES|${notes}`);
      continue;
    }

    const stored = activityById.get(block.id);
    const activity = stored && preferActuals ? performedForFitlog(stored) : stored;
    if (!activity || (!preferActuals && activity.skipped)) continue;
    const activityName = cleanFitlogText(activity.name) || "Activity";
    lines.push(`${activity.activityType === "mobility" ? "MOBILITY" : "CARDIO"}|${activityName}`);
    const wod = isCrossfit(activity) ? parseWod(activity.intervals) : null;
    lines.push(`TYPE|${wod ? "crossfit" : activity.activityType}`);

    const durationMin = preferActuals ? (activity.actualDurationMin ?? activity.plannedDurationMin) : (activity.plannedDurationMin ?? activity.actualDurationMin);
    const distanceKm = preferActuals ? (activity.actualDistanceKm ?? activity.plannedDistanceKm) : (activity.plannedDistanceKm ?? activity.actualDistanceKm);
    const effortUnit = activity.effortLoadUnit ?? "lb";
    const effortLines = (activity.efforts ?? []).flatMap((effort) => {
      const dist = preferActuals ? effort.actualDistanceM : (effort.plannedDistanceM ?? effort.actualDistanceM);
      const load = preferActuals ? effort.actualLoad : (effort.plannedLoad ?? effort.actualLoad);
      const sec = preferActuals ? effort.actualDurationSec : (effort.plannedDurationSec ?? effort.actualDurationSec);
      const level = preferActuals ? effort.actualLevel : (effort.plannedLevel ?? effort.actualLevel);
      if (dist === null && load === null && sec === null && level == null) return [];
      return [`EFFORT|${dist !== null ? `${dist} m` : ""}|${load !== null ? `${load} ${effortUnit}` : ""}|${sec !== null ? `${sec} sec` : ""}${level != null ? `|level ${level}` : ""}`];
    });

    if (effortLines.length > 0) {
      if (durationMin !== null && Number.isFinite(durationMin)) lines.push(`DURATION|${Math.round(durationMin * 100) / 100}`);
      if (distanceKm !== null && Number.isFinite(distanceKm)) lines.push(`DISTANCE|${distanceKm}`);
      if (activity.activityType === "ruck" && activity.ruckLoad !== null) {
        lines.push(`RUCKLOAD|${activity.ruckLoad} ${activity.ruckLoadUnit}`);
      }
      if (activity.intensity.trim()) lines.push(`INTENSITY|${cleanFitlogText(activity.intensity)}`);
      if (activity.intervals.trim()) lines.push(`INTERVALS|${cleanFitlogText(activity.intervals)}`);
      lines.push(...effortLines);
      if ((activity.effortRestSec ?? 0) > 0 && activity.effortRestSec! <= 86400) {
        lines.push(`REST|${Math.round(activity.effortRestSec!)}`);
      }
    } else if ((activity.segments?.length ?? 0) > 0 && !NOT_SEGMENTED.has(activity.activityType)) {
      lines.push("MODE|segments");
      if (durationMin !== null && Number.isFinite(durationMin)) lines.push(`DURATION|${Math.round(durationMin * 100) / 100}`);
      if (distanceKm !== null && Number.isFinite(distanceKm)) lines.push(`DISTANCE|${distanceKm}`);
      if (activity.activityType === "ruck" && activity.ruckLoad !== null) {
        lines.push(`RUCKLOAD|${activity.ruckLoad} ${activity.ruckLoadUnit}`);
      }
      if (activity.intensity.trim()) lines.push(`INTENSITY|${cleanFitlogText(activity.intensity)}`);
      if (activity.intervals.trim()) lines.push(`INTERVALS|${cleanFitlogText(activity.intervals)}`);

      const segments = activity.segments!;
      for (let i = 0; i < segments.length;) {
        const seg = segments[i];
        if (seg.groupId) {
          let end = i;
          while (end + 1 < segments.length && segments[end + 1].groupId === seg.groupId) end += 1;
          const group = segments.slice(i, end + 1);
          const iterations = new Set(group.map((g) => g.iteration).filter((n): n is number => typeof n === "number"));
          if (iterations.size >= 2) {
            const firstIter = group[0].iteration;
            const pattern = group.filter((g) => g.iteration === firstIter);
            const expectedLen = pattern.length * iterations.size;
            if (pattern.length > 0 && expectedLen === group.length) {
              const patternLines = pattern.map((item) => formatFitlogSegmentLine(item, preferActuals));
              const orderedIters = [...iterations].sort((a, b) => a - b);
              const allMatch = orderedIters.every((iter) => {
                const iterItems = group.filter((g) => g.iteration === iter);
                return iterItems.length === patternLines.length && iterItems.every((item, idx) => formatFitlogSegmentLine(item, preferActuals) === patternLines[idx]);
              });
              if (allMatch) {
                let remaining = iterations.size;
                while (remaining >= 2) {
                  const chunk = Math.min(50, remaining);
                  lines.push(`REPEAT|${chunk}`);
                  for (const line of patternLines) lines.push(line);
                  lines.push("ENDREPEAT");
                  remaining -= chunk;
                }
                if (remaining === 1) {
                  for (const line of patternLines) lines.push(line);
                }
                i = end + 1;
                continue;
              }
            }
          }
          for (const item of group) lines.push(formatFitlogSegmentLine(item, preferActuals));
          i = end + 1;
          continue;
        }
        lines.push(formatFitlogSegmentLine(seg, preferActuals));
        i += 1;
      }
    } else if (wod) {
      lines.push(`WOD|${cleanFitlogText(wodText(wod))}`);
      if (durationMin !== null && Number.isFinite(durationMin)) lines.push(`DURATION|${Math.round(durationMin * 100) / 100}`);
      if (activity.intensity.trim()) lines.push(`INTENSITY|${cleanFitlogText(activity.intensity)}`);
    } else {
      lines.push("MODE|summary");
      if (durationMin !== null && Number.isFinite(durationMin)) lines.push(`DURATION|${Math.round(durationMin * 100) / 100}`);
      if (distanceKm !== null && Number.isFinite(distanceKm)) lines.push(`DISTANCE|${distanceKm}`);
      if (activity.activityType === "ruck" && activity.ruckLoad !== null) {
        lines.push(`RUCKLOAD|${activity.ruckLoad} ${activity.ruckLoadUnit}`);
      }
      if (activity.intensity.trim()) lines.push(`INTENSITY|${cleanFitlogText(activity.intensity)}`);
      if (activity.activityType !== "mobility" && activity.intervals.trim()) {
        lines.push(`INTERVALS|${cleanFitlogText(activity.intervals)}`);
      }
      for (const move of activity.mobilityMoves) {
        lines.push(`MOVE|${cleanFitlogText(move.name) || "Movement"}|${cleanFitlogText(move.prescription)}`);
      }
      if (activity.activityType === "mobility" && !activity.mobilityMoves.length) lines.push(`MOVE|${activityName}|as prescribed`);
    }

    // FITLOG has no field for a score, so it travels as a note. A score from an earlier copy is replaced.
    const score = preferActuals && !activity.segments?.length ? roundsScore(activity) : "";
    const cue = cleanFitlogText(score ? activity.coachNotes.replace(OLD_SCORE, "") : activity.coachNotes).trim();
    const notes = [cue, score && `Score: ${score}.`].filter(Boolean).join(" ");
    if (notes) lines.push(`NOTES|${notes}`);
  }

  lines.push("[/FITLOG]");
  return lines.join("\n");
}
