import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 9: CoachDialog Copy advances active since/sinceAt to the new stampedAt cutoff", async () => {
  const dom = environment();
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { defaultCoachDraft } = await import("../app/domain/coach-draft");
  const { defaultState, localDate } = await import("../app/domain/training-types");
  const { CoachDialog } = await import("../app/views/coach-dialog");

  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async () => {} },
  });

  const today = localDate();
  const oldCutoff = "2026-12-20T01:00:00.000Z";
  const state = defaultState();
  state.settings.lastCoachBriefAt = oldCutoff;

  let latestDraft: import("../app/domain/coach-draft").CoachDraft = {
    ...defaultCoachDraft(today),
    mode: "continue",
    since: today,
    sinceAt: oldCutoff,
  };
  let markedAt: string | undefined;

  const root = createRoot(document.getElementById("root")!);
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
      initialPlanKind: "single",
      onOpenChange: () => {},
      state,
      draft,
      onDraftChange: handleDraftChange,
      onRemember: () => {},
      onMarkSent: (stampedAt?: string) => { markedAt = stampedAt ?? new Date().toISOString(); },
    });
  };

  try {
    root.render(React.createElement(Harness));
    await until(() => Boolean([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("Copy recent update"))), "copy button visible");
    const copyBtn = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("Copy recent update")) as HTMLButtonElement;
    copyBtn.click();
    await until(() => Boolean(markedAt), "onMarkSent called");
    assert.equal(latestDraft.sinceAt, markedAt);
    assert.ok(latestDraft.sinceAt && latestDraft.sinceAt > oldCutoff, `Expected sinceAt > ${oldCutoff}, got ${latestDraft.sinceAt}`);
  } finally {
    root.unmount();
    dom.window.close();
  }
});
