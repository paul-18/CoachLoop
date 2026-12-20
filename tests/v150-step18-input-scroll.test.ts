import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("Step 18: .set-input is position: relative and app-screens avoids scrollBy/reanchor reflow while input is focused", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /\.set-input\s*\{\s*position:\s*relative;\s*\}/);

  const appScreens = fs.readFileSync(path.join(process.cwd(), "app/shell/app-screens.tsx"), "utf8");
  assert.match(appScreens, /if\s*\(hasFocusedField\(\)\)\s*return;/);
  assert.doesNotMatch(appScreens, /window\.scrollBy\(0,\s*0\)/);
});
