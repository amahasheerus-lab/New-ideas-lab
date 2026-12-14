/**
 * The playtest session: facilitator screen, the two parts (full game and
 * watch-only, in the order the facilitator set), a rating screen after each, a
 * free-choice period, and the log of all of it.
 *
 * The game (main.ts) does not know any of this. It reports through `tele` and
 * asks the host for the few things the session decides (what Next does, which
 * plan a watch-only round plays). This module exists only in the playtest build.
 */
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-700';
import '@fontsource/inter/latin-500';
import '@fontsource/inter/latin-600';
import '@fontsource/inter/latin-700';
import './playtest.css';
import {LEVELS} from '../../sim/levels.ts';
import {tele, type GameApi, type Host, type Mode, type PickVariant, type Step} from '../tele.ts';
import {CODE_PATTERN, FACILITATOR_HOLD_MS, versionFor, FREE_CHOICE_MAX_MS, LOG_VERSION, NOTE_MAX, SESSION_NOTES_MAX, SITE_COUNT} from './config.ts';
import {itemsFor, RATINGS_VERSION, SCALE} from './ratings.config.ts';
import {Connection, DbSink, DownloadsBridge, readProgress, statusText, type ClaudeHost, type Status} from './dbsink.ts';
import {copyText, downloadText, LocalSink, parseJsonl, Recorder, safeStorage, type Sink} from './telemetry.ts';
import {STORE_PREFIX} from './config.ts';
import {WATCH_PLANS} from './watch-plans.ts';

type Kid = Node | string;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
}

const PART_NAMES: Record<Mode, string> = {play: 'YOU PLAY', watch: 'YOU WATCH'};

/** What a site visit has seen so far; closed into a `site_leave` event. */
interface Visit {
  site: number;
  mode: Mode;
  startedAt: number;
  loads: number;
  retries: number;
  results: number;
  bestStars: number;
  cleared: boolean;
  /** The current attempt has produced a result. */
  attemptDone: boolean;
  pausedMs: number;
  menuAt: number;
}

export function startPlaytest(api: GameApi): void {
  const app = document.getElementById('app')!;

  // ---------- the hosted sink and the host's file saver: asked for once, now; neither is waited for ----------
  const claude = (window as unknown as {claude?: ClaudeHost}).claude;
  const conn = new Connection(claude);
  const downloads = new DownloadsBridge(claude);
  let dbSink: DbSink | null = null;
  /** Things the one-second ticker redraws (status lines, the Download button, the resume list). */
  const refreshers: (() => void)[] = [];
  setInterval(() => refreshers.forEach((f) => f()), 1000);

  // ---------- session state ----------
  let rec: Recorder | null = null;
  let local: LocalSink | null = null;
  const sinks: Sink[] = [];
  let code = '';
  let order: Mode[] = ['play', 'watch'];
  let phase: 'setup' | 'part' | 'rate' | 'free' | 'end' = 'setup';
  let partIdx = 0;
  let partStart = 0;
  let mode: Mode = 'play';
  let site = 0;
  let visit: Visit | null = null;
  /** Per site: the watch-only clip (index into its plans) last shown, -1 before any. */
  const watchCur: number[] = LEVELS.map(() => -1);
  let lastPlanId = '';
  let ended = false;

  const now = () => performance.now();
  const setContext = () => {
    if (rec) rec.context = {part: phase === 'free' ? 'free' : partIdx + 1, mode, site};
  };
  const record = (type: string, fields: Record<string, unknown> = {}) => {
    setContext();
    return rec?.emit(type, fields);
  };

  // ---------- overlays ----------
  const overlays: HTMLElement[] = [];
  function overlay(id: string, ...kids: Kid[]): HTMLElement {
    const ov = h('div', {class: 'ov pt', id}, h('div', {class: 'card'}, ...kids));
    app.append(ov);
    overlays.push(ov);
    return ov;
  }
  const show = (ov: HTMLElement) => ov.classList.add('on');
  const hide = (ov: HTMLElement) => ov.classList.remove('on');

  /** A Copy and a Download button for the session's data (or all stored data), with a status line. */
  function exportRow(text: () => string, name: () => string, before?: () => void): HTMLElement {
    const status = h('small', {class: 'mono ptstat', 'aria-live': 'polite'});
    const copy = h('button', {class: 'btn', type: 'button'}, 'Copy data');
    const dl = h('button', {class: 'btn', type: 'button'}, 'Download file');
    // Inside the host an <a download> is refused and the host's saver is used; until it answers, or if it has none, the button is hidden.
    const showDl = () => {
      dl.hidden = downloads.mode === 'none' || downloads.mode === 'wait';
    };
    showDl();
    refreshers.push(showDl);
    copy.onclick = () => {
      before?.();
      rec?.flush();
      const t = text();
      // From the click handler itself, as browsers require.
      void copyText(t).then((ok) => {
        status.textContent = ok ? 'Copied ' + t.split('\n').filter(Boolean).length + ' events' : 'Copy was refused: use Download';
      });
    };
    dl.onclick = () => {
      before?.();
      rec?.flush();
      const t = text();
      const n = t.split('\n').filter(Boolean).length;
      if (downloads.mode === 'host') {
        // The host allows .txt, not .jsonl; the content stays JSON Lines. Called inside the click, as the host requires.
        void downloads.save(name().replace(/\.jsonl$/, '.txt'), t).then((r) => {
          status.textContent = r === 'saved' ? 'Saved ' + n + ' events' : r === 'rate_limited' ? 'Please try again in a moment' : r === 'failed' ? 'Saving a file is not available here: use Copy' : '';
          showDl();
        });
      } else {
        downloadText(name(), t);
        status.textContent = 'Download started: ' + n + ' events';
      }
    };
    return h('div', {class: 'ptexp'}, h('div', {class: 'sec'}, copy, dl), status);
  }
  /** A status line for the saving to the page, redrawn every second. `source` gives the status to show. */
  function statusLine(source: () => {text: string; small: string}): HTMLElement {
    const b = h('b', {class: 'ptSaveText', 'aria-live': 'polite'});
    const sm = h('small', {class: 'mono ptSaveWhy'});
    const el = h('div', {class: 'ptSave'}, b, sm);
    const draw = () => {
      const t = source();
      b.textContent = t.text;
      sm.textContent = t.small;
    };
    draw();
    refreshers.push(draw);
    return el;
  }
  const sinkStatus = (ended = false) => () => (dbSink ? statusText(dbSink.status(), ended) : statusText({kind: conn.state === 'off' ? 'local' : 'connecting', saved: 0, total: 0, reason: conn.reason} as Status, ended));
  const fileName = () => 'breakpoint-playtest-' + (code || 'all') + '-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.jsonl';

  // ---------- setup screen ----------
  const codeIn = h('input', {type: 'text', id: 'ptCode', maxlength: '6', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-describedby': 'ptCodeHelp'});
  const versionLine = h('small', {class: 'mono ptVersion', id: 'ptVersionLine', 'aria-live': 'polite'});
  const codeErr = h('small', {class: 'ptErr', id: 'ptCodeHelp'}, 'A code from your sheet, like P05: letters, then digits. Never a name.');
  const radio = (name: string, value: string, label: string, on = false) => {
    const input = h('input', {type: 'radio', name, value});
    input.checked = on;
    return h('label', {class: 'opt'}, input, h('span', {}, label));
  };
  const startBtn = h('button', {class: 'btn p disp', id: 'ptStart', type: 'button'}, 'START SESSION');
  startBtn.disabled = true;
  const stored = h('div', {class: 'ptStored'});
  const storedInfo = h('small', {class: 'mono'});
  stored.append(storedInfo);
  const clearBtn = h('button', {class: 'btn', type: 'button', id: 'ptClear'}, 'Delete stored data');
  const refreshStored = () => {
    const n = LocalSink.storedSessions().length;
    storedInfo.textContent = n + ' session' + (n === 1 ? '' : 's') + ' stored on this device (the buttons below copy or download all of them)';
    clearBtn.textContent = 'Delete stored data';
    clearBtn.dataset.armed = '';
  };
  clearBtn.onclick = () => {
    if (clearBtn.dataset.armed !== '1') {
      clearBtn.dataset.armed = '1';
      clearBtn.textContent = 'Tap again to delete ' + LocalSink.storedSessions().length + ' stored session(s)';
      return;
    }
    LocalSink.clearStored();
    refreshStored();
  };
  const connLine = statusLine(() => {
    if (conn.state === 'connecting') return {text: 'Connecting to your page…', small: ''};
    if (conn.state === 'off') return {text: 'Saving on this phone only: use Copy at the end', small: conn.reason};
    return {text: 'Connected: sessions will be saved to your page', small: ''};
  });
  // Sessions kept on this phone that your page does not have all of yet, each with a button to send the rest.
  const resumeBox = h('div', {class: 'ptResume', id: 'ptResume'});
  const uploads = new Map<string, DbSink>();
  let resumeSig = '';
  const lastSeqOf = (text: string | null): number => {
    const last = (text ?? '').trimEnd().split('\n').pop();
    try {
      return last ? (JSON.parse(last) as {seq: number}).seq : -1;
    } catch {
      return -1;
    }
  };
  const drawResume = () => {
    if (phase !== 'setup') return;
    const store = safeStorage();
    const ok = conn.state === 'ready' && conn.isOwner !== false && store !== null;
    const rows = ok
      ? LocalSink.storedSessions(store).flatMap((id) => {
          const last = lastSeqOf(store!.getItem(STORE_PREFIX + 'session/' + id));
          const prog = readProgress(id, store);
          return last > prog.seq || uploads.has(id) ? [{id, unsaved: last - prog.seq}] : [];
        })
      : [];
    const sig = rows.map((r) => r.id + ':' + r.unsaved + ':' + (uploads.get(r.id)?.status().kind ?? '')).join('|');
    if (sig === resumeSig) return;
    resumeSig = sig;
    resumeBox.replaceChildren(
      ...rows.map((r) => {
        const sink = uploads.get(r.id);
        const st = sink?.status();
        const btn = h('button', {class: 'btn', type: 'button', 'data-session': r.id}, sink ? (st?.kind === 'saved' ? 'Saved' : 'Saving…') : 'Save to page');
        btn.disabled = !!sink;
        btn.onclick = () => {
          const events = parseJsonl(store!.getItem(STORE_PREFIX + 'session/' + r.id) ?? '');
          const up = new DbSink(conn, r.id, {store, resume: readProgress(r.id, store)});
          for (const e of events) up.write(e);
          up.flush();
          uploads.set(r.id, up);
          resumeSig = '';
          drawResume();
        };
        return h('div', {class: 'ptResumeRow'}, h('small', {class: 'mono'}, r.id + ' · ' + (r.unsaved > 0 ? r.unsaved + ' events not on your page' : 'sending')), btn);
      }),
    );
  };
  refreshers.push(drawResume);
  const setup = overlay(
    'ptSetup',
    h('h2', {class: 'disp'}, 'PLAYTEST SETUP'),
    h('small', {class: 'mono'}, 'FACILITATOR ONLY · BUILD ' + __BP_BUILD_ID__),
    h('label', {class: 'fld', for: 'ptCode'}, 'Participant code'),
    codeIn,
    codeErr,
    versionLine,
    h('fieldset', {}, h('legend', {}, 'Order of the two parts'), radio('order', 'play-watch', 'Full game first, then watch-only', true), radio('order', 'watch-play', 'Watch-only first, then full game')),
    h('fieldset', {}, h('legend', {}, 'How a touch picks a column (full game)'), radio('pick', 'slide', 'Slide pick (item 5)', true), radio('pick', 'direct', 'Direct: nearest column to the finger')),
    startBtn,
    connLine,
    resumeBox,
    stored,
    exportRow(() => LocalSink.exportAllStored(), () => 'breakpoint-playtest-all.jsonl'),
    clearBtn,
  );
  const validCode = () => CODE_PATTERN.test(codeIn.value.trim());
  const chosen = (name: string) => setup.querySelector<HTMLInputElement>(`input[name=${name}]:checked`)!.value;
  const ORDER_WORDS = {'play-watch': 'full game first', 'watch-play': 'watch-only first'} as const;
  const PICK_WORDS = {slide: 'slide pick', direct: 'direct pick'} as const;
  // The code picks the version: a code in the table pre-selects the order and pick variant (the facilitator may still change them); any other keeps the radios as they are.
  const applyTable = () => {
    const v = validCode() ? versionFor(codeIn.value) : null;
    if (v) {
      setup.querySelector<HTMLInputElement>(`input[name=order][value=${v.order}]`)!.checked = true;
      setup.querySelector<HTMLInputElement>(`input[name=pick][value=${v.pick}]`)!.checked = true;
      versionLine.textContent = `From the table: ${ORDER_WORDS[v.order]}, ${PICK_WORDS[v.pick]}`;
    } else versionLine.textContent = validCode() ? 'Not in the table: choose the version' : '';
  };
  codeIn.oninput = () => {
    startBtn.disabled = !validCode();
    codeErr.classList.toggle('bad', codeIn.value.trim() !== '' && !validCode());
    applyTable();
  };

  // ---------- part screens ----------
  const partTitle = h('h2', {class: 'disp'});
  const partText = h('p', {class: 'ptp'});
  const partBegin = h('button', {class: 'btn p disp', id: 'ptBegin', type: 'button'}, 'BEGIN');
  const partCard = overlay('ptPart', h('small', {class: 'mono', id: 'ptPartNo'}), partTitle, partText, partBegin);

  // ---------- rating screen ----------
  const rateTitle = h('h2', {class: 'disp'}, 'QUICK QUESTIONS');
  const rateList = h('div', {class: 'rlist'});
  const rateGo = h('button', {class: 'btn p disp', id: 'ptRateGo', type: 'button'}, 'CONTINUE');
  const rateMsg = h('p', {class: 'ptp ptRateMsg', id: 'ptRateMsg', 'aria-live': 'polite'});
  const rateCard = overlay('ptRate', rateTitle, h('p', {class: 'ptp'}, 'How much do you agree? Pick a number for each, or skip one.'), rateList, rateMsg, rateGo);
  let ratings: Record<string, number | null> = {};
  let rateShownAt = 0;

  function showRating(m: Mode): void {
    phase = 'rate';
    skipArmed = false;
    rateMsg.textContent = '';
    ratings = {};
    rateList.innerHTML = '';
    for (const it of itemsFor(m)) {
      ratings[it.id] = null;
      const btns: HTMLButtonElement[] = [];
      for (let v = SCALE.min; v <= SCALE.max; v++) {
        const b = h('button', {class: 'rb', type: 'button', 'data-item': it.id, 'data-v': String(v), 'aria-pressed': 'false', 'aria-label': String(v)}, String(v));
        b.onclick = () => {
          // Answering after the reminder clears it: the next CONTINUE reminds again if anything is left.
          skipArmed = false;
          rateMsg.textContent = '';
          ratings[it.id] = v;
          btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        };
        btns.push(b);
      }
      rateList.append(h('div', {class: 'ritem', role: 'group', 'aria-label': it.text[m]}, h('div', {class: 'rtx'}, it.text[m]), h('div', {class: 'scale'}, ...btns), h('div', {class: 'ends mono'}, h('span', {}, SCALE.low), h('span', {}, SCALE.high))));
    }
    rateShownAt = now();
    record('rating_shown', {ratingsVersion: RATINGS_VERSION, items: itemsFor(m).map((i) => i.id)});
    show(rateCard);
  }

  // ---------- visits (time on site, retries, quits) ----------
  function closeVisit(reason: string): void {
    if (!visit) return;
    const v = visit;
    visit = null;
    const total = now() - v.startedAt;
    if (v.menuAt) v.pausedMs += now() - v.menuAt;
    record('site_leave', {
      site: v.site,
      reason,
      ms: Math.round(total),
      pausedMs: Math.round(v.pausedMs),
      loads: v.loads,
      retries: v.retries,
      results: v.results,
      bestStars: v.bestStars,
      cleared: v.cleared,
      // Left before the last attempt gave a result.
      quit: !v.attemptDone,
    });
  }

  // ---------- the game's events ----------
  function onGame(type: string, f: Record<string, unknown>): void {
    if (!rec || ended) return;
    if (phase !== 'part' && phase !== 'free') return;
    switch (type) {
      case 'site_load': {
        const s = f.site as number, cause = String(f.cause);
        if (visit && visit.site === s && visit.mode === mode && (cause === 'retry' || cause === 'restart' || cause === 'next_clip')) {
          // Another go or another clip on the same site stays in the same visit; only a retry or restart counts as a retry.
          visit.loads++;
          if (cause !== 'next_clip') visit.retries++;
          visit.attemptDone = false;
        } else {
          closeVisit(cause === 'next' ? 'next' : cause === 'menu' ? 'menu_jump' : cause);
          visit = {site: s, mode, startedAt: now(), loads: 1, retries: 0, results: 0, bestStars: 0, cleared: false, attemptDone: false, pausedMs: 0, menuAt: 0};
        }
        site = s;
        record(type, mode === 'watch' ? {...f, planId: lastPlanId, clip: watchCur[s]} : f);
        return;
      }
      case 'detonate':
        // Which clip each watch-only detonation was.
        record(type, mode === 'watch' ? {...f, planId: lastPlanId, clip: watchCur[site]} : f);
        return;
      case 'result':
        if (visit) {
          visit.results++;
          visit.attemptDone = true;
          visit.bestStars = Math.max(visit.bestStars, f.stars as number);
          visit.cleared ||= f.cleared === true;
        }
        break;
      case 'menu_open':
        if (visit) visit.menuAt = now();
        break;
      case 'menu_close':
        if (visit?.menuAt) {
          visit.pausedMs += now() - visit.menuAt;
          visit.menuAt = 0;
        }
        break;
    }
    record(type, f);
  }

  // ---------- the host the game asks ----------
  const host: Host = {
    watchPlan(s: number, cause: string): Step[] | null {
      const list = WATCH_PLANS[s];
      if (!list?.length) return null;
      const n = list.length;
      let idx: number;
      if (cause === 'retry' || cause === 'restart') idx = Math.max(0, watchCur[s]); // the clip just watched
      else if (phase === 'part') idx = cause === 'next_clip' ? Math.min(n - 1, watchCur[s] + 1) : 0; // the part plays every clip, in order, from the first
      else idx = (watchCur[s] + 1) % n; // free choice: rotate, never the same clip twice in a row
      watchCur[s] = idx;
      lastPlanId = list[idx].id;
      return list[idx].steps.map((st) => ({...st}));
    },
    onNext(s: number, auto: boolean): boolean {
      if (phase !== 'part') return false;
      // Watch-only: Next goes to the site's next clip, and after the last clip to the next site.
      if (mode === 'watch' && watchCur[s] < (WATCH_PLANS[s]?.length ?? 1) - 1) api.loadSite(s, 'next_clip', auto);
      else if (s < SITE_COUNT - 1) api.loadSite(s + 1, 'next', auto);
      else endPart('complete', auto);
      return true;
    },
    watchHint(s: number): string {
      // The part shows where the clip is in its site; free choice keeps the plain hint.
      return phase === 'part' ? `Watch the crew’s plan · plan ${watchCur[s] + 1} of ${WATCH_PLANS[s]?.length ?? 1}` : 'Watch the crew’s plan';
    },
    nextLabel(s: number): string | null {
      if (phase !== 'part') return null;
      if (mode === 'watch' && watchCur[s] < (WATCH_PLANS[s]?.length ?? 1) - 1) return 'NEXT PLAN →';
      return s === SITE_COUNT - 1 ? 'FINISH PART →' : null;
    },
    onIntroClosed(): void {
      if (!waitingForIntro) return;
      waitingForIntro = false;
      // The how-to-play card begins a full-game part, or the free period's play.
      if (phase === 'part') begin();
      else if (phase === 'free') api.loadSite(0, 'free');
    },
  };
  let waitingForIntro = false;

  // ---------- parts ----------
  function beginPart(i: number): void {
    partIdx = i;
    mode = order[i];
    phase = 'part';
    site = 0;
    api.setMode(mode);
    api.resetProgress();
    record('part_start', {order: order.join('-')});
    partStart = now();
    if (mode === 'play') {
      // The game's own how-to-play card; closing it begins the part.
      waitingForIntro = true;
      api.showIntro();
      hide(partCard);
    } else {
      document.getElementById('ptPartNo')!.textContent = 'PART ' + (i + 1) + ' OF ' + order.length;
      partTitle.textContent = PART_NAMES.watch;
      partText.textContent = 'This time you don’t plan anything. A demolition crew has four plans for each of the four sites, and you watch them go off, one after another. It moves on by itself: tap WATCH AGAIN to see one again, or the pause button, top left, to stop.';
      show(partCard);
      partBegin.onclick = () => {
        hide(partCard);
        begin();
      };
    }
  }

  /** The participant has read the card: load the first site. */
  function begin(): void {
    partStart = now();
    record('part_begin');
    api.loadSite(0, 'part_start');
  }

  function endPart(reason: string, auto = false): void {
    if (phase !== 'part') return;
    closeVisit(reason === 'complete' ? 'part_end' : reason);
    // A watch part that ran to its end says whether the countdown or a person ended it.
    record('part_end', {reason, ms: Math.round(now() - partStart), ...(mode === 'watch' && reason === 'complete' ? {auto} : {})});
    rec?.flush();
    waitingForIntro = false;
    hide(document.getElementById('intro')!);
    showRating(mode);
  }

  // Pressing CONTINUE with items unanswered asks once; a second press skips them (they stay null).
  let skipArmed = false;
  const unanswered = () => Object.values(ratings).filter((v) => v === null).length;
  rateGo.onclick = () => {
    const n = unanswered();
    if (n > 0 && !skipArmed) {
      skipArmed = true;
      rateMsg.textContent = n + ' not answered. Answer them, or press CONTINUE again to skip.';
      return;
    }
    skipArmed = false;
    rateMsg.textContent = '';
    record('rating', {ratingsVersion: RATINGS_VERSION, scale: [SCALE.min, SCALE.max], items: {...ratings}, ms: Math.round(now() - rateShownAt)});
    rec?.flush();
    hide(rateCard);
    if (partIdx + 1 < order.length) beginPart(partIdx + 1);
    else showFreeChoice();
  };

  // ---------- free choice ----------
  const freeCard = overlay(
    'ptFree',
    h('small', {class: 'mono'}, 'LAST BIT'),
    h('h2', {class: 'disp'}, 'YOUR CHOICE'),
    h('p', {class: 'ptp'}, 'For a few minutes, do whichever you like: plan demolitions yourself, or watch the crew’s. You can swap at any time from the pause menu (top left), and stop when you want to.'),
    h('div', {class: 'sec'}, h('button', {class: 'btn p disp', id: 'ptFreePlay', type: 'button'}, 'PLAY IT MYSELF'), h('button', {class: 'btn p disp', id: 'ptFreeWatch', type: 'button'}, 'WATCH THE CREW')),
  );
  // Extra menu buttons, shown only in the free-choice period.
  const swapBtn = h('button', {class: 'btn', id: 'ptSwap', type: 'button'}, 'Swap');
  const doneBtn = h('button', {class: 'btn', id: 'ptDone', type: 'button'}, 'I’m finished');
  const menuExtra = h('div', {class: 'sec ptMenuExtra'}, swapBtn, doneBtn);
  api.menuBar().before(menuExtra);

  let free: {startedAt: number; seg: Mode; segAt: number; ms: Record<Mode, number>; switches: number; timer: ReturnType<typeof setInterval>} | null = null;

  function showFreeChoice(): void {
    phase = 'free';
    mode = 'play';
    setContext();
    record('free_offer', {maxMs: FREE_CHOICE_MAX_MS});
    show(freeCard);
  }
  function startFree(first: Mode): void {
    hide(freeCard);
    app.classList.add('ptfree');
    mode = first;
    api.setMode(first);
    api.resetProgress();
    const t = now();
    free = {startedAt: t, seg: first, segAt: t, ms: {play: 0, watch: 0}, switches: 0, timer: setInterval(() => now() - t >= FREE_CHOICE_MAX_MS && endFree('timeout'), 500)};
    record('free_start', {first, maxMs: FREE_CHOICE_MAX_MS});
    swapBtn.textContent = swapText();
    if (first === 'play') {
      waitingForIntro = true;
      api.showIntro();
    } else api.loadSite(0, 'free');
  }
  const swapText = () => (mode === 'play' ? 'Watch the crew instead' : 'Play it myself instead');
  const freeInp = (m: Mode) => () => startFree(m);
  document.getElementById('ptFreePlay')!.onclick = freeInp('play');
  document.getElementById('ptFreeWatch')!.onclick = freeInp('watch');
  swapBtn.onclick = () => {
    if (!free) return;
    const t = now();
    free.ms[free.seg] += t - free.segAt;
    const from = free.seg;
    free.seg = free.seg === 'play' ? 'watch' : 'play';
    free.segAt = t;
    free.switches++;
    document.getElementById('menu')!.classList.remove('on');
    tele.emit('menu_close', {via: 'swap'});
    mode = free.seg;
    api.setMode(mode);
    record('free_switch', {from, to: mode, msInFrom: Math.round(free.ms[from])});
    swapBtn.textContent = swapText();
    api.loadSite(api.currentSite(), 'free');
  };
  doneBtn.onclick = () => endFree('done');

  function endFree(reason: string): void {
    if (!free || phase !== 'free') return;
    const f = free;
    clearInterval(f.timer);
    const t = now();
    f.ms[f.seg] += t - f.segAt;
    closeVisit('free_end');
    record('free_end', {reason, totalMs: Math.round(t - f.startedAt), msPlay: Math.round(f.ms.play), msWatch: Math.round(f.ms.watch), lastMode: f.seg, switches: f.switches});
    free = null;
    app.classList.remove('ptfree');
    document.getElementById('menu')!.classList.remove('on');
    finishSession('complete');
  }

  // ---------- end ----------
  // The facilitator's paper notes, typed or pasted here after the session, each line starting with its local clock time. One `notes` event per block.
  const notesIn = h('textarea', {id: 'ptSessionNotes', rows: '5', 'aria-label': 'Session notes', placeholder: '10:42 THEORY: the left side went first so it fell left'});
  const notesBtn = h('button', {class: 'btn', id: 'ptNotesSave', type: 'button'}, 'Save notes');
  const notesDone = h('small', {class: 'mono ptNotesDone', id: 'ptNotesDone', 'aria-live': 'polite'});
  /** Records what is in the box (if anything) and empties it. Copy and Download call this first, so typed notes are never left out. */
  function saveNotes(): void {
    const text = notesIn.value.replace(/\r\n?/g, '\n').trim();
    if (!text) return;
    const blocks: string[] = [];
    let cur = '';
    for (const line of text.split('\n')) {
      for (let k = 0; k < line.length || k === 0; k += SESSION_NOTES_MAX) {
        const part = line.slice(k, k + SESSION_NOTES_MAX);
        if (cur && cur.length + part.length + 1 > SESSION_NOTES_MAX) {
          blocks.push(cur);
          cur = '';
        }
        cur = cur ? cur + '\n' + part : part;
      }
    }
    if (cur) blocks.push(cur);
    // Session-level: not tied to a part or site (the summary attributes timed lines by their clock time).
    for (const b of blocks) record('notes', {text: b, part: null, mode: null, site: null});
    notesIn.value = '';
    notesDone.textContent = 'Saved ' + text.length + ' characters';
    rec?.flush();
  }
  notesBtn.onclick = saveNotes;
  const endCard = overlay(
    'ptEnd',
    h('h2', {class: 'disp'}, 'THANK YOU'),
    h('p', {class: 'ptp'}, 'That is the end. Please hand the phone back to the facilitator.'),
    h('small', {class: 'mono'}, 'FACILITATOR'),
    h('label', {class: 'fld', for: 'ptSessionNotes'}, 'Session notes (your paper notes, each line starting with its time, e.g. 10:42 THEORY: ...)'),
    notesIn,
    h('div', {class: 'sec'}, notesBtn),
    notesDone,
    statusLine(sinkStatus(true)),
    exportRow(
      () => local?.export() ?? '',
      () => fileName(),
      saveNotes,
    ),
    h('button', {class: 'btn', id: 'ptAgain', type: 'button'}, 'New session'),
  );
  document.getElementById('ptAgain')!.onclick = () => location.reload();

  function finishSession(reason: string): void {
    if (ended) return;
    phase = 'end';
    record('session_end', {reason});
    ended = true;
    rec?.flush();
    show(endCard);
  }

  // ---------- facilitator panel ----------
  const facStatus = h('small', {class: 'mono'});
  const noteIn = h('textarea', {id: 'ptNote', maxlength: String(NOTE_MAX), rows: '3', 'aria-label': 'Facilitator note'});
  const noteBtn = h('button', {class: 'btn', id: 'ptNoteAdd', type: 'button'}, 'Add note');
  const noteDone = h('small', {class: 'mono'});
  const endPartBtn = h('button', {class: 'btn', id: 'ptEndPart', type: 'button'}, 'End this part');
  const endSessBtn = h('button', {class: 'btn', id: 'ptEndSession', type: 'button'}, 'End the session');
  const facClose = h('button', {class: 'btn p disp', id: 'ptFacClose', type: 'button'}, 'BACK TO THE GAME');
  const facCard = overlay(
    'ptFac',
    h('h2', {class: 'disp'}, 'FACILITATOR'),
    facStatus,
    statusLine(sinkStatus(false)),
    h('label', {class: 'fld', for: 'ptNote'}, 'Note (typed by you; goes in the log with the time)'),
    noteIn,
    h('div', {class: 'sec'}, noteBtn),
    noteDone,
    h('div', {class: 'sec'}, endPartBtn, endSessBtn),
    exportRow(
      () => local?.export() ?? '',
      () => fileName(),
    ),
    facClose,
  );
  const disarm = () => {
    endPartBtn.dataset.armed = '';
    endSessBtn.dataset.armed = '';
    endPartBtn.textContent = 'End this part';
    endSessBtn.textContent = 'End the session';
  };
  const openFac = () => {
    if (!rec) return;
    facStatus.textContent = `${code} · ${phase.toUpperCase()}${phase === 'part' ? ' ' + (partIdx + 1) + ' (' + mode + ')' : ''} · SITE ${site + 1} · ${local?.events.length ?? 0} EVENTS`;
    noteDone.textContent = '';
    disarm();
    endPartBtn.disabled = phase !== 'part';
    endSessBtn.disabled = phase === 'end';
    record('facilitator_open');
    show(facCard);
  };
  const closeFac = () => {
    hide(facCard);
    record('facilitator_close');
  };
  facClose.onclick = closeFac;
  noteBtn.onclick = () => {
    const text = noteIn.value.trim().slice(0, NOTE_MAX);
    if (!text) return;
    record('note', {text});
    noteIn.value = '';
    noteDone.textContent = 'Added (' + text.length + ' characters)';
  };
  const twoTap = (btn: HTMLButtonElement, run: () => void) => {
    btn.onclick = () => {
      if (btn.dataset.armed !== '1') {
        disarm();
        btn.dataset.armed = '1';
        btn.textContent = 'Tap again to confirm';
        return;
      }
      disarm();
      hide(facCard);
      run();
    };
  };
  twoTap(endPartBtn, () => endPart('facilitator'));
  twoTap(endSessBtn, () => {
    if (phase === 'part') {
      closeVisit('session_end');
      record('part_end', {reason: 'facilitator_session_end', ms: Math.round(now() - partStart)});
    }
    if (phase === 'free' && free) {
      clearInterval(free.timer);
      free.ms[free.seg] += now() - free.segAt;
      closeVisit('session_end');
      record('free_end', {reason: 'facilitator_session_end', totalMs: Math.round(now() - free.startedAt), msPlay: Math.round(free.ms.play), msWatch: Math.round(free.ms.watch), lastMode: free.seg, switches: free.switches});
      free = null;
      app.classList.remove('ptfree');
    }
    hide(rateCard);
    document.getElementById('menu')!.classList.remove('on');
    finishSession('facilitator');
  });

  // The control that opens the panel: invisible, in the top edge, and it needs a long press.
  const facBtn = h('button', {class: 'ptFacBtn', id: 'ptFacBtn', type: 'button', 'aria-label': 'Facilitator panel (hold)'});
  app.append(facBtn);
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  const cancelHold = () => {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = null;
  };
  facBtn.addEventListener('pointerdown', () => {
    cancelHold();
    holdTimer = setTimeout(() => {
      holdTimer = null;
      openFac();
    }, FACILITATOR_HOLD_MS);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) facBtn.addEventListener(ev, cancelHold);
  facBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- start ----------
  startBtn.onclick = () => {
    if (!validCode()) return;
    code = codeIn.value.trim().toUpperCase();
    order = chosen('order') === 'play-watch' ? ['play', 'watch'] : ['watch', 'play'];
    const variant = chosen('pick') as PickVariant;
    // 'table' only if the code is in the table and the radios still say what the table says.
    const row = versionFor(code);
    const versionSource = row && row.order === chosen('order') && row.pick === variant ? 'table' : 'chosen';
    const session = code + '-' + Date.now().toString(36);
    local = new LocalSink(session);
    // The local sink first: Recorder.flush() then saves to this phone before it sends anything.
    dbSink = new DbSink(conn, session, {store: safeStorage()});
    sinks.push(local, dbSink);
    rec = new Recorder(session, sinks);
    api.setPickVariant(variant);
    api.setHost(host);
    tele.listen(onGame);
    hide(setup);
    record('session_start', {
      code,
      modeOrder: order,
      pickVariant: variant,
      versionSource,
      build: __BP_BUILD_ID__,
      logVersion: LOG_VERSION,
      ratingsVersion: RATINGS_VERSION,
      freeChoiceMaxMs: FREE_CHOICE_MAX_MS,
      sites: LEVELS.map((l) => l.name),
      viewport: {w: innerWidth, h: innerHeight, dpr: Math.round(devicePixelRatio * 100) / 100},
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      // Minutes behind UTC (new Date().getTimezoneOffset()), so the facilitator's local hh:mm notes can be lined up with the UTC `at` field.
      tzOffset: new Date().getTimezoneOffset(),
      storage: safeStorage() !== null,
    });
    beginPart(0);
  };
  const flushAll = () => rec?.flush();
  addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushAll());

  refreshStored();
  api.setHost(host);
  show(setup);
}
