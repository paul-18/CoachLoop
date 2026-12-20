import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 11: SessionReceiptCard shows completed cardio when strength is skipped and surfaces cardio in mixed sessions", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { SessionReceiptCard } = await import("../app/views/session-receipt");
    const { makeExercise, makeSet } = await import("../app/domain/training-types");

    const skippedBench = {
      ...makeExercise("lb", 90, "Bench Press"),
      sets: [makeSet("lb", { actualWeight: 185, plannedWeight: 185, loadType: "weighted", plannedReps: "5", actualReps: "5", completed: false, skipped: true })],
    };
    const doneBench = {
      ...makeExercise("lb", 90, "Bench Press"),
      sets: [makeSet("lb", { actualWeight: 185, plannedWeight: 185, loadType: "weighted", plannedReps: "5", actualReps: "5", completed: true, skipped: false })],
    };

    const completedRun = {
      id: "run-1",
      activityType: "run" as const,
      name: "Easy Run",
      completed: true,
      skipped: false,
      plannedDurationMin: 20,
      actualDurationMin: 33,
      plannedDistanceKm: 3,
      actualDistanceKm: 5.2,
      notes: "",
    };

    const mountAndRead = async (workout: any) => {
      const container = dom.window.document.createElement("div");
      dom.window.document.body.appendChild(container);
      const root = createRoot(container);
      root.render(
        React.createElement(SessionReceiptCard, {
          receipt: {
            workout,
            unit: "lb",
            prCount: 0,
            prLabels: [],
            streakWeeks: 2,
          },
          onDismiss: () => {},
        }),
      );
      await until(() => container.textContent && container.textContent.includes("Session saved"));
      const text = container.textContent ?? "";
      root.unmount();
      container.remove();
      return text;
    };

    // 1. Skipped strength + completed cardio
    const hybridSkippedText = await mountAndRead({
      id: "w-hybrid-skip",
      date: "2026-12-10",
      name: "Hybrid Session",
      status: "completed",
      exercises: [skippedBench],
      cardio: [completedRun],
    });
    assert.match(hybridSkippedText, /33\s*min/i);
    assert.match(hybridSkippedText, /5\.2\s*km/i);
    assert.doesNotMatch(hybridSkippedText, /0 done/i);

    // 2. Mixed completed strength + completed cardio
    const mixedText = await mountAndRead({
      id: "w-mixed",
      date: "2026-12-10",
      name: "Mixed Session",
      status: "completed",
      exercises: [doneBench],
      cardio: [completedRun],
    });
    assert.match(mixedText, /925\s*lb/i);
    assert.match(mixedText, /1 done/i);
    assert.match(mixedText, /33\s*min/i);
    assert.match(mixedText, /5\.2\s*km/i);

    // 3. Pure cardio
    const pureCardioText = await mountAndRead({
      id: "w-cardio",
      date: "2026-12-10",
      name: "Pure Run",
      status: "completed",
      exercises: [],
      cardio: [completedRun],
    });
    assert.match(pureCardioText, /33\s*min/i);
    assert.match(pureCardioText, /5\.2\s*km/i);

    // 4. HYROX
    const hyroxText = await mountAndRead({
      id: "w-hyrox",
      date: "2026-12-10",
      name: "HYROX",
      status: "completed",
      exercises: [],
      cardio: [],
      hyrox: {
        preset: "full",
        segments: [
          { id: "s1", label: "Run 1", splitMs: 240000 },
          { id: "s2", label: "SkiErg", splitMs: null },
        ],
      },
    });
    assert.match(hyroxText, /1\/2 done/i);
  } finally {
    dom.window.close();
  }
});
