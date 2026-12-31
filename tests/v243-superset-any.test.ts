import assert from "node:assert/strict";
import test from "node:test";
import { supersetLabels } from "../app/domain/completion";
import { linkSuperset, substituteExercise, supersetChoices, undoLinkSuperset } from "../app/domain/training-workflow";
import { makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";

/** "Row Curl:a Raise" is three exercises, with Curl in superset a. "~Run" is a run. */
const build = (text: string): WorkoutSession => {
  const items = text.split(" ").map((part) => { const [name = "", supersetId] = part.split(":"); return { name, supersetId }; });
  const lifts = items.filter((item) => !item.name.startsWith("~"));
  const base = makeWorkout("lb", 60, "Test");
  return { ...base, status: "active",
    exercises: lifts.map((item) => ({ ...makeExercise("lb", 60, item.name), id: item.name, supersetId: item.supersetId, sets: [makeSet("lb"), makeSet("lb")] })),
    cardio: items.filter((item) => item.name.startsWith("~")).map((item) => ({ id: item.name, name: item.name }) as WorkoutSession["cardio"][number]),
    blockOrder: items.map((item) => ({ type: item.name.startsWith("~") ? "activity" as const : "exercise" as const, id: item.name })) };
};
const read = (workout: WorkoutSession) => { const labels = supersetLabels(workout); return workout.blockOrder.map((block) => labels.has(block.id) ? `${block.id}=${labels.get(block.id)}` : block.id).join(" "); };

test("v243: any exercise can be picked, from below, above or past a run, and it moves next to this one", () => {
  const plan = build("Bench Row ~Run Curl Raise");
  assert.equal(read(linkSuperset(plan, "Bench", "Row")), "Bench=A1 Row=A2 ~Run Curl Raise");
  assert.equal(read(linkSuperset(plan, "Bench", "Raise")), "Bench=A1 Raise=A2 Row ~Run Curl");
  assert.equal(read(linkSuperset(plan, "Raise", "Bench")), "Row ~Run Curl Raise=A1 Bench=A2");
  assert.equal(linkSuperset(plan, "Bench", "Bench"), plan);
  assert.equal(linkSuperset(plan, "Bench", "~Run"), plan);
});

test("v243: a superset takes a third, and a pair that is picked comes along whole", () => {
  assert.equal(read(linkSuperset(build("Bench:a Row:a Curl Raise"), "Bench", "Raise")), "Bench=A1 Row=A2 Raise=A3 Curl");
  assert.equal(read(linkSuperset(build("Bench Row Curl:a Raise:a"), "Bench", "Raise")), "Bench=A1 Curl=A2 Raise=A3 Row");
  // Between two pairs, only the picked one comes over; what is left alone is no superset.
  const moved = linkSuperset(build("Bench:a Row:a Curl:b Raise:b"), "Bench", "Raise");
  assert.equal(read(moved), "Bench=A1 Row=A2 Raise=A3 Curl");
  assert.equal(moved.exercises.find((exercise) => exercise.id === "Curl")!.supersetId, undefined);
});

test("v243: the list says what picking one does", () => {
  const plan = build("Bench Row ~Run Curl:a Raise:a");
  plan.exercises[1]!.sets[0]!.completed = true;
  assert.deepEqual(supersetChoices(plan, "Bench").map((choice) => [choice.id, choice.note]), [["Row", "1 of 2 sets done"], ["Curl", "2 sets · comes with Raise"], ["Raise", "2 sets · comes with Curl"]]);
  assert.deepEqual(supersetChoices(build("Bench:a Row:a Curl:b Raise:b"), "Bench").map((choice) => choice.note), ["2 sets · leaves its superset with Raise", "2 sets · leaves its superset with Curl"]);
  assert.deepEqual(supersetChoices(build("Bench"), "Bench"), []);
});

test("v243: an exercise that was swapped out is not offered", () => {
  const plan = build("Bench Row Curl"), swapped = substituteExercise(plan, "Row", "Lat Pulldown", "lb", { reason: "gym_busy" });
  assert.deepEqual(supersetChoices(swapped, "Bench").map((choice) => choice.name), ["Lat Pulldown", "Curl"].filter((name) => swapped.exercises.some((exercise) => exercise.name === name)));
});

test("v243: undo puts the place and the pair back, and keeps what was logged since", () => {
  const plan = build("Bench Row Curl:a Raise:a"), linked = linkSuperset(plan, "Bench", "Raise");
  const logged = { ...linked, exercises: linked.exercises.map((exercise) => exercise.id === "Bench" ? { ...exercise, sets: exercise.sets.map((set, index) => index ? set : { ...set, completed: true }) } : exercise) };
  const undone = undoLinkSuperset(logged, plan, linked);
  assert.equal(read(undone), read(plan));
  assert.equal(undone.exercises[0]!.sets[0]!.completed, true);
  // Moved by hand since: that order stays, only the pairing goes.
  const reordered = { ...linked, blockOrder: [...linked.blockOrder].reverse() };
  assert.deepEqual(undoLinkSuperset(reordered, plan, linked).blockOrder, reordered.blockOrder);
});

test("v243: no pick ever loses, repeats or scatters an exercise", () => {
  let seed = 7; const random = (below: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % below; };
  for (let game = 0; game < 1500; game += 1) {
    let plan = build(Array.from({ length: 3 + random(5) }, (_, index) => random(5) === 0 && index ? `~Run${index}` : `Lift${index}`).join(" "));
    const blocks = plan.blockOrder.map((block) => block.id).sort().join();
    for (let pick = 0; pick < 5; pick += 1) {
      const from = plan.exercises[random(plan.exercises.length)]!.id, choices = supersetChoices(plan, from);
      if (!choices.length) break;
      const to = choices[random(choices.length)]!.id, before = plan;
      plan = linkSuperset(plan, from, to);
      const labels = supersetLabels(plan), order = plan.blockOrder.map((block) => block.id);
      assert.equal([...order].sort().join(), blocks);
      assert.equal(labels.get(from)?.[0], labels.get(to)?.[0]);
      assert.ok(labels.has(from));
      // Each letter sits in one unbroken run.
      const letters = order.map((id) => labels.get(id)?.replace(/\d+$/, "") ?? "");
      assert.equal(letters.filter((letter, index) => letter && letter !== letters[index - 1]).length, new Set(letters.filter(Boolean)).size);
      assert.equal(read(undoLinkSuperset(plan, before, plan)), read(before));
    }
  }
});
