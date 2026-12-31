/**
 * The playtest session: facilitator screen, the full game (one part, ended from
 * the facilitator's panel or after the last site), its rating screen, an optional
 * free-play period (carry on with any site, or stop), and the log of all of it.
 * The watch-only part was removed on 2026-12-15 (the owner's decision); log
 * version 5 has no watch part, no watch rating and no watch mode in free play.
 * From log version 6 the game is the owner's design (sun/main.ts): its title's
 * demolition is the how-to-play, and its list of sites is the menu.
 *
 * The game does not know any of this. It reports through `tele` and asks the
 * host for the few things the session decides (what Next does). This module
 * exists only in the playtest build. In the remote build (the Android test app,
 * `__BP_REMOTE__`) there is no facilitator: the first screen gives the information
 * and asks for consent, the tester can stop from the list of sites, questions
 * follow free play, and the last screen sends the file from the phone (remote.ts).
 */
import './playtest.css';
import {tele, type GameApi, type Host, type Mode} from '../tele.ts';
import {CODE_PATTERN, DESIGN, FACILITATOR_HOLD_MS, FREE_CHOICE_MAX_MS, LOG_VERSION, NOTE_MAX, PICK, PLAYTEST_LEVELS, SESSION_NOTES_MAX, SITE_COUNT} from './config.ts';
import {itemsFor, RATINGS_VERSION, SCALE} from './ratings.config.ts';
import {Connection, DbSink, DownloadsBridge, readProgress, statusText, type ClaudeHost, type Status} from './dbsink.ts';
import {copyText, downloadText, LocalSink, parseJsonl, Recorder, safeStorage, type Sink} from './telemetry.ts';
import {STORE_PREFIX} from './config.ts';
import {ANSWER_MAX, CHOICE_QUESTIONS, CHOICES, CONSENT, GENERAL_PROMPT, INFO, INTRO, OTHER_PROMPT, REASON_PROMPT, REMOTE_QUESTIONS_VERSION, REMOTE_SHEET_VERSION, platform, shareFile, type Choice} from './remote.ts';

type Kid = Node | string;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
}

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
  /** The parts, in order: only the full game since log version 5. */
  const order: Mode[] = ['play'];
  let phase: 'setup' | 'part' | 'rate' | 'free' | 'ask' | 'end' = 'setup';
  let partIdx = 0;
  let partStart = 0;
  let mode: Mode = 'play';
  let site = 0;
  let visit: Visit | null = null;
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
  const codeErr = h('small', {class: 'ptErr', id: 'ptCodeHelp'}, 'A code from your sheet, like P05: letters, then digits. Never a name.');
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
  // The remote test app: no facilitator. The tester reads the information, ticks the three boxes and types the code the organiser sent.
  const consentBoxes = __BP_REMOTE__ ? CONSENT.map((c) => h('input', {type: 'checkbox', id: 'ptConsent-' + c.id, 'data-consent': c.id})) : [];
  const consentOk = () => consentBoxes.every((b) => b.checked);
  const earlier = h('small', {class: 'mono', id: 'ptEarlier'});
  if (__BP_REMOTE__) {
    codeErr.textContent = 'A code like P08: a letter, then digits. Never your name.';
    startBtn.textContent = 'START';
    const n = LocalSink.storedSessions().length;
    earlier.textContent = n ? 'Results from an earlier start are saved on this phone; they are sent with this one.' : '';
  }
  const setup = __BP_REMOTE__
    ? overlay(
        'ptSetup',
        h('h2', {class: 'disp'}, 'BREAKPOINT TEST'),
        h('small', {class: 'mono'}, 'BUILD ' + __BP_BUILD_ID__),
        h('p', {class: 'ptp'}, INTRO),
        h('details', {class: 'ptInfo', open: ''}, h('summary', {}, 'The information'), ...INFO.flatMap((sec) => [h('h3', {}, sec.head), ...sec.paras.map((t) => h('p', {class: 'ptp'}, t))])),
        ...CONSENT.map((c, i) => h('label', {class: 'ptCheck', for: 'ptConsent-' + c.id}, consentBoxes[i], c.text)),
        h('label', {class: 'fld', for: 'ptCode'}, 'Your tester code (the organiser sends it to you)'),
        codeIn,
        codeErr,
        startBtn,
        earlier,
      )
    : overlay(
    'ptSetup',
    h('h2', {class: 'disp'}, 'PLAYTEST SETUP'),
    h('small', {class: 'mono'}, 'FACILITATOR ONLY · BUILD ' + __BP_BUILD_ID__),
    h('label', {class: 'fld', for: 'ptCode'}, 'Participant code'),
    codeIn,
    codeErr,
    startBtn,
    connLine,
    resumeBox,
    stored,
    exportRow(() => LocalSink.exportAllStored(), () => 'breakpoint-playtest-all.jsonl'),
    clearBtn,
  );
  const validCode = () => CODE_PATTERN.test(codeIn.value.trim());
  const ready = () => validCode() && (!__BP_REMOTE__ || consentOk());
  codeIn.oninput = () => {
    startBtn.disabled = !ready();
    codeErr.classList.toggle('bad', codeIn.value.trim() !== '' && !validCode());
  };
  for (const b of consentBoxes) b.onchange = () => (startBtn.disabled = !ready());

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

  /** The best stars on each site over the whole session (the part and free play): the questions at the end ask about three-star hint-free sites. */
  const best = new Map<number, number>();

  // ---------- the game's events ----------
  function onGame(type: string, f: Record<string, unknown>): void {
    if (!rec || ended) return;
    if (phase !== 'part' && phase !== 'free') return;
    switch (type) {
      case 'site_load': {
        const s = f.site as number, cause = String(f.cause);
        if (visit && visit.site === s && visit.mode === mode && (cause === 'retry' || cause === 'restart')) {
          // Another go on the same site stays in the same visit.
          visit.loads++;
          visit.retries++;
          visit.attemptDone = false;
        } else {
          closeVisit(cause === 'next' ? 'next' : cause === 'menu' ? 'menu_jump' : cause);
          visit = {site: s, mode, startedAt: now(), loads: 1, retries: 0, results: 0, bestStars: 0, cleared: false, attemptDone: false, pausedMs: 0, menuAt: 0};
        }
        site = s;
        if (free) free.sites.add(s), free.loads++;
        break;
      }
      case 'result':
        best.set(site, Math.max(best.get(site) ?? 0, f.stars as number));
        if (free) free.results++;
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
  // The design's game has no watch-only mode; the host's watch hooks are never asked.
  const host: Host = {
    watchPlan: () => null,
    onNext(s: number): boolean {
      if (phase !== 'part') return false;
      if (s < SITE_COUNT - 1) api.loadSite(s + 1, 'next');
      else endPart('complete');
      return true;
    },
    watchHint: () => '',
    nextLabel(s: number): string | null {
      if (phase !== 'part') return null;
      // On the button's cap after the last site: short enough for it.
      return s === SITE_COUNT - 1 ? 'FINISH' : null;
    },
    onIntroClosed(): void {
      if (!waitingForIntro) return;
      waitingForIntro = false;
      // The title's demolition (the game's how-to-play: hold, then let go) begins the full-game part.
      if (phase === 'part') begin();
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
    // The game's title: bringing the word down is how to play; when it ends, the part begins.
    waitingForIntro = true;
    api.showIntro();
  }

  /** The participant has read the card: load the first site. */
  function begin(): void {
    partStart = now();
    record('part_begin');
    api.loadSite(0, 'part_start');
  }

  function endPart(reason: string): void {
    if (phase !== 'part') return;
    closeVisit(reason === 'complete' ? 'part_end' : reason);
    record('part_end', {reason, ms: Math.round(now() - partStart)});
    rec?.flush();
    waitingForIntro = false;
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
    else showFreePlay();
  };

  // ---------- free play ----------
  // After the rating: carry on with any site for up to FREE_CHOICE_MAX_MS, or stop. Whether and how long players carry on is the measure.
  const freeCard = overlay(
    'ptFree',
    h('small', {class: 'mono'}, 'LAST BIT'),
    h('h2', {class: 'disp'}, 'FREE PLAY'),
    h('p', {class: 'ptp'}, 'If you like, carry on with any site for a few more minutes: pick one from the list. Or stop now. Either is fine, and you can stop whenever you like.'),
    h('div', {class: 'sec'}, h('button', {class: 'btn p disp', id: 'ptFreePlay', type: 'button'}, 'CARRY ON'), h('button', {class: 'btn p disp', id: 'ptFreeStop', type: 'button'}, 'I’M FINISHED')),
  );
  // The stop button, on screen for the whole free-play period, and again on the list of sites.
  const stopBtn = h('button', {class: 'btn ptFreeDone', id: 'ptFreeDone', type: 'button'}, 'I’M FINISHED');
  // Right after the canvas, so the menu, the results sheet and every overlay draw over it.
  document.getElementById('cv')!.after(stopBtn);
  const doneBtn = h('button', {class: 'btn', id: 'ptDone', type: 'button'}, 'I’m finished');
  const menuExtra = h('div', {class: 'sec ptMenuExtra'}, doneBtn);
  api.menuBar().before(menuExtra);
  // The remote test app has no facilitator to end the part: the list of sites offers a stop (tapped twice) during it.
  if (__BP_REMOTE__) {
    app.classList.add('ptremote');
    const stopPartBtn = h('button', {class: 'btn', id: 'ptStopPart', type: 'button'}, 'I want to stop');
    menuExtra.prepend(stopPartBtn);
    stopPartBtn.onclick = () => {
      if (phase !== 'part') return;
      if (stopPartBtn.dataset.armed !== '1') {
        stopPartBtn.dataset.armed = '1';
        stopPartBtn.textContent = 'Tap again to stop';
        return;
      }
      stopPartBtn.dataset.armed = '';
      stopPartBtn.textContent = 'I want to stop';
      endPart('tester_stop');
    };
  }

  /** The free-play period: when it began, the sites loaded (each counts once), loads and results. */
  let free: {startedAt: number; sites: Set<number>; loads: number; results: number; timer: ReturnType<typeof setInterval>} | null = null;

  function showFreePlay(): void {
    phase = 'free';
    mode = 'play';
    setContext();
    record('free_offer', {maxMs: FREE_CHOICE_MAX_MS});
    show(freeCard);
  }
  function startFree(): void {
    hide(freeCard);
    app.classList.add('ptfree');
    api.setMode('play');
    const t = now();
    free = {startedAt: t, sites: new Set(), loads: 0, results: 0, timer: setInterval(() => now() - t >= FREE_CHOICE_MAX_MS && endFree('timeout'), 500)};
    record('free_start', {maxMs: FREE_CHOICE_MAX_MS});
    // Stars stay from the part. The list of sites opens, so the player chooses where to carry on.
    api.showSites('free');
  }
  document.getElementById('ptFreePlay')!.onclick = startFree;
  // Stopping at the offer: free play was declined, and the log says so with a zero length.
  document.getElementById('ptFreeStop')!.onclick = () => {
    if (phase !== 'free' || free) return;
    hide(freeCard);
    record('free_end', {reason: 'declined', totalMs: 0, sites: 0, loads: 0, results: 0});
    afterFree('complete');
  };
  stopBtn.onclick = () => endFree('done');
  doneBtn.onclick = () => endFree('done');

  /** Closes the free-play period into its `free_end` event. */
  function closeFree(reason: string): void {
    if (!free) return;
    const f = free;
    clearInterval(f.timer);
    closeVisit(reason === 'facilitator_session_end' ? 'session_end' : 'free_end');
    record('free_end', {reason, totalMs: Math.round(now() - f.startedAt), sites: f.sites.size, loads: f.loads, results: f.results});
    free = null;
    app.classList.remove('ptfree');
  }
  function endFree(reason: string): void {
    if (!free || phase !== 'free') return;
    closeFree(reason);
    afterFree('complete');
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
  /** The remote test app's last screen: SEND RESULTS hands every session stored on the phone (an interrupted first start included) to Android's share sheet. */
  function sendRow(): HTMLElement {
    const status = h('small', {class: 'mono ptstat', id: 'ptSendStatus', 'aria-live': 'polite'});
    const send = h('button', {class: 'btn p disp', id: 'ptSend', type: 'button'}, 'SEND RESULTS');
    const copy = h('button', {class: 'btn', id: 'ptCopy', type: 'button'}, 'Copy instead');
    // Chat and mail apps accept .txt more readily than .jsonl; the content stays JSON Lines.
    const name = () => fileName().replace(/\.jsonl$/, '.txt');
    send.onclick = () => {
      rec?.flush();
      const t = LocalSink.exportAllStored();
      const n = t.split('\n').filter(Boolean).length;
      status.textContent = 'Opening…';
      void shareFile(name(), t).then((r) => {
        if (r === 'unavailable') {
          // Not in the Android app (a browser, the tests): a download instead.
          downloadText(name(), t);
          status.textContent = 'Download started: ' + n + ' events';
        } else status.textContent = r === 'shared' ? 'Shared ' + n + ' events. Please check that the file reached the organiser.' : r === 'cancelled' ? 'Not sent: tap SEND RESULTS again' : 'Sending did not work: use Copy instead and paste it into your message';
      });
    };
    copy.onclick = () => {
      rec?.flush();
      const t = LocalSink.exportAllStored();
      void copyText(t).then((ok) => {
        status.textContent = ok ? 'Copied ' + t.split('\n').filter(Boolean).length + ' events: paste them into your message' : 'Copy was refused: use SEND RESULTS';
      });
    };
    return h('div', {class: 'ptexp'}, h('div', {class: 'sec'}, send, copy), status);
  }

  // ---------- remote: the questions after free play (after, so they cannot change how anyone plays) ----------
  const askReasons = h('div', {class: 'rlist', id: 'ptAskReasons'});
  const askChoices = h('div', {class: 'rlist', id: 'ptAskChoices'});
  const askOther = h('textarea', {id: 'ptAskOther', rows: '3', maxlength: String(ANSWER_MAX), 'aria-label': OTHER_PROMPT});
  const askMsg = h('p', {class: 'ptp ptRateMsg', id: 'ptAskMsg', 'aria-live': 'polite'});
  const askGo = h('button', {class: 'btn p disp', id: 'ptAskGo', type: 'button'}, 'CONTINUE');
  const askCard = __BP_REMOTE__
    ? overlay('ptAsk', h('small', {class: 'mono'}, 'LAST QUESTIONS'), h('h2', {class: 'disp'}, 'A FEW QUESTIONS'), h('p', {class: 'ptp'}, 'Answer what you can. You can skip any of them.'), askReasons, askChoices, h('label', {class: 'fld', for: 'ptAskOther'}, OTHER_PROMPT), askOther, askMsg, askGo)
    : null;
  let ask: {reason: string; shownAt: number; boxes: {site: number | null; box: HTMLTextAreaElement}[]; choice: Record<string, Choice | null>; skipArmed: boolean} | null = null;

  /** After free play (or declining it): the remote test app asks its questions first; the facilitated session ends at once. */
  function afterFree(reason: string): void {
    if (askCard) showQuestions(reason);
    else finishSession(reason);
  }
  function showQuestions(reason: string): void {
    phase = 'ask';
    // The hint-free sites (02 onwards) with three stars at some point in the session; with none, one general question.
    const three = PLAYTEST_LEVELS.map((_, i) => i).filter((i) => i >= 1 && best.get(i) === 3);
    const boxes = (three.length ? three : [null]).map((i) => ({site: i, box: h('textarea', {rows: '3', maxlength: String(ANSWER_MAX), 'data-site': i === null ? 'none' : String(i), 'aria-label': i === null ? GENERAL_PROMPT : PLAYTEST_LEVELS[i].name + '. ' + REASON_PROMPT})}));
    askReasons.replaceChildren(...boxes.map(({site: i, box}) => h('div', {class: 'ritem'}, h('div', {class: 'rtx'}, i === null ? GENERAL_PROMPT : String(i + 1).padStart(2, '0') + ' ' + PLAYTEST_LEVELS[i].name + '. ' + REASON_PROMPT), box)));
    const choice: Record<string, Choice | null> = Object.fromEntries(CHOICE_QUESTIONS.map((q) => [q.id, null]));
    askChoices.replaceChildren(
      ...CHOICE_QUESTIONS.map((q) => {
        const btns = CHOICES.map((c) => h('button', {class: 'rb', type: 'button', 'data-q': q.id, 'data-v': c.v, 'aria-pressed': 'false'}, c.label));
        btns.forEach((b, k) => {
          b.onclick = () => {
            choice[q.id] = CHOICES[k].v;
            if (ask) ask.skipArmed = false;
            askMsg.textContent = '';
            btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          };
        });
        return h('div', {class: 'ritem', role: 'group', 'aria-label': q.text}, h('div', {class: 'rtx'}, q.text), h('div', {class: 'scale'}, ...btns));
      }),
    );
    askOther.value = '';
    askMsg.textContent = '';
    ask = {reason, shownAt: now(), boxes, choice, skipArmed: false};
    record('questions_shown', {version: REMOTE_QUESTIONS_VERSION, sites: three});
    show(askCard!);
  }
  // As with the ratings: CONTINUE with a choice unanswered asks once; a second press skips (the answer stays null).
  askGo.onclick = () => {
    const st = ask;
    if (!st || phase !== 'ask') return;
    const left = Object.values(st.choice).filter((v) => v === null).length;
    if (left > 0 && !st.skipArmed) {
      st.skipArmed = true;
      askMsg.textContent = left + ' not answered. Answer them, or press CONTINUE again to skip.';
      return;
    }
    record('remote_answers', {
      version: REMOTE_QUESTIONS_VERSION,
      reasons: st.boxes.map(({site: i, box}) => ({site: i, text: box.value.trim().slice(0, ANSWER_MAX)})),
      ...st.choice,
      other: askOther.value.trim().slice(0, ANSWER_MAX),
      ms: Math.round(now() - st.shownAt),
    });
    hide(askCard!);
    ask = null;
    finishSession(st.reason);
  };

  const endCard = __BP_REMOTE__
    ? overlay(
        'ptEnd',
        h('h2', {class: 'disp'}, 'THANK YOU'),
        h('p', {class: 'ptp'}, 'Last step: send your results to the organiser. Tap SEND RESULTS and choose how to send the file: by email, for example, or save it to your files and attach it to your message on the platform where you accepted this task.'),
        sendRow(),
        h('small', {class: 'mono'}, 'The file holds your tester code, never your name. Once the organiser has it, you can uninstall the app.'),
      )
    : overlay(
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
  const again = document.getElementById('ptAgain');
  if (again) again.onclick = () => location.reload();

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
    if (phase === 'free') closeFree('facilitator_session_end');
    hide(rateCard);
    hide(freeCard);
    finishSession('facilitator');
  });

  // The control that opens the panel: invisible, in the top edge, and it needs a long press.
  const facBtn = h('button', {class: 'ptFacBtn', id: 'ptFacBtn', type: 'button', 'aria-label': 'Facilitator panel (hold)'});
  // The remote test app has no facilitator, so no panel.
  if (!__BP_REMOTE__) app.append(facBtn);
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
    if (!ready()) return;
    code = codeIn.value.trim().toUpperCase();
    const session = code + '-' + Date.now().toString(36);
    local = new LocalSink(session);
    // The local sink first: Recorder.flush() then saves to this phone before it sends anything.
    // The remote test app has no page to save to: the phone keeps the session until the tester sends it.
    dbSink = __BP_REMOTE__ ? null : new DbSink(conn, session, {store: safeStorage()});
    sinks.push(local, ...(dbSink ? [dbSink] : []));
    rec = new Recorder(session, sinks);
    api.setHost(host);
    tele.listen(onGame);
    hide(setup);
    record('session_start', {
      code,
      modeOrder: order,
      // One way to pick a column for everyone since log version 6: the design's (see config.ts).
      pickVariant: PICK,
      design: DESIGN,
      build: __BP_BUILD_ID__,
      logVersion: LOG_VERSION,
      ratingsVersion: RATINGS_VERSION,
      freeChoiceMaxMs: FREE_CHOICE_MAX_MS,
      sites: PLAYTEST_LEVELS.map((l) => l.name),
      viewport: {w: innerWidth, h: innerHeight, dpr: Math.round(devicePixelRatio * 100) / 100},
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      // Minutes behind UTC (new Date().getTimezoneOffset()), so the facilitator's local hh:mm notes can be lined up with the UTC `at` field.
      tzOffset: new Date().getTimezoneOffset(),
      storage: safeStorage() !== null,
      ...(__BP_REMOTE__ ? {flow: 'remote', consent: {version: REMOTE_SHEET_VERSION, ...Object.fromEntries(CONSENT.map((c, i) => [c.id, consentBoxes[i].checked]))}} : {}),
    });
    // The phone's model and Android version, from the app (the information sheet says so), so frame timings can be told apart by phone.
    if (__BP_REMOTE__) void platform().then((p) => record('device', {platform: p, userAgent: navigator.userAgent}));
    beginPart(0);
  };
  const flushAll = () => rec?.flush();
  addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushAll());

  refreshStored();
  api.setHost(host);
  show(setup);
}
