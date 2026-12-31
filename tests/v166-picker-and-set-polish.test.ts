import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE } from "../app/app-release";
import { defaultState, makeSet, makeWorkout, type TrainingState } from "../app/domain/training-types";
import { storedStateBoundary } from "../app/persistence/training-validation";
import { ExerciseThumb } from "../app/views/exercise-thumb";
import { SettingsView } from "../app/views/settings-view";
import { WorkoutEditor } from "../app/views/workout-editor";

test("v166: APP_RELEASE is current and exerciseIconStyle defaults to light with Zod validation", () => {
  assert.equal(APP_RELEASE, "v242");
  const base = defaultState();
  assert.equal(base.settings.exerciseIconStyle, "light");

  const lightOk = storedStateBoundary.safeParse({
    ...base,
    settings: { ...base.settings, exerciseIconStyle: "light" },
  });
  assert.equal(lightOk.success, true);

  const darkOk = storedStateBoundary.safeParse({
    ...base,
    settings: { ...base.settings, exerciseIconStyle: "dark" },
  });
  assert.equal(darkOk.success, true);

  const omittedOk = storedStateBoundary.safeParse({
    ...base,
    settings: { ...base.settings, exerciseIconStyle: undefined },
  });
  assert.equal(omittedOk.success, true);

  const invalid = storedStateBoundary.safeParse({
    ...base,
    settings: { ...base.settings, exerciseIconStyle: "neon" },
  });
  assert.equal(invalid.success, false);
});

test("v166: ExerciseThumb renders crisp black-on-light by default and inverted white-on-dark when selected", () => {
  const lightHtml = renderToStaticMarkup(
    createElement(ExerciseThumb, { name: "Barbell Bench Press", svg: "bench-press.svg", size: 48 }),
  );
  // Since v230 the light tile comes with the picture (tests/v230-small-fixes.test.ts); until then it is a dark tile with letters.
  assert.match(lightHtml, /is-waiting/);
  assert.doesNotMatch(lightHtml, /exercise-thumb-dark/);

  const darkHtml = renderToStaticMarkup(
    createElement(ExerciseThumb, { name: "Barbell Bench Press", svg: "bench-press.svg", size: 48, iconStyle: "dark" }),
  );
  assert.match(darkHtml, /exercise-thumb-dark/);
  assert.doesNotMatch(darkHtml, /bg-\[#f2f3ee\]/);

  // Initials fallback keeps dark tile in both modes for contrast
  const fallbackHtml = renderToStaticMarkup(
    createElement(ExerciseThumb, { name: "Zercher Squat", svg: null, size: 48, iconStyle: "light" }),
  );
  assert.match(fallbackHtml, />ZS</);
  assert.doesNotMatch(fallbackHtml, /bg-\[#f2f3ee\]/);
});

test("v166: SettingsView exposes Exercise icons Light/Dark toggle", () => {
  const state: TrainingState = defaultState();
  const baseProps = {
    canonicalState: state,
    setState: () => {},
    onResolveConflict: async () => {},
    onRestoreBackup: async () => {},
    onReset: async () => {},
    startPage: "colors" as const,
    offlineReady: "ready" as const,
    updateReady: false,
    updateBlocked: false,
    localSaveStatus: "saved" as const,
  };
  const lightSettings = renderToStaticMarkup(
    createElement(SettingsView, { ...baseProps, state }),
  );
  assert.match(lightSettings, /aria-label="Exercise icons"/);
  assert.match(lightSettings, /aria-pressed="true"[^>]*>Light</);
  assert.match(lightSettings, /aria-pressed="false"[^>]*>Dark</);

  const darkState: TrainingState = {
    ...state,
    settings: { ...state.settings, exerciseIconStyle: "dark" },
  };
  const darkSettings = renderToStaticMarkup(
    createElement(SettingsView, { ...baseProps, state: darkState, canonicalState: darkState }),
  );
  assert.match(darkSettings, /aria-pressed="false"[^>]*>Light</);
  assert.match(darkSettings, /aria-pressed="true"[^>]*>Dark</);
});

test("v166: SetRow renders compact W1/F1/D2/DF3 badges without @ targets or ellipsis icon, and normal set keeps @8", () => {
  const workout = makeWorkout("lb", 120, "Set Badge Test");
  workout.exercises[0]!.name = "Barbell Bench Press";
  workout.exercises[0]!.sets = [
    makeSet("lb", { loadType: "weighted", plannedWeight: 95, plannedReps: "5", plannedRpe: "7", warmup: true }),
    makeSet("lb", { loadType: "weighted", plannedWeight: 185, plannedReps: "5", plannedRpe: "8", failure: true }),
    makeSet("lb", { loadType: "weighted", plannedWeight: 155, plannedReps: "8", plannedRir: "2", dropSet: true }),
    makeSet("lb", { loadType: "weighted", plannedWeight: 135, plannedReps: "10", plannedRpe: "9", failure: true, dropSet: true }),
    makeSet("lb", { loadType: "weighted", plannedWeight: 165, plannedReps: "6", plannedRpe: "8" }),
  ];

  const html = renderToStaticMarkup(
    createElement(WorkoutEditor, {
      workout,
      state: defaultState(),
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onIncrement: () => {},
    }),
  );

  // Extract all .set-number button contents
  const setNumberButtons = [...html.matchAll(/<button[^>]*class="[^"]*\bset-number\b[^"]*"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!);
  assert.equal(setNumberButtons.length, 5);

  // None contain the ellipsis icon SVG
  for (const inner of setNumberButtons) {
    assert.doesNotMatch(inner, /<svg\b/, `Expected no ellipsis icon in set badge: ${inner}`);
  }

  // W1, F1, D2, DF3 omit @ / R target clutter
  assert.match(setNumberButtons[0]!, />W1</);
  assert.doesNotMatch(setNumberButtons[0]!, /@7/);

  assert.match(setNumberButtons[1]!, />F1</);
  assert.doesNotMatch(setNumberButtons[1]!, /@8/);

  assert.match(setNumberButtons[2]!, />D2</);
  assert.doesNotMatch(setNumberButtons[2]!, /R2/);

  assert.match(setNumberButtons[3]!, />DF3</);
  assert.doesNotMatch(setNumberButtons[3]!, /@9/);

  // Normal working set keeps @8 target
  assert.match(setNumberButtons[4]!, />4</);
  assert.match(setNumberButtons[4]!, />@8</);
});

test("v166: ExerciseActivityPicker disables open autofocus to keep iOS keyboard closed until tapped", () => {
  const pickerSrc = fs.readFileSync(path.join(process.cwd(), "app/views/exercise-picker.tsx"), "utf8");
  assert.match(pickerSrc, /onOpenAutoFocus=\{\(event\) => event\.preventDefault\(\)\}/);
  assert.doesNotMatch(pickerSrc, /\bautoFocus\b/);

  const editorSrc = ["workout-editor", "activity-editor", "exercise-editor"].map((name) => fs.readFileSync(path.join(process.cwd(), `app/views/${name}.tsx`), "utf8")).join("\n");
  assert.match(editorSrc, /aria-label="Set type"/);
  assert.match(editorSrc, /size=\{48\}\s+iconStyle=\{iconStyle\}/);
});

test("v166: ImportWorkoutDialog has 1-tap Paste button and prevents open autofocus", () => {
  const todaySrc = ["today-view", "import-workout-dialog", "skip-workout-dialog", "coach-dialog", "plan-preview"].map((name) => fs.readFileSync(path.join(process.cwd(), `app/views/${name}.tsx`), "utf8")).join("\n");
  const start = todaySrc.indexOf("export function ImportWorkoutDialog");
  assert.ok(start >= 0);
  const block = todaySrc.slice(start, start + 14000);
  assert.match(block, /onOpenAutoFocus=\{\(event\) => event\.preventDefault\(\)\}/);
  assert.match(block, /navigator\.clipboard\?\.readText/);
  assert.match(block, /<Clipboard className="size-3\.5" \/> Paste/);
});
