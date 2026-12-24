import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, readdir, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
const projectRoot=fileURLToPath(new URL("../",import.meta.url));
const dist=fileURLToPath(new URL("../dist/",import.meta.url));
// Rebuild the service worker twice from the same production assets and pin
// byte-for-byte determinism as part of the release gate.
for (let run=0;run<2;run++) {
 const result=spawnSync(process.execPath,["scripts/build-pwa.mjs"],{cwd:projectRoot,encoding:"utf8"});
 assert.equal(result.status,0,`build-pwa.mjs run ${run+1} failed: ${result.stderr}`);
 if(run===0) var firstWorker=await readFile(dist+"sw.js");
 else assert.deepEqual(await readFile(dist+"sw.js"),firstWorker,"sw.js must be byte-identical across consecutive PWA builds");
}
const iconSizes=[["apple-touch-icon.png",180],["icon-192-maskable.png",192],["icon-512-maskable.png",512]];
for(const [name,size] of iconSizes) {
 const png=await readFile(dist+name);
 assert.equal(png.toString("ascii",12,16),"IHDR",`${name} has a PNG IHDR`);
 assert.equal(png.readUInt32BE(16),size,`${name} width`);
 assert.equal(png.readUInt32BE(20),size,`${name} height`);
 assert.equal(png[25],3,`${name} uses an opaque indexed PNG palette`);
 assert.equal(png.indexOf(Buffer.from("tRNS")), -1, `${name} has no transparency chunk`);
}
const iconManifest=JSON.parse(await readFile(dist+"manifest.webmanifest","utf8"));
assert.ok(iconManifest.icons.some(icon=>icon.src==="./icon-192.png"&&icon.purpose==="any"));
assert.ok(iconManifest.icons.some(icon=>icon.src==="./icon-512.png"&&icon.purpose==="any"));
assert.ok(iconManifest.icons.some(icon=>icon.src==="./icon-192-maskable.png"&&icon.purpose==="maskable"));
assert.ok(iconManifest.icons.some(icon=>icon.src==="./icon-512-maskable.png"&&icon.purpose==="maskable"));
const appleTouchHtml=await readFile(dist+"index.html","utf8");
assert.ok(appleTouchHtml.includes('sizes="180x180" href="./apple-touch-icon.png"'),"built HTML references the 180px Apple touch icon");
const root=new URL("https://example.test/CoachLoop/");
const stores=new Map(),events={};let claimed=false,network=0,online=true,windows=1,skipped=false,shellOverride=null,corruptPrecache=false,assetOverride=null,captivePortal=false;
const cacheApi={
 async open(name){if(!stores.has(name))stores.set(name,new Map());const entries=stores.get(name);return {
  async addAll(requests){for(const request of requests){assert.equal(request.cache,"reload");const url=new URL(request.url);assert.ok(url.href.startsWith(root.href));const relative=url.pathname.slice(root.pathname.length)||"index.html";await access(dist+relative);const type=relative.endsWith('.js')?'application/javascript':relative.endsWith('.css')?'text/css':relative.endsWith('.html')?'text/html':'application/octet-stream';entries.set(url.href,new Response(corruptPrecache&&relative.endsWith('.png')?'wrong-release-icon':await readFile(dist+relative),{headers:{'content-type':type}}));}},
  async match(request){return entries.get(typeof request==='string'?request:request.url??request.href)?.clone();},
  async put(request,response){entries.set(request.url??request.href,response.clone());}
 };},async keys(){return [...stores.keys()];},async delete(name){return stores.delete(name);}
};
vm.runInNewContext(await readFile(dist+'sw.js','utf8'),{
 URL,Request,Response,crypto:webcrypto,caches:cacheApi,
 async fetch(request){network++;if(!online)throw new TypeError('Offline');const relative=new URL(request.url).pathname.slice(root.pathname.length)||'index.html';return new Response(relative==='index.html'&&shellOverride!==null?shellOverride:assetOverride!==null&&relative!=='index.html'?assetOverride:await readFile(dist+relative),{headers:{'content-type':relative.endsWith('.js')?'application/javascript':relative.endsWith('.svg')&&!captivePortal?'image/svg+xml':'text/html'}});},
 self:{registration:{scope:root.href},clients:{async claim(){claimed=true;},async matchAll(){return Array.from({length:windows},()=>({url:root.href}));}},async skipWaiting(){skipped=true;},addEventListener(type,fn){events[type]=fn;}}
});
const run=(name,event)=>new Promise((resolve,reject)=>events[name]({...event,waitUntil(p){p.then(resolve,reject);}}));
await run('install');const current=[...stores.keys()][0];
for(const name of ["apple-touch-icon.png","icon-192-maskable.png","icon-512-maskable.png"]) assert.ok([...stores.get(current).keys()].some(url=>url.endsWith("/"+name)),`${name} is included in the precache`);
const prefix=current.slice(0,current.lastIndexOf(':')+1);
// Current scope cleanup keeps one earlier release (preferring version-tagged over legacy timestamp-tagged), unrelated apps and legacy caches.
const olderVersionTag = prefix+'00124:0123456789abcdef0123';
const prevVersionTag = prefix+'00125:0123456789abcdef0123';
const legacyTimestampTag = prefix+'1764000000000:0123456789abcdef0123';
stores.set(olderVersionTag,new Map());stores.set(prevVersionTag,new Map());stores.set(legacyTimestampTag,new Map());stores.set('coach-loop-pages:%2FOther%2F:release',new Map());stores.set('coach-loop-pages-legacy',new Map());
await run('activate');assert.ok(claimed);assert.ok(!stores.has(olderVersionTag));assert.ok(stores.has(prevVersionTag),'retains true previous version-tagged cache');assert.ok(!stores.has(legacyTimestampTag),'prunes legacy timestamp-tagged cache');assert.ok(stores.has('coach-loop-pages:%2FOther%2F:release'));assert.ok(stores.has('coach-loop-pages-legacy'));
let readiness;await run('message',{data:{type:'COACH_LOOP_CHECK_OFFLINE'},ports:[{postMessage(v){readiness=v;}}]});assert.equal(readiness.ready,true);
const fetchResponse=async(url,mode='cors')=>{let response;const waits=[];events.fetch({request:{method:'GET',url,mode},waitUntil(p){waits.push(p);},respondWith(p){response=p;}});const res=await response;await Promise.all(waits);return res;};
online=false;for(const url of stores.get(current).keys())assert.ok(await fetchResponse(url,url===root.href?'navigate':'cors'));assert.ok(await fetchResponse(new URL('index.html',root).href,'navigate'),'index.html opens offline');assert.equal(network,0);
// Missing shell repairs online and subsequently opens offline, without a deploy.
const entry=[...stores.get(current).keys()].find(url=>url.endsWith('.js'));stores.get(current).delete(root.href);
online=true;assert.ok(await fetchResponse(root.href,'navigate'));assert.equal(network,1);
assert.ok(stores.get(current).has(root.href),'online navigation repairs the entry shell');
online=false;assert.ok(await fetchResponse(root.href,'navigate'));
// An older worker never precaches a newer deployment's HTML into its release.
stores.get(current).delete(root.href);online=true;shellOverride='<!doctype html><script src="./assets/new-release.js"></script>';
const refusedShell=await fetchResponse(root.href,'navigate');assert.equal(refusedShell.status,503);const fallback = await refusedShell.text();assert.match(fallback,/do not clear website data/);assert.match(fallback,/close ALL Coach Loop windows/);assert.match(fallback,/including Safari tabs and the Home Screen app/);assert.equal(stores.get(current).has(root.href),false);
await run('message',{data:{type:'COACH_LOOP_CHECK_OFFLINE',repair:true},ports:[{postMessage(v){readiness=v;}}]});assert.equal(readiness.ready,false);
online=false;assert.equal((await fetchResponse(root.href,'navigate')).status,503);
shellOverride=null;online=true;
const icon=[...stores.get(current).keys()].find(url=>url.endsWith('.png'));stores.get(current).delete(icon);
await run('message',{data:{type:'COACH_LOOP_CHECK_OFFLINE',repair:true},ports:[{postMessage(v){readiness=v;}}]});assert.equal(readiness.ready,true);assert.ok(stores.get(current).has(icon));
assert.ok(stores.get(current).has(root.href));
// JavaScript misses repair only when bytes match the current release.
stores.get(current).delete(entry);online=true;const count=network;assert.ok(await fetchResponse(entry));assert.equal(network,count+1);assert.ok(stores.get(current).has(entry));
online=false;assert.ok(await fetchResponse(entry));
// A preceding release asset remains available during the controller/reload transition.
const old=root.href+'assets/old-hash.js';stores.get(prevVersionTag).set(old,new Response('old release'));assert.equal(await (await fetchResponse(old)).text(),'old release');
// Stable-name previous responses must match THIS release. Matching bytes repair
// the current cache; mismatches cannot be served, even when the network differs.
for(const path of ['icon-192.png','manifest.webmanifest','favicon.svg']){
 const url=new URL(path,root).href;stores.get(current).delete(url);
 stores.get(prevVersionTag).set(url,new Response('old incompatible bytes'));
 online=true;assetOverride='different network release';
 const rejected=await fetchResponse(url);assert.equal(rejected.status,503);
 assert.equal(stores.get(current).has(url),false);
 online=false;assert.equal((await fetchResponse(url)).status,503);
 const bytes=await readFile(dist+path);stores.get(prevVersionTag).set(url,new Response(bytes));
 const before=network;assert.deepEqual(Buffer.from(await (await fetchResponse(url)).arrayBuffer()),bytes);
 assert.equal(network,before);assert.ok(stores.get(current).has(url));
}
assetOverride=null;online=true;
// Applying an update never takes over a second open app window.
let reply;windows=2;await run('message',{data:{type:'COACH_LOOP_APPLY_UPDATE'},ports:[{postMessage(v){reply=v;}}]});assert.equal(reply.applied,false);assert.match(reply.reason,/Safari or the Home Screen app/);assert.equal(skipped,false);
windows=1;await run('message',{data:{type:'COACH_LOOP_APPLY_UPDATE'},ports:[{postMessage(v){reply=v;}}]});assert.equal(reply.applied,true);assert.equal(skipped,true);
const nestedRedirect=await fetchResponse(root.href+'test-subpath/','navigate');assert.equal(nestedRedirect.status,302);assert.equal(nestedRedirect.headers.get('location'),root.href);
const manifest=JSON.parse(await readFile(dist+'manifest.webmanifest','utf8'));assert.equal(new URL(manifest.start_url,root).href,root.href);assert.equal(new URL(manifest.scope,root).href,root.href);assert.equal(manifest.lang,'en');assert.equal(manifest.dir,'ltr');assert.ok(Array.isArray(manifest.categories)&&manifest.categories.includes('fitness'));assert.match(manifest.description,/AI chat/);assert.doesNotMatch(manifest.description,/ChatGPT/);for(const icon of manifest.icons)await access(dist+new URL(icon.src,root).pathname.slice(root.pathname.length));assert.ok(Array.isArray(manifest.screenshots)&&manifest.screenshots.some(s=>s.form_factor==='narrow')&&manifest.screenshots.some(s=>s.form_factor==='wide'));for(const shot of manifest.screenshots)await access(dist+new URL(shot.src,root).pathname.slice(root.pathname.length));assert.ok(Array.isArray(manifest.shortcuts)&&manifest.shortcuts.length>=2);
const builtHtml=await readFile(dist+'index.html','utf8');assert.match(builtHtml,/name="mobile-web-app-capable"\s+content="yes"/);assert.match(builtHtml,/name="apple-mobile-web-app-capable"\s+content="yes"/);
// A partial/mixed deployment must not install a worker that claims offline readiness.
const savedEntries = new Map(stores.get(current));corruptPrecache=true;
await assert.rejects(run('install'), /expected hashes/);assert.equal(stores.has(current),false);
stores.set(current,savedEntries);corruptPrecache=false;
// Verify WorkoutEditor & HyroxWorkout remain genuinely code-split out of the cold-boot entry chunk.
const assetFiles = await readdir(dist + "assets");
const entryChunk = assetFiles.find((f) => /^index-.*\.js$/.test(f));
const editorChunk = assetFiles.find((f) => /^workout-editor-.*\.js$/.test(f));
const hyroxChunk = assetFiles.find((f) => /^hyrox-ui-.*\.js$/.test(f));
assert.ok(entryChunk && editorChunk && hyroxChunk, `Expected index, workout-editor, and hyrox-ui chunks in dist/assets (got ${assetFiles.join(", ")})`);
const [entryCode, editorCode, hyroxCode] = await Promise.all([
  readFile(dist + "assets/" + entryChunk, "utf8"),
  readFile(dist + "assets/" + editorChunk, "utf8"),
  readFile(dist + "assets/" + hyroxChunk, "utf8"),
]);
assert.ok(editorCode.length > 50_000, `workout-editor chunk unexpectedly small: ${editorCode.length}`);
assert.ok(hyroxCode.length > 10_000, `hyrox-ui chunk unexpectedly small: ${hyroxCode.length}`);
assert.ok(!entryCode.includes("superset-plate-visualizers"), "WorkoutEditor internals must not be inlined into cold-boot index chunk");
assert.ok(!entryCode.includes("hyrox-timer"), "HyroxWorkout internals must not be inlined into cold-boot index chunk");
assert.ok(!builtHtml.includes(`href="./assets/${editorChunk}"`), "index.html must not modulepreload workout-editor chunk");
assert.ok(!builtHtml.includes(`href="./assets/${hyroxChunk}"`), "index.html must not modulepreload hyrox-ui chunk");
assert.ok(!/\bfrom\s*["']\.\/workout-editor-[^"']+["']/.test(entryCode), "index chunk must not statically import workout-editor chunk");
assert.ok(!/\bfrom\s*["']\.\/hyrox-ui-[^"']+["']/.test(entryCode), "index chunk must not statically import hyrox-ui chunk");
// Exercise SVGs must NOT be precached, and must use the versioned runtime cache with 503 offline fallback.
assert.ok(!firstWorker.toString("utf8").includes("bench-press.svg"), "115 exercise SVGs must not be precached");
const artUrl = root.href + "assets/exercises/bench-press.svg";
const artUncachedUrl = root.href + "assets/exercises/squat.svg";
const catalogUrl = root.href + "assets/exercises/exercises.json";
assert.ok(stores.get(current).has(catalogUrl), "the exercise list is part of each release, so it works offline and never goes stale");
online = true;
assetOverride = "<html>Sign in to Wi-Fi</html>"; captivePortal = true;
await fetchResponse(artUrl);
assetOverride = null; captivePortal = false; online = false;
assert.equal((await fetchResponse(artUrl)).status, 503, "a sign-in page must not be stored as a drawing");
assetOverride = "<svg>bench</svg>";
online = true;
const artLive = await fetchResponse(artUrl);
assert.equal(artLive.status, 200);
assert.equal(await artLive.text(), "<svg>bench</svg>");
assetOverride = null;
online = false;
const artCached = await fetchResponse(artUrl);
assert.equal(artCached.status, 200);
assert.equal(await artCached.text(), "<svg>bench</svg>");
const artOfflineMiss = await fetchResponse(artUncachedUrl);
assert.equal(artOfflineMiss.status, 503);
online = true;
console.log(`PWA checks passed: ${stores.get(current).size} cached files, offline cache repair, mixed-release rejection, release retention, subpath, code-split chunks, exercise-art runtime cache, and deliberate update safety.`);
