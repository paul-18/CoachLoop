import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { COLOR_THEMES, MUSCLE_COLORS } from "../app/domain/display-preferences";
import { fewestMuscles } from "../app/domain/progress-overview";
import { MUSCLE_GROUPS, targetForCoverage } from "../app/domain/training-coverage";
import { defaultState } from "../app/domain/training-types";
import { BodyCoverageMap, bodyDiagrams } from "../app/views/body-coverage-map";
import { COVERAGE_LEVELS, coverageLevels } from "../app/views/coverage-scale";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

test("v218: forearms count fully for wrists, hangs and carries, and half for pulls", () => {
  for (const name of ["Seated Dumbbell Wrist Curl", "Reverse Wrist Curl", "Dead Hang", "Farmer's Carry", "Suitcase Carry"]) assert.ok(targetForCoverage(name)?.primary.includes("Forearms"), name);
  for (const name of ["Barbell Row", "Pull-Up", "Lat Pulldown", "Romanian Deadlift", "Hammer Curl", "Reverse Curl"]) {
    assert.ok(targetForCoverage(name)?.secondary?.includes("Forearms"), name);
    assert.ok(!targetForCoverage(name)?.primary.includes("Forearms"), name);
  }
  for (const name of ["Barbell Curl", "Leg Curl", "Face Pull", "Back Extension", "Barbell Bench Press"]) {
    const target = targetForCoverage(name)!;
    assert.ok(![...target.primary, ...(target.secondary ?? [])].includes("Forearms"), name);
  }
  assert.deepEqual(targetForCoverage("Face Pull"), { primary: ["Upper back"], secondary: ["Rear delts", "Biceps"] });
  assert.equal(targetForCoverage("Hip Adductor Machine"), null);
});

test("v218: nobody is nudged about forearms", () => {
  const coverage = MUSCLE_GROUPS.map((muscle, index) => ({ muscle, effectiveSets: muscle === "Forearms" ? 0 : index + 1, days: 1 }));
  assert.deepEqual(fewestMuscles(coverage), MUSCLE_GROUPS.slice(0, 3));
});

test("v218: muscles follow the theme unless another color is picked, and more is always brighter", () => {
  const colors = (settings: Parameters<typeof coverageLevels>[0]) => coverageLevels(settings).map((level) => level.color);
  assert.deepEqual(colors({ colorTheme: "rose" }), colors({ muscleColor: "rose", colorTheme: "sky" }));
  assert.deepEqual(colors({}), colors({ muscleColor: "lime" }));
  assert.deepEqual(colors({ muscleColor: "gold", colorTheme: "red" }), COVERAGE_LEVELS.map((level) => level.color));
  const light = (hex: string) => [1, 3, 5].map((at) => (Number.parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index]!, 0);
  for (const { id } of COLOR_THEMES) {
    const steps = colors({ muscleColor: id }).map(light);
    steps.slice(1).forEach((value, index) => assert.ok(value > steps[index]! * 1.3, `${id} step ${index + 1}`));
  }
});

test("v218: the muscle color is optional, is checked, and survives a backup", () => {
  const state = { ...defaultState(), settingsUpdatedAt: new Date().toISOString() };
  const loaded = (muscleColor?: string) => prepareLoadedState(JSON.parse(JSON.stringify({ ...state, settings: { ...state.settings, muscleColor } })));
  assert.equal(loaded().settings.muscleColor, undefined);
  for (const muscleColor of MUSCLE_COLORS) assert.equal(mergeRestoredState(defaultState(), loaded(muscleColor)).settings.muscleColor, muscleColor);
  assert.throws(() => loaded("url(x)"));
  // Muscles picked by hand may name forearms, and are kept.
  const picked = prepareLoadedState({ ...state, exerciseMuscleOverrides: { "zottman thing": { primary: ["Forearms"], updatedAt: state.settingsUpdatedAt } } });
  assert.deepEqual(picked.exerciseMuscleOverrides["zottman thing"]?.primary, ["Forearms"]);
});

test("v218: the female figure has real shapes for every muscle, and the preview is only a picture", () => {
  const { front, back } = bodyDiagrams("female");
  const drawn = new Set([front, back].flatMap(({ diagram, mapping }) => diagram.muscles.map((shape) => mapping[shape.group])));
  for (const muscle of MUSCLE_GROUPS) assert.ok(drawn.has(muscle), muscle);
  for (const { diagram } of [front, back]) for (const shape of [...diagram.muscles, ...diagram.outline]) assert.match(shape.d, /^M[-\d. MLCZ]+Z$/);
  const html = renderToStaticMarkup(createElement(BodyCoverageMap, { coverage: [], bodyDiagram: "female" }));
  assert.doesNotMatch(html, /role="button"|tabindex/i);
});
