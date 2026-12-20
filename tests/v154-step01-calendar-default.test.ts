import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { defaultState } from "../app/domain/training-types";
import { ProgressView } from "../app/views/progress-view";

test("Step 1: Calendar tab renders calendar grid directly on a fresh log without Modify Progress", () => {
  const html = renderToStaticMarkup(
    createElement(ProgressView, {
      state: defaultState(),
      initialTab: "calendar",
      onUpdateSettings: () => {},
      onLogBodyweight: () => {},
      onSaveWaist: () => {},
      onChangeActivityType: () => {},
    } as unknown as Parameters<typeof ProgressView>[0]),
  );
  assert.doesNotMatch(html, /No sections are currently enabled for this tab/);
  assert.match(html, /class="activity-calendar"/);
  assert.match(html, /calendar-day/);
});
