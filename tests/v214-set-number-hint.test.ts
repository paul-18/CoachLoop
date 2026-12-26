import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { closeSetNumberTip, SetNumberTip } from "../app/views/set-number-tip";

test("v214: the arrow is drawn only on the set you are on", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const rules = css.match(/[^{}\n]*\.set-number-top::after/g) ?? [];
  assert.deepEqual(rules.map((rule) => rule.trim()), [".set-row.is-next .set-number-top::after"]);
});

test("v214: the tip is remembered as closed, also when the browser refuses storage", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const saved = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) } });
    closeSetNumberTip();
    assert.deepEqual([...saved], [["coach-loop-set-tip", "closed"]]);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("refused"); } });
    assert.doesNotThrow(closeSetNumberTip);
    assert.equal(renderToStaticMarkup(createElement(SetNumberTip, { workoutId: "one" })), "");
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original); else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
