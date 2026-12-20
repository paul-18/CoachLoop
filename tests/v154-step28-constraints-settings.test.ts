import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 28: Settings Training constraints edits state.settings.coachCheckIn and populates Coach briefs immediately", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { SettingsView } = await import("../app/views/settings-view");
    const { defaultCoachDraft, resolveCoachOptionsFromDraft } = await import("../app/domain/coach-draft");
    const { buildCoachPrompt } = await import("../app/interchange/coach-export");
    const { defaultState, localDate } = await import("../app/domain/training-types");

    const today = localDate();
    let latestState = defaultState();
    const container = document.getElementById("root")!;
    const root = createRoot(container);

    const Harness = () => {
      const [s, setS] = React.useState(latestState);
      latestState = s;
      return React.createElement(SettingsView, {
        state: s,
        canonicalState: s,
        setState: setS,
        onResolveConflict: async () => {},
        onRestoreBackup: async () => {},
        onReset: async () => {},
        syncStatus: "idle",
        syncFailure: null,
        onRetrySync: () => {},
        lastSyncedAt: null,
        offlineReady: "ready",
        updateReady: false,
      } as any);
    };

    root.render(React.createElement(Harness));
    await until(() => container.querySelector("#training-constraints"));

    const setField = (labelText: string, value: string) => {
      const label = [...container.querySelectorAll("#training-constraints label")].find((el) =>
        el.textContent?.includes(labelText),
      );
      const input = label?.querySelector("input") as HTMLInputElement;
      assert.ok(input, labelText);
      const desc = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!;
      desc.set!.call(input, value);
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    };

    setField("Equipment", "Kettlebells only");
    setField("Time available", "35 min");
    setField("Restrictions", "No heavy squats");

    await until(() => latestState.settings.coachCheckIn.restrictions === "No heavy squats");

    const brief = buildCoachPrompt(
      latestState,
      resolveCoachOptionsFromDraft(defaultCoachDraft(today), latestState, today),
      today,
    );
    assert.match(brief, /- Equipment: Kettlebells only/);
    assert.match(brief, /- Time available: 35 min/);
    assert.match(brief, /- Restrictions: No heavy squats/);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
