import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lastDoneByKey } from "../app/domain/exercise-suggestions";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingSet } from "../app/domain/training-types";
import { ExerciseThumb } from "../app/views/exercise-thumb";
import { CardioWeeksCard } from "../app/views/progress-overview";

const lastText = (set: Partial<TrainingSet>) => {
  const exercise = { ...makeExercise("lb", 90, "My Pull"), sets: [makeSet("lb", { completed: true, ...set })] };
  const workout = { ...makeWorkout("lb", 90, "Pull"), date: "2026-12-28", status: "completed" as const, completedAt: "2026-12-28T10:00:00.000Z", exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise" as const, id: exercise.id }] };
  return [...lastDoneByKey({ ...defaultState(), workouts: [workout] }, []).values()][0];
};

test("v230: one rep is a rep, not reps", () => {
  assert.equal(lastText({ loadType: "bodyweight", actualReps: "1", actualWeight: null }), "1 rep");
  assert.equal(lastText({ loadType: "bodyweight", actualReps: "11", actualWeight: null }), "11 reps");
  assert.equal(lastText({ loadType: "weighted", actualReps: "1", actualWeight: 315 }), "315 lb × 1");
});

test("v230: letters stand in until a picture has arrived", () => {
  const html = renderToStaticMarkup(createElement(ExerciseThumb, { name: "Back Squat", svg: "svgs/back-squat.svg" }));
  assert.match(html, /is-waiting/);
  assert.match(html, /data-letters="BS"/);
  assert.doesNotMatch(html, /bg-\[#f2f3ee\]/, "no white box while it loads");
});

test("v230: an empty Cardio page offers a way to log, unless a workout is running", () => {
  const props = { state: defaultState(), today: "2026-12-28" };
  assert.match(renderToStaticMarkup(createElement(CardioWeeksCard, { ...props, onLogActivity: () => undefined })), /Log an activity/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(CardioWeeksCard, props)), /<button/);
});

test("v230: Remove set stays at the bottom of the set menu", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.set-menu-remove \{ position:sticky; bottom:0;/);
});

test("v230: the picture replaces the letters once it arrives, and starts without them next time", async () => {
  const { environment, until } = createRequire(import.meta.url)("./helpers/dom-environment.cjs");
  const dom = environment();
  try {
    const { createRoot } = await import("react-dom/client");
    const box = document.getElementById("root")!, root = createRoot(box);
    root.render(createElement(ExerciseThumb, { name: "Deadlift", svg: "svgs/deadlift.svg" }));
    await until(() => box.querySelector(".thumb-letters"));
    box.querySelector("img")!.dispatchEvent(new window.Event("load"));
    await until(() => !box.querySelector(".thumb-letters"));
    assert.match(box.innerHTML, /bg-\[#f2f3ee\]/);
    assert.doesNotMatch(renderToStaticMarkup(createElement(ExerciseThumb, { name: "Deadlift", svg: "svgs/deadlift.svg" })), /is-waiting/);
    root.unmount();
  } finally { dom.window?.close?.(); }
});
