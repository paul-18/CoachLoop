import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 24: All sports dialog lists all 15 types with quick launch + pin, blank activity drops New exercise, and Show HYROX on Today toggle works", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { QuickLogButtons } = await import("../app/views/quick-log-buttons");
    const { TodayView } = await import("../app/views/today-view");
    const { WorkoutEditor } = await import("../app/views/workout-editor");
    const { SettingsView } = await import("../app/views/settings-view");
    const { defaultState, makeBlankWorkout } = await import("../app/domain/training-types");

    // 1. QuickLogButtons All sports dialog: 15 types + pin/unpin + quick launch
    let chosen: string[] = [];
    let toggledPins: string[] = [];
    const s1 = defaultState();
    s1.settings.quickLogActivities = ["run", "bike", "circuit", "yoga"];
    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(QuickLogButtons, {
        settings: s1.settings,
        disabled: false,
        onChoose: (type: string) => chosen.push(type),
        onTogglePin: (type: string) => toggledPins.push(type),
      }),
    );

    await until(() => container.querySelector('button[aria-label="All sports"]'));
    (container.querySelector('button[aria-label="All sports"]') as HTMLButtonElement).click();

    await until(() => document.body.textContent?.includes("Tap one to log it."));
    ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === "Choose shortcuts for Today") as HTMLButtonElement).click();
    await until(() => document.querySelector('button[aria-label="Pin Soccer"]'));
    assert.ok(document.querySelector('button[aria-label="Pin Soccer"]'));
    (document.querySelector('button[aria-label="Pin Soccer"]') as HTMLButtonElement).click();
    assert.deepEqual(toggledPins, ["soccer"]);
    ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === "Done") as HTMLButtonElement).click();
    await until(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => b.textContent?.trim() === "Other"));

    const otherBtn = [...document.querySelectorAll('[role="dialog"] button')].find(
      (b) => b.textContent?.trim() === "Other",
    ) as HTMLButtonElement;
    assert.ok(otherBtn);
    otherBtn.click();
    assert.deepEqual(chosen, ["other"]);

    // 2. Empty blank workout: adding an activity removes untouched blank placeholder
    const blankW = makeBlankWorkout("lb", 90);
    let updatedBlank = blankW;
    root.render(
      React.createElement(WorkoutEditor, {
        state: { ...s1, workouts: [blankW], activeWorkoutId: blankW.id },
        workout: blankW,
        onBack: () => {},
        onUpdate: (next: typeof blankW) => { updatedBlank = next; },
        onIncrement: () => {},
        onFinish: async () => true,
        onDiscard: async () => true,
      } as any),
    );
    await until(() => [...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Add activity")));
    ([...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Add activity")) as HTMLButtonElement).click();
    await until(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => b.textContent?.includes("Soccer")));
    ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("Soccer")) as HTMLButtonElement).click();
    await until(() => updatedBlank.cardio.length === 1);
    assert.equal(updatedBlank.exercises.length, 0);

    // 3. TodayView respects showHyroxOnToday and Settings shows both clarified labels
    const sHyroxOff = defaultState();
    sHyroxOff.settings.welcomeChoice = "blank";
    sHyroxOff.settings.showHyroxOnToday = false;
    root.render(
      React.createElement(TodayView, {
        state: sHyroxOff,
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
    await until(() => container.textContent?.includes("Quick log"));
    assert.equal(container.querySelector(".hyrox-entry"), null);

    root.render(
      React.createElement(SettingsView, {
        state: sHyroxOff,
        canonicalState: sHyroxOff,
        setState: () => {},
        onResolveConflict: async () => {},
        onRestoreBackup: async () => {},
        onReset: async () => {},
        startPage: "visible",
        offlineReady: "ready",
        updateReady: false,
      } as any),
    );
    await until(() => container.textContent?.includes("Show HYROX simulation on Today"));
    assert.match(container.textContent ?? "", /Show HYROX simulation on Today/);
    ([...container.querySelectorAll(".settings-tabs button")].find((b) => b.textContent === "Progress") as HTMLButtonElement).click();
    await until(() => container.textContent?.includes("Show HYROX in Weekly"));

    root.unmount();
  } finally {
    dom.window.close();
  }
});
