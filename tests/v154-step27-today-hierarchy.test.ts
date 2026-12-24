import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 27: Today highlights scheduled-today Start <name> with split override note and elevates second-session after morning completion", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { TodayView } = await import("../app/views/today-view");
    const { defaultState, localDate, makeWorkout } = await import("../app/domain/training-types");

    const today = localDate();
    const tpl = { ...makeWorkout("lb", 90, "Lower Split"), id: "tpl-lower", status: "planned" as const, isTemplate: true };
    const scheduled = { ...makeWorkout("lb", 90, "Speed Session"), id: "plan-today", date: today, status: "planned" as const, isTemplate: false };

    const state1 = defaultState();
    state1.workouts = [tpl, scheduled];
    state1.settings.splitRotation = { templateIds: [tpl.id], lastCompletedTemplateId: null };

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(TodayView, {
        state: state1,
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
    await until(() => container.querySelector('[aria-label="Start Speed Session"]')?.textContent?.includes("Start workout"));
    assert.match(container.textContent ?? "", /comes before your next split day \(Lower Split\)/);
    const heroStart = container.querySelector('.today-hero-card [data-primary-start="true"]');
    assert.ok(heroStart?.className.includes("today-main-button"));

    // After morning completion with no scheduled-today remaining: two-a-day second session is primary above split
    const completedMorning = { ...makeWorkout("lb", 90, "Morning Lift"), id: "w-am", date: today, status: "completed" as const, completedAt: new Date().toISOString() };
    const state2 = defaultState();
    state2.workouts = [completedMorning, tpl];
    state2.settings.splitRotation = { templateIds: [tpl.id], lastCompletedTemplateId: null };

    root.render(
      React.createElement(TodayView, {
        state: state2,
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
    await until(() => container.querySelector('[data-v154="two-a-day-primary"]'));
    const twoADay = container.querySelector('[data-v154="two-a-day-primary"]')!;
    const splitCard = container.querySelector(".split-next-card")!;
    assert.ok(twoADay.compareDocumentPosition(splitCard) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok(splitCard.className.includes("today-split-secondary"));

    root.unmount();
  } finally {
    dom.window.close();
  }
});
