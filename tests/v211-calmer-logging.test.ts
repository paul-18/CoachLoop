import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { APP_RELEASE, APP_VERSION, APP_VERSION_SHORT } from "../app/app-release";
import { SettingsAboutApp } from "../app/views/settings-about-app";

test("v211: the app shows the short version, and About keeps the full one", () => {
  assert.match(APP_VERSION_SHORT, /^\d+\.\d+$/);
  assert.ok(APP_VERSION.startsWith(APP_VERSION_SHORT));
  const html = renderToStaticMarkup(createElement(SettingsAboutApp, { offlineReady: "ready", updateReady: false, release: null, demoActive: false }));
  assert.ok(html.includes(`Coach Loop ${APP_VERSION_SHORT}</h2>`));
  assert.ok(html.includes(`Version ${APP_VERSION} · build ${APP_RELEASE.slice(1)}`));
});
