import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { activityTypeSvg, buildWorkoutItemFromCatalog, exerciseSvgUrl, findCatalogMatch, loadExerciseCatalog } from "../app/domain/exercise-catalog";
import type { CardioEntry } from "../app/domain/training-types";

const types: CardioEntry["activityType"][] = ["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"];

test("v169: every activity type has artwork on disk, and the new files are plain drawings", () => {
  for (const type of types) {
    const url = exerciseSvgUrl(activityTypeSvg(type));
    assert.ok(url && existsSync(`public/${url.split("?")[0]}`), type);
  }
  for (const name of ["hike", "grappling", "circuit", "other-activity", "back-extension-90"]) {
    const svg = readFileSync(`public/assets/exercises/${name}.svg`, "utf8");
    assert.doesNotMatch(svg, /<!DOCTYPE|<script|<foreignObject|<image|<style|href=|\son\w+=|url\(/i, name);
    assert.match(svg, /fill="currentColor"/);
  }
});

test("v169: common spellings find their artwork without changing the cached exercises.json", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(readFileSync("public/assets/exercises/exercises.json", "utf8"))) as typeof fetch;
  try {
    const catalog = await loadExerciseCatalog();
    for (const [name, slug] of [
      ["Rope Triceps Pushdown", "triceps-pushdown"],
      ["Farmer Carry", "farmers-carry"],
      ["Dumbbell Romanian Dead Lift", "dumbbell-romanian-deadlift"],
      ["90-Degree Back Extension Machine", "back-extension-90"],
      ["Back Extension", "back-extension"],
      ["Hike", "hike"],
    ]) assert.equal(findCatalogMatch(name, catalog)?.slug, slug, name);
    assert.equal(new Set(catalog.map((item) => item.slug)).size, catalog.length);
  } finally { globalThis.fetch = original; }
});

test("v169: the icon of a custom Time activity does not change its type", () => {
  const item = { id: "c1", slug: "football-soccer", name: "Futsal drills", category: "Activity", svg: "svgs/football-soccer.svg", trackingType: "time" as const, aliases: [] };
  const custom = buildWorkoutItemFromCatalog({ ...item, isCustom: true }, "lb", 90);
  assert.equal(custom.kind === "activity" && custom.activity.activityType, "other");
  const builtIn = buildWorkoutItemFromCatalog(item, "lb", 90);
  assert.equal(builtIn.kind === "activity" && builtIn.activity.activityType, "soccer");
});
