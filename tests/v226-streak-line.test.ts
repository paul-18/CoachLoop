import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("v226: a streak of zero is not mentioned in the weekly goal window", () => {
  const source = readFileSync(new URL("../app/views/streak-goal-dialog.tsx", import.meta.url), "utf8");
  assert.match(source, /weeks > 0 \? `\$\{weeks\}-week streak · ` : ""/);
});
