import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 26: disambiguates This week (Mon-Sun) vs Last 7 days, hides streak rule text on Today, and unifies Run naming", async () => {
  const { makeCardio, defaultState, makeWorkout, localDate } = await import("../app/domain/training-types");
  assert.equal(makeCardio("run").name, "Run");

  const dom = environment();
  let root: { unmount: () => void; render: (node: any) => void } | null = null;
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { TodayView } = await import("../app/views/today-view");
    const { ActivityBreakdown } = await import("../app/views/progress-view");

    const state = defaultState();
    const w = { ...makeWorkout("lb", 90, "Upper"), date: localDate(), status: "completed" as const, completedAt: new Date().toISOString() };
    state.workouts = [w];

    const container = document.getElementById("root")!;
    root = createRoot(container);
    root.render(
      React.createElement(TodayView, {
        state,
        onHyrox: () => {},
        onStartBlank: () => {},
        onQuickCardio: () => {},
        onImport: () => {},
        onCoach: () => {},
        onResume: () => {},
        onStartPlan: () => {},
        onReschedulePlan: () => {},
        onSkipPlan: () => {},
        onHistory: () => {},
        onBodyweightLog: () => {},
        onTrainingCalendar: () => {},
        syncStatus: "idle",
      } as any),
    );
    await until(() => container.querySelector('.week-row'));
    assert.match(container.querySelector(".week-row")!.getAttribute("aria-label")!, /^This week: \d of \d days/);
    assert.equal(container.querySelector(".week-row")!.textContent!.replace(/\d/g, ""), "MTWTFSS", "the row runs Monday to Sunday");
    assert.doesNotMatch(container.textContent ?? "", /Streak rule:/);
    assert.equal(container.querySelector(".today-streak-link")?.getAttribute("title"), null);

    root.render(React.createElement(ActivityBreakdown, { state }));
    await until(() => container.textContent?.includes("Last 7 days"));
    assert.match(container.textContent ?? "", /Last 7 days/);
    assert.doesNotMatch(container.textContent ?? "", /Last 7 days \(rolling\)/);

  } finally {
    root?.unmount();
    dom.window.close();
  }
});
