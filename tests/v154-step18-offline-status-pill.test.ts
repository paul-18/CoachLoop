import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 18: useOfflineStatus tracks online/offline events with cleanup and OfflineStatusPill renders compact accessible pill", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const offlineHookMod = await import("../app/pwa/use-offline-status");
    const reliabilityMod = await import("../app/views/reliability-bar");

    const { useOfflineStatus } = offlineHookMod;
    const OfflineStatusPill = (reliabilityMod as any).OfflineStatusPill;
    assert.equal(typeof OfflineStatusPill, "function", "Expected OfflineStatusPill export");

    Object.defineProperty(dom.window.navigator, "onLine", { configurable: true, get: () => true });

    const Harness = () => {
      const { isOffline } = useOfflineStatus() as any;
      return React.createElement(
        "div",
        null,
        React.createElement("span", { id: "flag" }, String(isOffline)),
        isOffline ? React.createElement(OfflineStatusPill) : null,
      );
    };

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(React.createElement(Harness));
    await until(() => container.querySelector("#flag")?.textContent === "false");

    Object.defineProperty(dom.window.navigator, "onLine", { configurable: true, get: () => false });
    dom.window.dispatchEvent(new dom.window.Event("offline"));
    await until(() => container.querySelector("#flag")?.textContent === "true");
    assert.match(container.textContent ?? "", /Offline · saving on this device/);
    const statusEl = container.querySelector('[role="status"]');
    assert.ok(statusEl);
    assert.equal(statusEl.getAttribute("aria-live"), "polite");

    Object.defineProperty(dom.window.navigator, "onLine", { configurable: true, get: () => true });
    dom.window.dispatchEvent(new dom.window.Event("online"));
    await until(() => container.querySelector("#flag")?.textContent === "false");
    assert.equal(container.querySelector('[role="status"]'), null);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
