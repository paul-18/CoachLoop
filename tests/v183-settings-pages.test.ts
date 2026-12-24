import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { showsHyroxOnToday } from "../app/domain/display-preferences";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { defaultState, makeWorkout, type TrainingState } from "../app/domain/training-types";
import { backupAge } from "../app/views/settings-backup";
import { SettingsView, type SettingsPage } from "../app/views/settings-view";

const show = (state: TrainingState, startPage?: SettingsPage, demoActive = false) => renderToStaticMarkup(createElement(SettingsView, { state, canonicalState: state, setState: () => {}, onResolveConflict: async () => {}, onRestoreBackup: async () => {}, onReset: async () => {}, offlineReady: "ready", updateReady: false, demoActive, startPage, onEnterDemo: () => {} }));

test("v183: Settings opens on a short list, and every old setting has a page", () => {
  const list = show(defaultState());
  assert.equal(list.match(/class="settings-row"/g)?.length, 8);
  assert.doesNotMatch(list, /<input|<details/, "nothing to edit on the front list");
  const homes: Record<SettingsPage, string[]> = {
    goals: ["Training goals", "Add goal", "Event name", "Period name"],
    you: ["Coach profile", "Use starter guidance", "Equipment", "Time available", "Restrictions"],
    defaults: ["Default unit", "Default rest", "Pound bar weight", "Default weight step (kg)", "Sound when rest ends", "Flash the screen instead"],
    exercises: ["Muscles for each exercise", "Exercise names", "Add a test"],
    colors: ["App accent color", "Body picture", "Exercise pictures"],
    visible: ["Show HYROX simulation on Today", "Quick-log activities", "Restore default shortcuts"],
    backup: ["Download full backup", "Restore a backup", "Check a saved backup", "Automatic copies", "Export for spreadsheets", "Erase this device"],
    about: ["Check updates", "Install on iPhone", "Explore a sample log", "Free up space", "Ready to use offline"],
  };
  for (const [page, texts] of Object.entries(homes)) {
    const markup = show(defaultState(), page as SettingsPage);
    for (const text of texts) assert.ok(markup.includes(text), `${page}: ${text}`);
    assert.match(markup, /class="settings-back"/);
  }
});

test("v183: the backup card says when, and what changed since", () => {
  const today = "2026-12-24";
  const state = defaultState();
  const done = (completedAt: string) => ({ ...makeWorkout("lb", 90), status: "completed" as const, completedAt, createdAt: completedAt, updatedAt: completedAt });
  assert.deepEqual(backupAge(state, today), { title: "No backup yet", note: "Your log is saved only on this device" });
  const log = { ...state, workouts: [done("2026-12-20T12:00:00.000Z"), done("2026-12-23T12:00:00.000Z")] };
  assert.equal(backupAge(log, today).note, "2 workouts saved only on this device");
  const at = (lastBackupAt: string) => backupAge({ ...log, settings: { ...log.settings, lastBackupAt } }, today);
  assert.deepEqual(at("2026-12-21T12:00:00.000Z"), { title: "Last backup 3 days ago", note: "1 workout since then" });
  assert.deepEqual(at("2026-12-23T18:00:00.000Z"), { title: "Last backup yesterday", note: "No new workouts since then" });
  assert.equal(at("2026-12-24T18:00:00.000Z").title, "Backed up today");
  assert.equal(at("not a date").title, "No backup yet");
});

test("v183: HYROX stays off Today until it is used or turned on, and a choice always wins", () => {
  const state = defaultState(), used = { ...state, workouts: [makeHyroxWorkout("men_open")] };
  assert.equal(showsHyroxOnToday(state), false);
  assert.equal(showsHyroxOnToday(used), true);
  assert.equal(showsHyroxOnToday({ ...used, settings: { ...used.settings, showHyroxOnToday: false } }), false);
  assert.equal(showsHyroxOnToday({ ...state, settings: { ...state.settings, showHyroxOnToday: true } }), true);
});

test("v183: demo mode cannot save, restore or erase from any page", () => {
  assert.match(show(defaultState(), undefined, true), /<button[^>]*disabled=""[^>]*aria-label="Download full backup"|<button[^>]*aria-label="Download full backup"[^>]*disabled=""/);
  const backup = show(defaultState(), "backup", true);
  for (const label of ["Restore a backup", "Check a saved backup", "Erase this device"]) assert.match(backup, new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${label}`), label);
});

test("v188: Update on Today opens the page that has the restart button", () => {
  const state = defaultState();
  const props = { state, canonicalState: state, setState: () => {}, onResolveConflict: () => {}, openSection: "about", updateReady: true, offlineReady: "ready", release: "v188", onCheckUpdates: async () => "update-ready", onApplyUpdate: async () => {} };
  assert.match(renderToStaticMarkup(createElement(SettingsView, props as unknown as Parameters<typeof SettingsView>[0])), /Restart to update/);
  assert.match(readFileSync(new URL("../app/shell/app-screens.tsx", import.meta.url), "utf8"), /onOpenUpdate=\{\(\) => openSettingsSection\("about"\)\}/);
});
