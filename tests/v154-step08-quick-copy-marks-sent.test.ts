import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 8: 1-tap Copy for AI stamps lastCoachBriefAt and remembers check-in on success, skips on failure and in demo mode", async () => {
  const dom = environment();
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { defaultCoachDraft } = await import("../app/domain/coach-draft");
  const { defaultState } = await import("../app/domain/training-types");
  const { CoachView } = await import("../app/views/coach-view");

  let clipboardShouldSucceed = true;
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async () => {
        if (!clipboardShouldSucceed) throw new Error("blocked");
      },
    },
  });

  const root = createRoot(document.getElementById("root")!);
  let markSentCalls = 0;
  let rememberCalls = 0;

  try {
    root.render(
      React.createElement(CoachView as unknown as React.ComponentType<Record<string, unknown>>, {
        state: defaultState(),
        demoActive: false,
        draft: defaultCoachDraft(),
        onDraftChange: () => {},
        onClearDraft: () => {},
        onBuild: () => {},
        onImport: () => {},
        onMarkSent: () => { markSentCalls += 1; },
        onRememberCheckIn: () => { rememberCalls += 1; },
      }),
    );

    await until(
      () => Boolean([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Copy for AI"))),
      "Copy for AI button exists",
    );
    const copyBtn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Copy for AI")) as HTMLButtonElement;

    clipboardShouldSucceed = false;
    copyBtn.click();
    await until(() => Boolean(document.querySelector('[role="dialog"]')), "manual copy dialog opens on failed clipboard");
    assert.equal(markSentCalls, 0, "failed copy must not advance lastCoachBriefAt");
    assert.equal(rememberCalls, 0, "failed copy must not remember check-in");

    clipboardShouldSucceed = true;
    copyBtn.click();
    await until(() => markSentCalls === 1 && rememberCalls === 1, "successful 1-tap copy marks sent and remembers check-in");

    // Demo mode must never persist
    markSentCalls = 0;
    rememberCalls = 0;
    root.render(
      React.createElement(CoachView as unknown as React.ComponentType<Record<string, unknown>>, {
        state: defaultState(),
        demoActive: true,
        draft: defaultCoachDraft(),
        onDraftChange: () => {},
        onClearDraft: () => {},
        onBuild: () => {},
        onImport: () => {},
        onMarkSent: () => { markSentCalls += 1; },
        onRememberCheckIn: () => { rememberCalls += 1; },
      }),
    );
    await new Promise((r) => setTimeout(r, 40));
    const demoBtn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Copy for AI")) as HTMLButtonElement;
    demoBtn.click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(markSentCalls, 0, "demo mode must not call onMarkSent");
    assert.equal(rememberCalls, 0, "demo mode must not call onRememberCheckIn");
  } finally {
    root.unmount();
    dom.window.close();
  }
});
