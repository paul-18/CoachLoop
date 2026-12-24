import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BodyCoverageMap } from "../app/views/body-coverage-map";

test("Step 25: BodyCoverageMap can be used by tap and keyboard, its list has >=44px rows, and globals.css enforces landscape compaction & touch targets", () => {
  const html = renderToStaticMarkup(
    createElement(BodyCoverageMap, {
      coverage: [
        { muscle: "Chest", effectiveSets: 6, days: 2 },
        { muscle: "Lats", effectiveSets: 8, days: 3 },
      ],
      selected: "Chest",
      onSelect: () => {},
    }),
  );
  assert.match(html, /role="button" tabindex="0" aria-pressed="true" aria-label="Show Chest coverage"/);
  assert.match(html, /aria-label="Show Lats coverage"/);

  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /\.coverage-list button, \.range-switch button \{ min-height: 44px; \}/);
  assert.match(css, /@media \(max-height: 460px\) and \(orientation: landscape\)/);
  assert.match(css, /\.demo-bar button \{ min-height: 44px; min-width: 44px;/);
  assert.match(css, /\[data-slot="alert-dialog-action"\]/);
});
