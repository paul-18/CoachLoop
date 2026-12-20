import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 12: TodayView deterministically selects newest non-skipped completed session across strip, weekly summary, and footer", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { TodayView } = await import("../app/views/today-view");
    const { defaultState, localDate } = await import("../app/domain/training-types");

    const today = localDate();
    const state = defaultState();

    const morningRun = {
      id: "w-run-am",
      date: today,
      timezone: "UTC",
      name: "Morning Run",
      status: "completed" as const,
      startedAt: `${today}T07:00:00.000Z`,
      completedAt: `${today}T07:30:00.000Z`,
      updatedAt: `${today}T07:30:00.000Z`,
      createdAt: `${today}T07:00:00.000Z`,
      exercises: [],
      cardio: [
        {
          id: "c-run",
          activityType: "run" as const,
          name: "Morning Run",
          plannedDurationMin: 30,
          actualDurationMin: 30,
          plannedDistanceKm: 5,
          actualDistanceKm: 5,
          ruckLoad: null,
          ruckLoadUnit: "lb" as const,
          averageHr: null,
          elevationM: null,
          pace: "",
          intensity: "",
          intervals: "",
          mobilityMoves: [],
          effort: "",
          notes: "",
          coachNotes: "",
          completed: true,
          completedAsPlanned: true,
          skipped: false,
          updatedAt: `${today}T07:30:00.000Z`,
        },
      ],
      notes: "",
      coachNotes: "",
      sessionRpe: "",
      isTemplate: false,
      skippedAt: null,
      skipReason: "",
      blockOrder: [],
      source: "manual" as const,
    };

    const afternoonBike = {
      id: "w-bike-pm",
      date: today,
      timezone: "UTC",
      name: "Afternoon Ride",
      status: "completed" as const,
      startedAt: `${today}T17:00:00.000Z`,
      completedAt: `${today}T17:45:00.000Z`,
      updatedAt: `${today}T17:45:00.000Z`,
      createdAt: `${today}T17:00:00.000Z`,
      exercises: [],
      cardio: [
        {
          id: "c-bike",
          activityType: "bike" as const,
          name: "Afternoon Ride",
          plannedDurationMin: 45,
          actualDurationMin: 45,
          plannedDistanceKm: 20,
          actualDistanceKm: 20,
          ruckLoad: null,
          ruckLoadUnit: "lb" as const,
          averageHr: null,
          elevationM: null,
          pace: "",
          intensity: "",
          intervals: "",
          mobilityMoves: [],
          effort: "",
          notes: "",
          coachNotes: "",
          completed: true,
          completedAsPlanned: true,
          skipped: false,
          updatedAt: `${today}T07:30:00.000Z`,
        },
      ],
      notes: "",
      coachNotes: "",
      sessionRpe: "",
      isTemplate: false,
      skippedAt: null,
      skipReason: "",
      blockOrder: [],
      source: "manual" as const,
    };

    const skippedSession = {
      ...morningRun,
      id: "w-skipped",
      name: "Skipped Stretch",
      completedAt: `${today}T18:00:00.000Z`,
      updatedAt: `${today}T18:00:00.000Z`,
      cardio: [
        {
          ...morningRun.cardio[0],
          id: "c-skip",
          name: "Skipped Stretch",
          completed: false,
          skipped: true,
        },
      ],
    };

    // workout-transitions prepends newest workouts at index 0
    state.workouts = [skippedSession, afternoonBike, morningRun];

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(TodayView, {
        state,
        demoActive: false,
        onStartBlank: () => {},
        onStartPlan: () => {},
        onOpenCoach: () => {},
        onOpenImport: () => {},
        onQuickLog: () => {},
        onHistory: () => {},
        onProgress: () => {},
        onReschedulePlan: () => {},
      } as any),
    );

    await until(() => container.textContent?.includes("Logged today"));
    const strip = container.querySelector('[data-v152="logged-today"]') ?? container;
    const stripText = strip.textContent ?? "";
    const fullText = container.textContent ?? "";

    // Weekly summary card no longer leaks Last: activity name
    assert.doesNotMatch(fullText, /Last:\s*Afternoon Ride/i);
    // Logged today strip must headline Afternoon Ride (not Morning Run!)
    assert.match(stripText, /Afternoon Ride/i);
    // Footer must NOT include Skipped Stretch
    assert.doesNotMatch(fullText, /Skipped Stretch/i);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
