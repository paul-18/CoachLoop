import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const walk = async folder => (await Promise.all((await readdir(folder, { withFileTypes: true })).filter(entry => !entry.name.startsWith(".")).map(async entry => {
  const path = join(folder, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
}))).flat().sort((a, b) => a.replaceAll("\\", "/").localeCompare(b.replaceAll("\\", "/")));
const files = (await walk(dist)).filter(path => {
  const rel = relative(dist, path).replaceAll("\\", "/");
  return rel !== "sw.js" && rel !== "robots.txt" && rel !== "404.html" && !rel.startsWith("splash/") && !rel.startsWith("screenshot-") && (!rel.startsWith("assets/exercises/") || rel === "assets/exercises/exercises.json");
});
const assets = files.map(path => relative(dist, path).replaceAll("\\", "/")).filter(path => path !== "index.html");
const html = await readFile(join(dist, "index.html"), "utf8");
const entry = /<script[^>]+src="([^"]+)"/.exec(html)?.[1];
if (!entry) throw new Error("Build is missing its entry script");
const releaseSource = await readFile(join(root, "app/app-release.ts"), "utf8");
const releaseNumber = releaseSource.match(/APP_RELEASE\s*=\s*"v(\d+)"/)?.[1];
if (!releaseNumber) throw new Error("app/app-release.ts must declare APP_RELEASE as \"v<number>\"");
const releaseTag = releaseNumber.padStart(5, "0");
const digest = createHash("sha256");
const assetHashes = {};
for (const file of files) {
  const bytes = await readFile(file);
  const path = relative(dist, file).replaceAll("\\", "/");
  digest.update(path); digest.update(bytes);
  assetHashes[path === "index.html" ? "./" : `./${path}`] = createHash("sha256").update(bytes).digest("hex");
}
digest.update(await readFile(fileURLToPath(import.meta.url)));
const release = digest.digest("hex").slice(0, 20);
const worker = `const ROOT = new URL("./", self.registration.scope);
const PREFIX = "coach-loop-pages:" + encodeURIComponent(ROOT.pathname) + ":";
const CACHE = PREFIX + ${JSON.stringify(`${releaseTag}:`)} + ${JSON.stringify(release)};
const ART_CACHE = PREFIX + "exercise-art-v3";
const ASSETS = ${JSON.stringify(["./", ...assets.map(path => `./${path}`)])};
const HASHES = ${JSON.stringify(assetHashes)};
const ENTRY = ${JSON.stringify(entry)};
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(ASSETS.map(path => new Request(new URL(path, ROOT), { cache: "reload" })));
    const shell = await cache.match(ROOT);
    if (!shell || !(await shell.text()).includes(ENTRY)) throw new Error("Release shell does not match its assets");
    for (const path of ASSETS) {
      const request = new Request(new URL(path, ROOT));
      const response = await cache.match(request);
      if (!response || !await responseMatchesRelease(request, response)) throw new Error("Release files do not match their expected hashes");
    }
  } catch (error) { await caches.delete(CACHE); throw error; }
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const allNames = await caches.keys();
  const names = allNames.filter(name => name.startsWith(PREFIX) && !name.startsWith(PREFIX + "exercise-art-")).sort();
  const staleArt = allNames.filter(name => name.startsWith(PREFIX + "exercise-art-") && name !== ART_CACHE);
  // Retain one preceding release during the deliberate controller-swap/reload.
  // Prefer a version-tagged cache (":00124:<digest>"): timestamp-tagged caches
  // from v123 and earlier sort after them lexicographically ("1..." > "0..."),
  // so without this the oldest pre-v124 cache would be retained forever.
  const tagged = names.filter(name => name !== CACHE && /:\\d{5}:[0-9a-f]{20}$/.test(name));
  const prior = tagged.length ? tagged.at(-1) : names.filter(name => name !== CACHE).at(-1);
  const keep = new Set([CACHE, ...(prior ? [prior] : [])]);
  await Promise.all([...names.filter(name => !keep.has(name)), ...staleArt].map(name => caches.delete(name)));
  await self.clients.claim();
})()));
self.addEventListener("message", event => {
  if (event.data?.type === "COACH_LOOP_CHECK_OFFLINE") event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Repair only absent files from THIS release. An older worker must never
    // combine a newer document or same-name icons with its old hashed assets.
    if (event.data.repair === true) await Promise.all(ASSETS.map(async path => {
      const request = new Request(new URL(path, ROOT), { cache: "reload" });
      if (await cache.match(request)) return;
      try { await cacheCurrentResponse(cache, request, await fetch(request)); } catch { /* Offline, evicted or no longer hosted: leave readiness false. */ }
    }));
    const ready = (await Promise.all(ASSETS.map(path => cache.match(new URL(path, ROOT))))).every(Boolean);
    event.ports[0]?.postMessage({ ready, release: CACHE });
  })());
  if (event.data?.type === "COACH_LOOP_APPLY_UPDATE") event.waitUntil((async () => {
    const windows = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .filter(client => new URL(client.url).pathname.startsWith(ROOT.pathname));
    if (windows.length > 1) { event.ports[0]?.postMessage({ applied: false, reason: "Coach Loop is also open in Safari or the Home Screen app. Close the other copy before updating." }); return; }
    event.ports[0]?.postMessage({ applied: true });
    await self.skipWaiting();
  })());
});
async function responseMatchesRelease(request, response) {
  if (!response.ok) return false;
  const path = ASSETS.find(path => new URL(path, ROOT).href === request.url);
  if (!path) return false;
  const bytes = await response.clone().arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join("");
  return hash === HASHES[path];
}
async function cacheCurrentResponse(cache, request, response) {
  if (!await responseMatchesRelease(request, response)) return false;
  await cache.put(request, response.clone());
  return true;
}
function releaseUnavailable(document = false) {
  const message = "Coach Loop files for this version are unavailable. Go online and try again. Your training log remains on this device; do not clear website data. If Try again returns here while online, close ALL Coach Loop windows, including Safari tabs and the Home Screen app, then reopen. A waiting update can activate after every window closes. If the app opens, use Settings to check for updates. Keep your backup files.";
  return new Response(document ? '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Coach Loop — files unavailable</title><body style="font:18px system-ui;padding:24px;max-width:36em;margin:auto"><h1>Coach Loop could not open</h1><p>' + message + '</p><p><a href="' + ROOT.href + '">Try again</a></p></body></html>' : message, { status: 503, headers: { "content-type": document ? "text/html; charset=utf-8" : "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
async function assetResponse(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const prior = (await caches.keys()).filter(name => name.startsWith(PREFIX) && name !== CACHE).reverse();
  const currentAsset = ASSETS.some(path => new URL(path, ROOT).href === request.url);
  for (const name of prior) {
    const response = await (await caches.open(name)).match(request);
    if (response && (!currentAsset || await responseMatchesRelease(request, response))) {
      if (currentAsset) await cache.put(request, response.clone()).catch(() => undefined);
      return response;
    }
  }
  let response;
  try { response = await fetch(request); } catch { return releaseUnavailable(); }
  if (currentAsset && !await responseMatchesRelease(request, response)) return releaseUnavailable();
  if (currentAsset) await cache.put(request, response.clone()).catch(() => undefined);
  return response;
}
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== ROOT.origin) return;
  const relativePath = url.pathname.slice(ROOT.pathname.length);
  const isStaticAsset = /\\.[a-z0-9]{1,12}$/i.test(relativePath) && relativePath !== "index.html";
  if (request.mode === "navigate" && url.pathname.startsWith(ROOT.pathname) && !isStaticAsset) {
    if (relativePath.includes("/")) {
      event.respondWith(Promise.resolve(Response.redirect(ROOT.href + url.search + url.hash, 302)));
      return;
    }
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(ROOT);
      if (cached) return cached;
      const freshRequest = new Request(ROOT, { cache: "reload" });
      let response;
      try { response = await fetch(freshRequest); } catch { return releaseUnavailable(true); }
      if (!await responseMatchesRelease(freshRequest, response)) return releaseUnavailable(true);
      await cache.put(freshRequest, response.clone()).catch(() => undefined);
      return response;
    })());
  } else if (url.pathname.startsWith(ROOT.pathname + "assets/exercises/") && url.pathname.endsWith(".svg")) {
    event.respondWith(
      caches.open(ART_CACHE).then(async cache => {
        const cached = await cache.match(request);
        // A hotel or gym sign-in page also answers 200; never keep that as a drawing.
        const isDrawing = response => (response.headers.get("content-type") ?? "").toLowerCase().startsWith("image/svg+xml");
        if (cached && isDrawing(cached)) return cached;
        try {
          const res = await fetch(request);
          if (res && res.ok && isDrawing(res)) event.waitUntil(cache.put(request, res.clone()).catch(() => undefined));
          return res;
        } catch {
          return new Response("", { status: 503 });
        }
      }),
    );
  } else if (url.pathname.startsWith(ROOT.pathname + "assets/") || ASSETS.some(path => new URL(path, ROOT).href === url.href)) {
    event.respondWith(assetResponse(request));
  }
});`;
await writeFile(join(dist, "sw.js"), worker);
console.log(`Offline PWA ready: ${assets.length + 1} files cached; release ${release}`);
