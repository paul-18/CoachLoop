import assert from "node:assert/strict";
import test from "node:test";
import { isReadingNote, parseFitlog, parseFitlogBatchWithRecovery, parseFitlogWithRecovery, plainImportWarning } from "../app/interchange/fitlog";
import { localDate } from "../app/domain/training-types";

const plan = (body: string, head = "WORKOUT|Upper|2027-01-02") => `[FITLOG:3]\n${head}\n${body}\n[/FITLOG]`;
const read = (text: string, known?: ReadonlySet<string>) => parseFitlogWithRecovery(text, "lb", {}, known);
const bench = (...lines: string[]) => read(plan(["EXERCISE|Barbell Bench Press", ...lines].join("\n")));
const sets = (workout: ReturnType<typeof read>, at = 0) => workout.exercises[at]!.sets.map((set) => [set.plannedReps, set.plannedWeight, set.plannedRpe || set.plannedRir]);
const row = "EXERCISE|Barbell Row\nSET|8|95 lb total", curl = "EXERCISE|Barbell Curl\nSET|8|50 lb total";

test("v241: one odd word keeps the set and lands in the notes", () => {
  const top = bench("SET|5|45 lb total||WARMUP", "SET|5|185 lb total|RPE 8|TOP", "SET|8|155 lb total|RPE 7 (3 RIR)", "SET|8|155 lb total|moderate", "SET|8|155 lb total||WORKING");
  assert.deepEqual(sets(top), [["5", 45, ""], ["5", 185, "8"], ["8", 155, "7"], ["8", 155, ""], ["8", 155, ""]]);
  assert.equal(top.exercises[0]!.coachNotes, "Set 1: TOP. Set 2: 3 RIR. Set 3: moderate.");
  assert.deepEqual(top.importWarnings, []);
  assert.equal(bench("SET|5|100 lb total||tempo 3-1-1", "SET|5|100 lb total||tempo 3-1-1", "NOTES|Brace.").exercises[0]!.coachNotes, "All sets: tempo 3-1-1. Brace.");
  // The words stay with their own exercise.
  const two = read(plan(`EXERCISE|Barbell Row\nSET|8|95 lb total||TOP\nREST|60\n${curl}`));
  assert.deepEqual(two.exercises.map((exercise) => [exercise.coachNotes, exercise.restSec]), [["Set 1: TOP.", 60], ["", 120]]);
});

test("v241: the kind of set is still understood inside more words, but never against what they say", () => {
  const kinds = (type: string) => { const set = bench(`SET|5|100 lb total||${type}`).exercises[0]!.sets[0]!; return [set.warmup, Boolean(set.dropSet), Boolean(set.failure)]; };
  assert.deepEqual(kinds("warm-up, light"), [true, false, false]);
  assert.deepEqual(kinds("last set to failure"), [false, false, true]);
  assert.deepEqual(kinds("not to failure"), [false, false, false]);
  assert.deepEqual(kinds("TOP"), [false, false, false]);
});

test("v241: 3x5 is three sets of five, and says so", () => {
  for (const reps of ["3x5", "3 x 5", "3×5", "3 sets of 5", "3 sets x 5 reps"]) {
    const workout = bench(`SET|${reps}|185 lb total|RPE 7`, "REST|180");
    assert.deepEqual(sets(workout), Array(3).fill(["5", 185, "7"]), reps);
    assert.equal(new Set(workout.exercises[0]!.sets.map((set) => set.id)).size, 3);
    assert.ok(workout.importWarnings!.length === 1 && isReadingNote(workout.importWarnings![0]!), reps);
    assert.match(workout.importWarnings![0]!, /is read as 3 sets of 5 \(Barbell Bench Press\)\.$/);
  }
  assert.deepEqual(sets(bench("SET|2x8-10/side|20 lb each")), Array(2).fill(["8-10/side", 20, ""]));
  assert.deepEqual(sets(bench("SET|3x45 sec|Bodyweight")), Array(3).fill(["45 sec", null, ""]));
  // A weight in the reps column is never read as reps.
  for (const reps of ["5 x 185", "5x185 lb", "20x5", "0x5"]) assert.equal(bench(`SET|${reps}||`, "SET|5|100 lb total").exercises[0]!.sets.length, 1, reps);
});

test("v241: unclear numbers are still left out, in plain words with the line quoted", () => {
  for (const line of ["SET|5|135", "SET|5|45 lb per side", "SET|5|2 x 40 lb", "SET|5|135 lb total|7", "SET|5|135 lb total|RPE 70", "SET|8+|135 lb total"]) {
    const workout = bench("SET|5|100 lb total", line);
    assert.equal(workout.exercises[0]!.sets.length, 1, line);
    assert.deepEqual(workout.importWarnings, [`Barbell Bench Press: 1 set was left out. Line 5 says “${line}”.`]);
  }
  // Line numbers are those of the paste, even after 3x5 became three lines.
  assert.match(bench("SET|3x5|100 lb total", "SET|8+|100 lb total").importWarnings!.join(), /Line 5 says “SET\|8\+/);
  assert.equal(plainImportWarning("Line 4 · Row, set 1: loads without total/each/added/assisted (such as 85 kg) are treated as per hand. Make the meaning explicit if this is wrong."), "“85 kg” is read as the weight in each hand (Row).");
});

test("v241: supersets that name the partner are paired, and a lost pair is said out loud", () => {
  const pair = (a: string, b: string) => read(plan(`${row}\n${a}\n${curl}\n${b}`));
  const joined = (workout: ReturnType<typeof read>) => Boolean(workout.exercises[0]!.supersetId) && workout.exercises[0]!.supersetId === workout.exercises[1]!.supersetId;
  assert.ok(joined(pair("SUPERSET|Barbell Curl", "SUPERSET|Barbell Row")));
  assert.ok(joined(pair("SUPERSET|barbell curl", "NOTES|x")));
  assert.ok(joined(pair("SUPERSET|A", "SUPERSET|A")));
  for (const [a, b, name] of [["SUPERSET|A", "NOTES|x", "Barbell Row"], ["NOTES|x", "SUPERSET|Pull-up", "Barbell Curl"]] as const) {
    const lost = pair(a, b);
    assert.ok(!joined(lost));
    assert.ok(lost.importWarnings!.some((warning) => warning.startsWith(`${name} is not in a superset.`)), a);
  }
  // Three exercises: two name each other, the third stays on its own.
  const three = read(plan(`${row}\nSUPERSET|Barbell Curl\n${curl}\nSUPERSET|Barbell Row\nEXERCISE|Dip\nSET|8|Bodyweight`));
  assert.deepEqual(three.exercises.map((exercise) => Boolean(exercise.supersetId)), [true, true, false]);
});

test("v241: a number in front of a name goes, unless it is your own exercise", () => {
  const names = (a: string, b: string, known?: ReadonlySet<string>) => read(plan(`EXERCISE|${a}\nSET|8|95 lb total\nEXERCISE|${b}\nSET|8|50 lb total`), known);
  assert.deepEqual(names("1. Barbell Row", "2) Barbell Curl").exercises.map((exercise) => [exercise.name, exercise.supersetId]), [["Barbell Row", undefined], ["Barbell Curl", undefined]]);
  for (const [a, b] of [["A1. Barbell Row", "A2. Barbell Curl"], ["A1: Barbell Row", "A2: Barbell Curl"], ["1a) Barbell Row", "1b) Barbell Curl"], ["A1 Barbell Row", "A2 Barbell Curl"]] as const) {
    const workout = names(a, b);
    assert.deepEqual(workout.exercises.map((exercise) => exercise.name), ["Barbell Row", "Barbell Curl"], a);
    assert.ok(workout.exercises[0]!.supersetId && workout.exercises[0]!.supersetId === workout.exercises[1]!.supersetId, a);
    assert.ok(workout.importWarnings!.some((warning) => isReadingNote(warning) && /superset/.test(warning)), a);
  }
  assert.equal(names("1. Barbell Row", "Dip", new Set(["1. barbell row"])).exercises[0]!.name, "1. Barbell Row");
  for (const name of ["90/90 Hip Switch", "3-Point Row", "21s Curl", "Bench Press", "1 Arm Row", "T-Bar Row"]) assert.equal(names(name, "Dip").exercises[0]!.name, name);
});

test("v241: tables, escaped marks, near-miss tags and written dates are read", () => {
  const good = plan(`${row}\nREST|90\nNOTES|Slow | steady`.replace(" | ", ", "));
  const same = (text: string) => { const workout = read(text); return [workout.date, workout.exercises.map((exercise) => [exercise.name, exercise.restSec, exercise.coachNotes, exercise.sets.length]), workout.importWarnings]; };
  const expected = same(good);
  const table = good.split("\n").map((line) => line.startsWith("[") ? line : `| ${line.split("|").join(" | ")} |`).join("\n").replace("| WORKOUT", "| Command | Value |  |\n|---|:---:|---|\n| WORKOUT");
  for (const [name, text] of Object.entries({
    table, crlf: table.replace(/\n/g, "\r\n"), escaped: good.replace(/\|/g, "\\|"), brackets: good.replace(/([[\]])/g, "\\$1"),
    end: good.replace("[/FITLOG]", "[END FITLOG]"), backslash: good.replace("[/FITLOG]", "[\\FITLOG]"), numbered: good.replace("[/FITLOG]", "[/FITLOG:3]"),
    space: good.replace("[FITLOG:3]", "[FITLOG: 3]"), v3: good.replace("[FITLOG:3]", "**[FITLOG v3]**"), bare: good.replace("[FITLOG:3]", "[FITLOG]"), bareBoth: good.replace("[FITLOG:3]", "[FITLOG]").replace("[/FITLOG]", "[FITLOG]"),
  })) assert.deepEqual(same(text), expected, name);
  for (const date of ["January 2, 2027", "Jan 2 2027", "2 January 2027", "2nd Jan 2027", "Saturday, January 2, 2027", "Saturday 2027-01-02", "2027/1/2"]) assert.equal(read(plan(row, `WORKOUT|Upper|${date}`)).date, "2027-01-02", date);
  for (const date of ["01/02/2027", "Janitor 2, 2027", "February 30, 2027"]) assert.throws(() => read(plan(row, `WORKOUT|Upper|${date}`)), /date/i, date);
  const undated = read(plan(row, "WORKOUT|Upper"));
  assert.equal(undated.date, localDate());
  assert.deepEqual(undated.importWarnings, ["No date was given, so today is used."]);
  // Really cut off is still refused.
  assert.throws(() => read(good.replace("\n[/FITLOG]", "")), /missing closing/);
});

test("v241: a range of rest uses the longer one and says so; 2-3 alone is not guessed", () => {
  const rest = (text: string) => { const workout = bench("SET|5|100 lb total", `REST|${text}`); return [workout.exercises[0]!.restSec, workout.importWarnings![0]]; };
  assert.deepEqual(rest("2-3 min"), [180, "“2-3 min” is read as 3 min of rest (Barbell Bench Press)."]);
  assert.deepEqual(rest("90 to 120 sec"), [120, "“90 to 120 sec” is read as 120 seconds of rest (Barbell Bench Press)."]);
  assert.deepEqual(rest("60-90"), [90, "“60-90” is read as 90 seconds of rest (Barbell Bench Press)."]);
  assert.match(rest("2-3")[1] as string, /its rest was left out/);
});

test("v241: a cut-off day is left out by name and the rest of the week stays", () => {
  const day = (name: string, end = "\n[/FITLOG]") => `[FITLOG:3]\nWORKOUT|${name}|2027-01-02\n${row}${end}`;
  for (const [text, kept, lost] of [
    [`${day("Push")}\n${day("Pull")}\n${day("Legs", "")}`, ["Push", "Pull"], [3, "Legs"]],
    [`${day("Push", "")}\n${day("Pull")}`, ["Pull"], [1, "Push"]],
    [`${day("Push")}\n${day("Pull").replace("FITLOG:3", "FITLOG:9")}`, ["Push"], [2, "Pull"]],
  ] as const) {
    const { workouts, skippedBlocks } = parseFitlogBatchWithRecovery(text);
    assert.deepEqual(workouts.map((workout) => workout.name), kept);
    assert.deepEqual(skippedBlocks.map((block) => [block.index, block.name]), [lost]);
  }
  assert.throws(() => parseFitlogBatchWithRecovery(`${day("Push", "")}\n${day("Pull", "")}`), /Workout 1 \(Push\) is cut off/);
});

test("v241: a correct plan is read exactly as before", () => {
  const good = plan(`EXERCISE|Bench Press\nSET|5|100 lb total|RPE 7|WARMUP\nREST|90\nSUPERSET|A\n${curl}\nSUPERSET|A\nNOTES|Use 3x5 next week, A1. first`);
  const plainOf = (workout: ReturnType<typeof read>) => JSON.stringify(workout, (key, value) => key === "id" || key === "supersetId" || key.endsWith("At") ? undefined : value);
  assert.equal(plainOf(read(good)), plainOf(parseFitlog(good, "lb", {})));
  assert.equal(read(good).exercises[1]!.coachNotes, "Use 3x5 next week, A1. first");
});

test("v241: very long junk is refused quickly", () => {
  const started = performance.now();
  for (const junk of ["[FITLOG" + " ".repeat(100_000), plan(`${row}\nREST|${"[".repeat(80_000)}`), plan(`${row}\nREST|${"9".repeat(50_000)}${" ".repeat(50_000)}x`)]) { try { read(junk); } catch { /* refused, as it should be */ } }
  assert.ok(performance.now() - started < 3000);
});
