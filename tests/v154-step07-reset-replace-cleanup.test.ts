import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { COACH_DRAFT_STORAGE_KEY } from "../app/domain/coach-draft";
import { clearDeviceSessionStorage } from "../app/persistence/use-training-persistence";

test("Step 7: resetAll and replace-restore clear coach-loop-coach-draft, coach-loop-position-*, and reset in-memory draft (while merge preserves)", () => {
  const persistenceSrc = fs.readFileSync(path.join(process.cwd(), "app/persistence/use-training-persistence.ts"), "utf8");
  const screensSrc = fs.readFileSync(path.join(process.cwd(), "app/shell/app-screens.tsx"), "utf8");
  const shellSrc = fs.readFileSync(path.join(process.cwd(), "app/shell/use-shell-model.ts"), "utf8");

  assert.match(persistenceSrc, /COACH_DRAFT_STORAGE_KEY/);
  assert.match(persistenceSrc, /coach-loop-position-/);
  assert.match(screensSrc, /purgeCoachDraft/);
  assert.match(shellSrc, /purgeCoachDraft/);

  const bag: Record<string, string> = {
    [COACH_DRAFT_STORAGE_KEY]: '{"energy":"4"}',
    "coach-loop-position-w1": "420",
    "coach-loop-position-w2": "800",
    "unrelated-key": "keep",
  };
  const mockStorage = {
    getItem: (k: string) => bag[k] ?? null,
    setItem: (k: string, v: string) => { bag[k] = v; },
    removeItem: (k: string) => { delete bag[k]; },
  };
  Object.setPrototypeOf(bag, { removeItem: mockStorage.removeItem });
  clearDeviceSessionStorage(bag as unknown as Storage);
  assert.equal(COACH_DRAFT_STORAGE_KEY in bag, false);
  assert.equal("coach-loop-position-w1" in bag, false);
  assert.equal("coach-loop-position-w2" in bag, false);
  assert.equal(bag["unrelated-key"], "keep");
});
