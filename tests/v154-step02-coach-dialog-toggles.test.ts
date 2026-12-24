import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 2: CoachDialog What is included toggles persist includeSections to draft and preview across modes", async () => {
  for (const planKind of ["single", "multi_day", "templates"] as const) {
    const dom = environment();
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { defaultCoachDraft } = await import("../app/domain/coach-draft");
    const { defaultState } = await import("../app/domain/training-types");
    const { CoachDialog } = await import("../app/views/coach-dialog");

    const state = defaultState();
    state.goals = ["Squat 405 lb"];
    let latestDraft = defaultCoachDraft();
    latestDraft.planKind = planKind;
    const container = document.getElementById("root")!;
    const root = createRoot(container);

    const Harness = () => {
      const [draft, setDraft] = React.useState(latestDraft);
      const handleDraftChange: React.Dispatch<React.SetStateAction<typeof draft>> = (update) => {
        setDraft((prev) => {
          const next = typeof update === "function" ? update(prev) : update;
          latestDraft = next;
          return next;
        });
      };
      return React.createElement(CoachDialog, {
        open: true,
        initialPlanKind: planKind,
        onOpenChange: () => {},
        state,
        draft,
        onDraftChange: handleDraftChange,
        onRemember: () => {},
        onMarkSent: () => {},
      });
    };

    try {
      root.render(React.createElement(Harness));
      await until(() => document.querySelector('[role="dialog"]'), `dialog opens for ${planKind}`);
      const goalsCheckbox = [...document.querySelectorAll('[role="dialog"] label')].find((el) =>
        el.textContent?.includes("Goals"),
      )?.querySelector('[role="checkbox"]') as HTMLElement | undefined;
      assert.ok(goalsCheckbox, `Goals checkbox found for ${planKind}`);
      goalsCheckbox.click();
      await until(() => latestDraft.includeSections.goals === false, `includeSections.goals updates to false in ${planKind}`);
      const pre = [...document.querySelectorAll('[role="dialog"] pre')].at(-1);
      assert.ok(pre && !pre.textContent?.includes("GOALS — RANKED IN PRIORITY ORDER"), `preview omits GOALS in ${planKind}`);
    } finally {
      root.unmount();
      dom.window.close();
    }
  }
});
