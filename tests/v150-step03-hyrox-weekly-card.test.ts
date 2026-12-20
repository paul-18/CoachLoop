import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_WEEKLY_CARDS } from "../app/domain/display-preferences";
import { hyroxPreset, HYROX_SEASON, type HyroxSession } from "../app/domain/hyrox";
import { defaultState, localDate, makeWorkout } from "../app/domain/training-types";
import { weeklyCards } from "../app/domain/weekly-cards";

function makeHyroxSession(): HyroxSession {
  return {
    version: 1,
    division: "men_open",
    season: HYROX_SEASON,
    segments: hyroxPreset("men_open"),
    runningSince: null,
    segmentElapsedMs: 0,
    started: true,
    modified: false,
    paused: false,
    endedEarly: false,
  };
}

test("HIGH A-S-1: default weeklyCards (undefined) does not force-append hyrox when recent HYROX workout exists", () => {
  const state = defaultState();
  state.settings.weeklyCards = undefined;

  const hyroxWorkout = {
    ...makeWorkout("lb", 90, "HYROX Sim"),
    date: localDate(),
    status: "completed" as const,
    completedAt: new Date().toISOString(),
    exercises: [],
    cardio: [],
    blockOrder: [],
    hyrox: makeHyroxSession(),
  };
  state.workouts = [hyroxWorkout];

  const cards = weeklyCards(state);
  assert.deepEqual(
    cards.map((c) => c.id),
    DEFAULT_WEEKLY_CARDS,
  );
  assert.equal(cards.some((c) => c.id === "hyrox"), false);
});

test("HIGH A-S-1: explicitly enabling hyrox in weeklyCards still renders the HYROX card", () => {
  const state = defaultState();
  state.settings.weeklyCards = ["strength", "hyrox"];

  const hyroxWorkout = {
    ...makeWorkout("lb", 90, "HYROX Sim"),
    date: localDate(),
    status: "completed" as const,
    completedAt: new Date().toISOString(),
    exercises: [],
    cardio: [],
    blockOrder: [],
    hyrox: makeHyroxSession(),
  };
  state.workouts = [hyroxWorkout];

  const cards = weeklyCards(state);
  assert.deepEqual(cards.map((c) => c.id), ["strength", "hyrox"]);
  const hyroxCard = cards.find((c) => c.id === "hyrox");
  assert.ok(hyroxCard);
  assert.equal(hyroxCard.value, "1");
  assert.equal(hyroxCard.empty, false);
});
