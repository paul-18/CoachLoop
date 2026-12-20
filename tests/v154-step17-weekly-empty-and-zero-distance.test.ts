import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 17: ActivityBreakdown distinguishes 3 empty states and weeklyCards avoids 0 km on no-distance runs", async () => {
  const { weeklyCards } = await import("../app/domain/weekly-cards");
  const { defaultState, localDate, makeCardio, makeWorkout } = await import("../app/domain/training-types");

  const today = localDate();

  // 1. No-distance 20-min run -> must NOT display "0 km"
  const runState = defaultState();
  const runWorkout = makeWorkout("lb", 90, "Easy Run");
  runWorkout.status = "completed";
  runWorkout.date = today;
  runWorkout.exercises = [];
  const run = makeCardio("run", "Easy Run");
  run.completed = true;
  run.actualDurationMin = 20;
  run.plannedDurationMin = null;
  run.actualDistanceKm = null;
  run.plannedDistanceKm = null;
  runWorkout.cardio = [run];
  runState.workouts = [runWorkout];

  const runCards = weeklyCards(runState);
  const runCard = runCards.find((c) => c.id === "run");
  assert.ok(runCard && !runCard.empty);
  assert.doesNotMatch(runCard.value, /^0\s*km$/i);
  assert.match(`${runCard.value} ${runCard.detail}`, /20\s*min|—/i);

  // 2. HYROX-only week with default cards (HYROX card off) -> State 3 message
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { ActivityBreakdown } = await import("../app/views/progress-view");

    const hyroxState = defaultState();
    const hyroxWorkout = makeWorkout("lb", 90, "HYROX Simulation");
    hyroxWorkout.status = "completed";
    hyroxWorkout.date = today;
    hyroxWorkout.exercises = [];
    hyroxWorkout.cardio = [];
    hyroxWorkout.hyrox = {
      preset: "full",
      started: true,
      modified: false,
      paused: false,
      endedEarly: false,
      runningSince: null,
      segmentElapsedMs: 0,
      segments: [{ id: "s1", label: "Run 1", splitMs: 240000, corrected: false }],
    } as any;
    hyroxState.workouts = [hyroxWorkout];

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(React.createElement(ActivityBreakdown, { state: hyroxState }));
    await until(() => container.textContent?.includes("Last 7 days"));
    assert.match(container.textContent ?? "", /You trained in the last 7 days\. No results match your selected cards/i);
    assert.match(container.textContent ?? "", /HYROX/i);

    // Toggling HYROX card on shows the HYROX card
    hyroxState.settings.weeklyCards = ["strength", "hyrox"];
    root.render(React.createElement(ActivityBreakdown, { state: hyroxState }));
    await until(() => container.textContent?.includes("1 session"));
    assert.match(container.textContent ?? "", /HYROX/i);

    // No cards selected -> State 1
    hyroxState.settings.weeklyCards = [];
    root.render(React.createElement(ActivityBreakdown, { state: hyroxState }));
    await until(() => container.textContent?.includes("No cards selected"));
    assert.match(container.textContent ?? "", /No cards selected/i);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
