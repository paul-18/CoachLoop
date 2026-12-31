import assert from "node:assert/strict";
import test from "node:test";
import { formVideoUrl } from "../app/domain/form-video";

test("v246: the form link searches YouTube for the move's name and the word form", () => {
  const asked = (name: string) => { const url = new URL(formVideoUrl(name)); assert.equal(url.origin + url.pathname, "https://www.youtube.com/results"); assert.deepEqual([...url.searchParams.keys()], ["search_query"]); return url.searchParams.get("search_query"); };
  assert.equal(asked("90/90 Hip Switch"), "90/90 Hip Switch form");
  assert.equal(asked("  World's  Greatest Stretch "), "World's Greatest Stretch form");
  assert.equal(asked("Clean & Jerk #2 + 50%?"), "Clean & Jerk #2 + 50%? form");
  assert.equal(asked("Étirement du psoas"), "Étirement du psoas form");
  assert.equal(asked("Squat form"), "Squat form");
});
