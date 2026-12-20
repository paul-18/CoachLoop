import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 22: Bodyweight Undo toast button has >= 44px hit area, Toaster expands stacked toasts, and suppressed Undo announces Kept the newer bodyweight entry", async () => {
  const sonnerSrc = fs.readFileSync(path.join(process.cwd(), "components/ui/sonner.tsx"), "utf8");
  const cssSrc = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(sonnerSrc, /visibleToasts=\{1\}/);
  assert.match(sonnerSrc, /min-h-11/);
  assert.match(cssSrc, /\[data-sonner-toaster\] \[data-button\] \{[^}]*min-height:\s*44px/);

  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { Toaster } = await import("../components/ui/sonner");
    const { useProgressActions } = await import("../app/shell/use-progress-actions");
    const { defaultState, localDate } = await import("../app/domain/training-types");

    const today = localDate();
    const older = { id: "bw-1", date: today, weight: 180, unit: "lb" as const, updatedAt: `${today}T08:00:00.000Z` };
    const newer = { id: "bw-2", date: today, weight: 181, unit: "lb" as const, updatedAt: `${today}T09:00:00.000Z` };

    let latestState = { ...defaultState(), bodyweightEntries: [older] } as import("../app/domain/training-types").TrainingState;
    let api: ReturnType<typeof useProgressActions> | null = null;

    const Harness = () => {
      const [s, setS] = React.useState(latestState);
      latestState = s;
      api = useProgressActions({
        setState: (updater) => setS((prev) => (typeof updater === "function" ? updater(prev) : updater)),
      });
      return React.createElement(Toaster, null);
    };

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(React.createElement(Harness));
    await until(() => api !== null);

    api!.deleteBodyweight(older);
    await until(() => [...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Undo"), "Undo toast visible");

    // Simulate newer same-day reading logged before clicking Undo
    api!.logBodyweight(newer.weight, newer.unit, newer.date);

    const undoBtn = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Undo");
    assert.ok(undoBtn);
    undoBtn.click();

    await until(() => document.body.textContent?.includes("Kept the newer bodyweight entry"), "Kept newer feedback announced");
    assert.equal(latestState.bodyweightEntries.length, 1);
    assert.equal(latestState.bodyweightEntries[0].weight, 181);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
