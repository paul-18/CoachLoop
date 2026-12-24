import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultState } from "../app/domain/training-types";
import { FirstSteps } from "../app/views/first-steps";

test("Step 29: FirstSteps welcome is trimmed to ~45 words and offers three ways in plus three quiet links", () => {
  const html = renderToStaticMarkup(
    createElement(FirstSteps, {
      state: defaultState(),
      view: "today",
      onBlank: () => {},
      onDemo: () => {},
      onRestore: () => {},
    }),
  );

  assert.deepEqual([...html.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]), ["Lifting", "Run, bike or sport", "I have a plan"]);
  const buttonMatches = [...html.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].map((m) => m[1].trim());
  assert.deepEqual(buttonMatches, ["See an example log", "Restore a backup", "Skip for now"]);

  const textOnly = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const words = textOnly.split(" ").filter(Boolean);
  assert.ok(words.length <= 60, `Expected <= 60 total words, got ${words.length}: ${textOnly}`);
});
