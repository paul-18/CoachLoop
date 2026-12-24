import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("V153-1: WorkoutEditor and HyroxWorkout are lazy-loaded and decoupled from TodayView/HistoryView", () => {
  const root = process.cwd();
  const badges = fs.readFileSync(path.join(root, "app/views/workout-badges.tsx"), "utf8");
  const todayView = ["today-view", "import-workout-dialog", "skip-workout-dialog", "coach-dialog", "plan-preview"].map((name) => fs.readFileSync(path.join(root, `app/views/${name}.tsx`), "utf8")).join("\n");
  const historyView = fs.readFileSync(path.join(root, "app/views/history-view.tsx"), "utf8");
  const workoutScreen = fs.readFileSync(path.join(root, "app/shell/workout-screen.tsx"), "utf8");

  assert.match(badges, /export function CoachCue/);
  assert.match(badges, /export function WorkoutVolume/);
  assert.doesNotMatch(todayView, /from ["']\.\/workout-editor["']/);
  assert.doesNotMatch(historyView, /from ["']\.\/workout-editor["']/);
  assert.match(workoutScreen, /lazy\(\(\)\s*=>\s*import\(["']\.\.\/views\/workout-editor["']\)/);
  assert.match(workoutScreen, /lazy\(\(\)\s*=>\s*import\(["']\.\.\/views\/hyrox-ui["']\)/);
  assert.match(workoutScreen, /<Suspense\b/);
});

test("V153-2: index.html links deterministic iOS apple-touch-startup-image splash PNGs", () => {
  const root = process.cwd();
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const links = [...html.matchAll(/<link[^>]+rel="apple-touch-startup-image"[^>]+href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 7, `Expected >= 7 splash links, got ${links.length}`);
  for (const href of links) {
    const filePath = path.join(root, "public", href.replace(/^\.\//, ""));
    assert.ok(fs.existsSync(filePath), `Missing splash file ${filePath}`);
    const header = fs.readFileSync(filePath).subarray(0, 8);
    assert.deepEqual([...header], [137, 80, 78, 71, 13, 10, 26, 10], `${filePath} must be a valid PNG`);
  }
});
