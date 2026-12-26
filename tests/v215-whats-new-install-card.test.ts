import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { APP_RELEASE, APP_VERSION, RELEASES_URL, WHATS_NEW } from "../app/app-release";
import { inIphoneBrowser, InstallCard, InstallSteps } from "../app/views/install-card";
import { SettingsAboutApp } from "../app/views/settings-about-app";

test("v215: What's new lists this version first, then the two before it, each in one short line", () => {
  const builds = WHATS_NEW.map((item) => Number(item.build.slice(1)));
  assert.equal(WHATS_NEW.length, 3);
  assert.equal(WHATS_NEW[0]!.build, APP_RELEASE, "every release updates the list");
  assert.deepEqual(builds, [...builds].sort((a, b) => b - a), "newest first");
  assert.equal(new Set(WHATS_NEW.map((item) => item.version)).size, 3, "a release that keeps its version number shares that line");
  assert.equal(WHATS_NEW[0]!.version, APP_VERSION);
  for (const { build: name, version, text } of WHATS_NEW) {
    assert.ok(text.length <= 90, `${name} is one short line`);
    assert.match(readFileSync(new URL(`../docs/releases/${name.toUpperCase()}-UPDATE-NOTES.md`, import.meta.url), "utf8"), new RegExp(`^# Coach Loop ${version.replaceAll(".", "\\.")} \\(build ${name}\\)`));
  }
});

test("v215: About shows the lines and opens GitHub outside the app", () => {
  const html = renderToStaticMarkup(createElement(SettingsAboutApp, { offlineReady: "ready", updateReady: false, release: null, demoActive: false }));
  for (const { version, text } of WHATS_NEW) assert.ok(html.includes(version) && html.includes(text.replaceAll("'", "&#x27;")), version);
  assert.match(html, new RegExp(`<a href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">`));
});

test("v215: only an iPhone or iPad browser counts, not the installed app, a Mac or Android", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const device = (value: object) => { Object.defineProperty(globalThis, "navigator", { configurable: true, value }); return inIphoneBrowser(); };
  try {
    assert.equal(device({ standalone: false, maxTouchPoints: 5 }), true);
    assert.equal(device({ standalone: true, maxTouchPoints: 5 }), false, "installed app");
    assert.equal(device({ standalone: false, maxTouchPoints: 0 }), false, "Mac");
    assert.equal(device({ maxTouchPoints: 5 }), false, "Android");
    assert.equal(renderToStaticMarkup(createElement(InstallCard, { hasLog: false, onBackup: () => {} })), "");
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original); else Reflect.deleteProperty(globalThis, "navigator");
  }
});

test("v215: someone with workouts in the browser is told to take a backup along", () => {
  const steps = (hasLog: boolean) => renderToStaticMarkup(createElement(InstallSteps, { hasLog, onBackup: () => {} }));
  assert.match(steps(true), /The new app starts empty\. Save a backup here first/);
  assert.match(steps(true), /<button[^>]*>Save a backup first<\/button>/);
  assert.doesNotMatch(steps(false), /<button|starts empty/);
});
