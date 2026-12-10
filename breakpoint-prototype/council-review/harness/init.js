// Injected before the page's own scripts: a seeded random generator and a
// manual clock, so the harness decides the frame rate and every run can be repeated.
(() => {
  const qs = new URLSearchParams(location.search);
  let s = 1;
  Math.random = function () { // mulberry32
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__reseed = (seed) => { s = seed >>> 0; };
  let now = 1000;
  const q = [];
  Object.defineProperty(performance, 'now', {value: () => now, configurable: true, writable: true});
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__tick = (dtMs) => { now += dtMs; const cbs = q.splice(0, q.length); for (const cb of cbs) cb(now); };
  window.__now = () => now;
  window.__nodraw = qs.has('nodraw');
  try { localStorage.setItem('bp-proto', JSON.stringify({seen: 1})); } catch (e) {}
})();
