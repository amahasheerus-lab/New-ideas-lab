/**
 * The look review build (`npm run build:review`): the ordinary game plus a row
 * of buttons, one per look, that redraws the game in that look at once. The
 * round, the plan and Retry are untouched, so Retry replays the same collapse in
 * another look. The fonts are bundled (no third-party font host) and the
 * build has no test hook. This module exists only in the review build.
 *
 * It also records how smoothly each collapse runs on the device (frames.ts),
 * shows one line about the last one under the buttons, and saves the records to
 * the page's database when it runs inside the platform as the owner.
 */
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-700';
import '@fontsource/inter/latin-500';
import '@fontsource/inter/latin-600';
import '@fontsource/inter/latin-700';
import type {Look} from './looks/types.ts';
import {FrameDbSink, FrameRecorder, summaryLine} from './frames.ts';
import type {ClaudeHost} from './playtest/dbsink.ts';

export interface RoundStatus {
  state: string;
  sheet: boolean;
  site: number;
  siteName: string;
  charges: number;
  audio: boolean;
  dprCap: number;
}

export interface ReviewApi {
  looks: Look[];
  current(): string;
  setLook(name: string): void;
  status(): RoundStatus;
}

const NOTE_KEY = 'bp-review-frames-note';
const NOTE = 'This page measures how smoothly each look runs on your phone.';

export function startReview(api: ReviewApi): void {
  const bar = document.createElement('div');
  bar.className = 'lookbar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Look');
  const buttons = api.looks.map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = l.label;
    b.title = l.blurb;
    b.dataset.look = l.name;
    b.setAttribute('aria-pressed', String(l.name === api.current()));
    bar.append(b);
    return b;
  });
  bar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-look]');
    if (!b) return;
    api.setLook(b.dataset.look!);
    for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
    // keep the choice across a reload
    const u = new URL(location.href);
    u.searchParams.set('look', b.dataset.look!);
    history.replaceState(null, '', u);
  });
  const stat = document.createElement('div');
  stat.className = 'lookstat';
  stat.id = 'lookStat';
  stat.setAttribute('role', 'status');
  document.getElementById('goals')!.after(bar);
  bar.after(stat);
  startFrames(api, stat);
}

/** Records each collapse's frames and reports the last one in `line`. */
function startFrames(api: ReviewApi, line: HTMLElement): void {
  // The note, the first time on this phone (storage may be unavailable: then every time).
  let seen = false;
  try {
    seen = localStorage.getItem(NOTE_KEY) === '1';
    localStorage.setItem(NOTE_KEY, '1');
  } catch {
    // no storage
  }
  if (!seen) line.textContent = NOTE;
  const rec = new FrameRecorder();
  const sink = new FrameDbSink((window as unknown as {claude?: ClaudeHost}).claude);
  let last: ReturnType<FrameRecorder['end']> = null;
  const show = () => {
    if (!last) return;
    const st = sink.state;
    line.textContent = summaryLine(last, st === 'ready' ? (sink.saved ? 'saved' : 'saving') : st === 'connecting' ? 'saving' : '');
  };
  sink.onChange = show;
  // Every animation frame goes through here: its timestamp and the time inside the game's callback.
  const raf = window.requestAnimationFrame.bind(window);
  let frameT = -1;
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      const a = performance.now();
      cb(t);
      const work = performance.now() - a;
      // several callbacks can share one frame; the first one of the frame steers the recorder
      if (t === frameT) return;
      frameT = t;
      const s = api.status(), collapsing = s.state === 'blast' || s.state === 'settle';
      if (!rec.recording) {
        if (collapsing) rec.begin({look: api.current(), site: s.site, siteName: s.siteName, charges: s.charges, audio: s.audio, dprCap: s.dprCap});
        return;
      }
      rec.frame(t, work);
      if (s.sheet) {
        last = rec.end({dpr: window.devicePixelRatio || 1, w: innerWidth, h: innerHeight});
        if (last) {
          sink.save(last);
          show();
        }
      } else if (s.state === 'plan') rec.cancel();
    });
}
