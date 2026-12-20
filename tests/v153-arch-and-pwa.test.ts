import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("V153-1: WorkoutEditor and HyroxWorkout are lazy-loaded and decoupled from TodayView/HistoryView", () => {
  const root = process.cwd();
  const badges = fs.readFileSync(path.join(root, "app/views/workout-badges.tsx"), "utf8");
  const todayView = fs.readFileSync(path.join(root, "app/views/today-view.tsx"), "utf8");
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
