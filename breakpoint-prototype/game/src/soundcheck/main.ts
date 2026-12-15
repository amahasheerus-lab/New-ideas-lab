/**
 * The sound check page (vite build --mode soundcheck): the glass voices side by
 * side, alone and inside a short collapse, and the collateral and planning
 * sounds, all through the game's own SoundEngine and master bus. Nothing here is
 * fetched: the page is one self-contained file.
 */
import './style.css';
import {DEFAULT_GLASS, SoundEngine, type GlassVoice} from '../app/sfx.ts';
import {Mulberry32} from '../sim/rng.ts';

const GLASS: {voice: GlassVoice; name: string; what: string}[] = [
  {voice: 'legacy', name: 'Current glass', what: 'What the playtest build plays: a high hiss (noise above 4.5 kHz) and 6 to 10 pure tones between 2.6 and 6.8 kHz, each sliding down 3%.'},
  {voice: 'modal', name: 'A · Shards', what: 'Only ringing pieces: 8 to 12 shards in 0.2 s. Each is a click that sets off three tones at the uneven spacing of a small glass bar (1 : 2.76 : 5.40), fixed in pitch, dying away in a few hundredths of a second, the higher ones first.'},
  {voice: 'crunch', name: 'B · Crunch', what: 'No tones at all: a sharp broadband crack and 30 to 60 tiny grains of high noise packed into a tenth of a second. The sound of the break itself.'},
  {voice: 'shower', name: 'C · Break and fall', what: 'A shorter crunch, a few ringing shards, then small pieces landing and tinkling for up to 0.7 s, thinning out and spread from side to side. Windows breaking close together share one budget, so a whole row does not turn into a drone.'},
];

let ctx: AudioContext | null = null;
let eng: SoundEngine | null = null;
function engine(): SoundEngine {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    ctx = new Ctor();
    eng = new SoundEngine(ctx, new Mulberry32(Date.now() >>> 0));
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return eng!;
}
const now = () => engine().ctx.currentTime + 0.05;

/** A short collapse: two blasts, cracks, a row of windows breaking, thuds, the rumble and the rubble settling (about 3.5 s). */
function collapse(e: SoundEngine, t: number, voice: GlassVoice, extra?: (t: number) => void): void {
  e.glassVoice = voice;
  e.blast(190, true, false, t);
  e.blast(230, false, false, t + 0.25);
  e.rumble(0.7, t + 0.3);
  for (const [dt, x, big] of [[0.12, 180, true], [0.32, 220, true], [0.55, 200, false], [0.8, 240, true]] as const) e.crack(x, big, t + dt);
  // windows: one, then a row of six breaking 60 ms apart (the game's own spacing), then two stragglers
  e.glass(170, t + 0.4);
  for (let k = 0; k < 6; k++) e.glass(150 + k * 20, t + 0.7 + k * 0.06);
  e.glass(260, t + 1.5);
  e.glass(140, t + 1.9);
  for (let k = 0; k < 14; k++) e.thud(150 + (k % 5) * 25, 0.4 + ((k * 7) % 6) / 10, 0.3 + ((k * 3) % 7) / 10, t + 0.9 + k * 0.11);
  e.rumble(1, t + 1.0);
  e.rumble(0.45, t + 2.0);
  e.rumble(0, t + 2.9);
  e.settle(200, t + 2.5);
  extra?.(t);
  e.stopRumble(t + 3.4);
}

function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (primary) b.className = 'p';
  b.addEventListener('click', onClick);
  return b;
}

function row(parent: HTMLElement, title: string, what: string, buttons: HTMLButtonElement[], tag = '', def = false): void {
  const r = document.createElement('div');
  r.className = 'row' + (def ? ' def' : '');
  const h = document.createElement('h3');
  h.textContent = title;
  if (tag) {
    const s = document.createElement('small');
    s.textContent = tag;
    h.appendChild(s);
  }
  const p = document.createElement('p');
  p.textContent = what;
  const bs = document.createElement('div');
  bs.className = 'btns';
  bs.append(...buttons);
  r.append(h, p, bs);
  parent.appendChild(r);
}

const glassRows = document.getElementById('glassRows')!;
for (const g of GLASS)
  row(
    glassRows,
    g.name,
    g.what,
    [button('Alone', () => engine().glass(200, now(), g.voice), true), button('Collapse', () => collapse(engine(), now(), g.voice))],
    g.voice === DEFAULT_GLASS ? 'IN THE GAME NOW' : g.voice === 'legacy' ? 'BEFORE' : '',
    g.voice === DEFAULT_GLASS,
  );
row(glassRows, 'All four, one after another', 'The current glass, then A, B and C, alone, 1.5 s apart.', [
  button('Play', () => {
    const t = now();
    GLASS.forEach((g, i) => engine().glass(200, t + i * 1.5, g.voice));
  }),
]);

const hitRows = document.getElementById('hitRows')!;
row(hitRows, 'Crash', 'The neighbour struck hard: a low thump, splintering, and its windows going.', [button('Play', () => engine().crash(80, now()), true)]);
row(hitRows, 'Alarm', 'Goes off just after the crash: a two-tone buzz for about 1.3 s that fades.', [button('Play', () => engine().alarm(80, now() - 0.3), true)]);
row(hitRows, 'Crash and alarm', 'Both, as the game plays them on a hit.', [
  button('Play', () => {
    const t = now();
    engine().crash(80, t);
    engine().alarm(80, t);
  }, true),
]);
row(hitRows, 'Knock', 'A piece touching the neighbour too slowly to count: a soft, low knock. The game plays it louder the faster the touch.', [
  button('Soft', () => engine().knock(80, 0.3, now()), true),
  button('Harder', () => engine().knock(80, 1, now())),
]);
row(hitRows, 'Collapse with a hit', 'The collapse with the glass now in the game, and the neighbour struck 1.2 s in.', [
  button('Play', () => collapse(engine(), now(), DEFAULT_GLASS, (t) => {
    engine().crash(70, t + 1.2);
    engine().alarm(70, t + 1.2);
  }), true),
]);
row(hitRows, 'Collapse with a touch, spared', 'The same collapse, with three slow touches on the neighbour that do not count.', [
  button('Play', () => collapse(engine(), now(), DEFAULT_GLASS, (t) => {
    for (const [dt, s] of [[1.1, 0.5], [1.5, 0.3], [2.1, 0.7]]) engine().knock(70, s, t + dt);
  }), true),
]);

const tapRows = document.getElementById('tapRows')!;
row(tapRows, 'Remove a charge', 'Tapping a rigged column again takes the charge off: a short falling blip.', [button('Play', () => engine().remove(200, now()), true)]);

document.getElementById('foot')!.textContent = 'Build ' + __BP_BUILD_ID__ + ' · glass in the game: ' + DEFAULT_GLASS;
