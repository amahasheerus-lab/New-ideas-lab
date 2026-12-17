// Final review (2026-12-16): storey height on screen against floor count, from the design's plan camera.
// Mirrors game/src/app/sun/game.js: resize() sets bot = clamp(h * .2844, 190, 240), G = h - bot; planCam() scales
// the world by s = min(W / 298, (G - top) / (floors * 36 + 24)) with a neighbour, min(W / 226, (G - top) / (floors * 36 + 26))
// without, where top = H * .185. One storey is 36 world units, so it is 36 * s pt on screen.
// Check: it gives 50.2 pt (6 floors, no neighbour) and 44.0 pt (7 floors, neighbour) at 393 x 647, and 47.1 and 62.1 pt
// at 390 x 844, the values measured on screen when the design was ported (DECISIONS.md, 2026-12-15).
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const rows = [];
for (const [w, h] of [[393, 647], [393, 739], [390, 844], [360, 640]]) {
  const G = h - clamp(h * 0.2844, 190, 240), top = h * 0.185;
  for (const neighbour of [true, false]) for (const floors of [6, 7, 8, 9, 10, 12]) {
    const s = neighbour ? Math.min(w / 298, (G - top) / (floors * 36 + 24)) : Math.min(w / 226, (G - top) / (floors * 36 + 26));
    rows.push({view: `${w}x${h}`, neighbour, floors, storeyPt: Math.round(360 * s) / 10});
  }
}
console.log(JSON.stringify(rows));
