import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("v216: the arrow beside the set number is tiny, a little away from it, and stops before the weight box", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const rule = /\.set-row\.is-next \.set-number-top::after \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /width:3px; height:3px;/);
  assert.match(rule, /left:min\(100% \+ 8px, 50% \+ 20\.5px\);/);
});
