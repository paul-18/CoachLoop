import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BodyCoverageMap } from "../app/views/body-coverage-map";

test("Step 25: BodyCoverageMap renders >=44px muscle chips and globals.css enforces landscape compaction & touch targets", () => {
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
  assert.match(html, /Select muscle group/);
  assert.match(html, /min-h-11[^>]*>Chest<\/button>/);
  assert.match(html, /min-h-11[^>]*>Lats<\/button>/);

  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /@media \(max-height: 460px\) and \(orientation: landscape\)/);
  assert.match(css, /\.demo-bar button \{ min-height: 44px; min-width: 44px;/);
  assert.match(css, /\[data-slot="alert-dialog-action"\]/);
});
