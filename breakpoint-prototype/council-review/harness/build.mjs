// Builds an instrumented copy of the BREAKPOINT prototype for automated runs.
// Game logic is left untouched: every edit below only adds logging, exposes
// internal state read-only, swaps the CDN script for the identical npm build
// of matter.js 0.19.0, or lets the harness skip drawing for speed.
// Writes game.html (all automated runs) and game_cam.html (the same plus a
// read-only camera offset, used only by cam_test.mjs).
import {readFileSync, writeFileSync, copyFileSync} from 'node:fs';

const [src, outDir, matterPath] = process.argv.slice(2);
let html = readFileSync(src, 'utf8');

function once(find, replace) {
  const n = html.split(find).length - 1;
  if (n !== 1) throw new Error(`expected exactly one match, found ${n}: ${find.slice(0, 60)}`);
  html = html.replace(find, replace);
}

// 1. Local copy of the same matter.js release (cdnjs is not reachable from this machine).
once('<script src="https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js"></script>',
     '<script src="matter.min.js"></script>');

// 2. Log every charge as it fires (time on the page clock, sim time, which column).
once('function fire(c, i) {',
     'function fire(c, i) { (window.__fireLog || (window.__fireLog = [])).push({t: performance.now(), simT, i, tool: c.tool, floor: c.body.floor, ci: c.body.ci});');

// 3. Log what kind of piece first counted as hitting a neighbour.
once("neighborHit = true; $('chipN').className = 'chip bad';",
     "neighborHit = true; window.__hitLog = {t: performance.now(), simT, nb: nb.nname, kind: other.kind, area: Math.round(other.w * other.h), w: other.w, h: other.h, ms: +ms.toFixed(3)}; $('chipN').className = 'chip bad';");

// 4. Record the scored result exactly as the game computed it.
once("setTimeout(() => $('sheet').classList.add('on'), 500);",
     "window.__result = {stars, zone, standing, ok, neighborHit, score, left, liveScore, simT, charges: charges.length, tag: $('rTag').textContent, title: $('rTitle').textContent, t: performance.now(), bodies: engine.world.bodies.length}; setTimeout(() => $('sheet').classList.add('on'), 500);");

// 5. Optional: skip drawing. Drawing never changes the simulation, but it does use
// random numbers (screen shake), so skipping it changes which random numbers a seed gives the blasts.
once('  draw(dt);\n', '  if (!window.__nodraw) draw(dt);\n');

// 6. Read-only window onto internal state, plus the tool switch the UI already offers.
once("if (!store.seen) $('intro').classList.add('on');\nrequestAnimationFrame(frame);\n}",
     "if (!store.seen) $('intro').classList.add('on');\nrequestAnimationFrame(frame);\n" +
     "window.__bp = {load, get state() { return state; }, get charges() { return charges.map((c) => ({floor: c.body.floor, ci: c.body.ci, tool: c.tool})); }, " +
     "get L() { return L; }, get W() { return W; }, get H() { return H; }, get sc() { return sc; }, get GY() { return GY; }, get sound() { return sound; }, get spent() { return spent; }, " +
     "setTool(t) { tool = t; setHud(); }, colsWorld() { return cols().map((c) => ({floor: c.floor, ci: c.ci, x: c.position.x, y: c.position.y})); }};\n}");

writeFileSync(`${outDir}/game.html`, html);
// 7. Camera-test variant: also expose the camera's vertical offset.
const cam = html.replace('get sound() { return sound; },', 'get camY() { return camY; }, get sound() { return sound; },');
if (cam === html) throw new Error('camera getter not inserted');
writeFileSync(`${outDir}/game_cam.html`, cam);
copyFileSync(matterPath, `${outDir}/matter.min.js`);
console.log('built', `${outDir}/game.html`, html.length, 'bytes');
