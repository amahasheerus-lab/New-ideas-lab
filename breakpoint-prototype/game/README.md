# BREAKPOINT game module

The game logic extracted from `../index.html` into a TypeScript simulation, with
the tests that hold it to the council's evidence. `index.html` stays untouched as
the reference prototype.

## Layout

- `src/sim/`: the simulation. No DOM, no clocks, no `Math.random`, no
  engine-dependent maths.
  - `sim.ts`: planning, detonation and the fixed tick. Since item 7 each charge
    can have a firing time (`setTiming`, steps of 1/8 s from 0 to 2 s) and each
    Kicker an aim (`setAim`, one of 8 compass directions); unset, they keep the
    old behaviour (placement order 0.25 s apart, the automatic push).
  - `clock.ts`: turns real frame times into ticks; slow motion lives here.
  - `levels.ts`, `scoring.ts`: sites, the star rules (the prototype's) and the score (three parts, item 6).
  - `rng.ts`: Mulberry32, the council harness's generator.
  - `detmath.ts`, `physics.ts`: portable `sin`, `cos` and `atan2` (an fdlibm
    port), and matter.js 0.19.0 patched to use them.
- `src/app/`: the playable app (Vite, canvas). Two pages share the simulation,
  the sound engine (`sfx.ts`), the bakery's damage and the playtest layer:
  - `index.html` and `src/app/sun/`: the game since 2026-12-15, the owner's
    design "Let the sun in" (made in Claude Design), ported. `game.js` is its
    controller (camera, light, touch and the one button) driving `src/sim`;
    `scene.js`, `art.js`, `title.js` and `glyphs.js` draw it; `voices.ts` holds
    its interface sounds; `main.ts` wires the page, the game's destruction
    sounds, the bakery and the playtest. The design's code stays JavaScript,
    typed at its edges by the `.d.ts` files beside it; every change to it is
    marked `game:`. The owner's design files themselves are not in this
    repository.
  - `classic.html`: the earlier game. `main.ts` wires screen and input to the
    simulation; `render.ts` draws it; `effects.ts` and `sfx.ts` hold the
    cosmetic effects, sound and vibration, driven by the simulation's events and
    by a random generator of their own. `pick.ts` turns a finger's path into the
    column a release would pick (no DOM, no simulation). `style.css` and
    `classic.html` carry the prototype's markup and styles. The look review
    build (`npm run build:review`) is made from this page.
- `src/compat/prototype.ts`: drives the module the way the prototype ran
  (real-time slow motion, one shared random stream, cosmetic draws). It exists
  only to prove the extraction is faithful.
- `test/`: Vitest suites. Shared helpers live in `test/lib/`.
- `scripts/`: longer runs that write `reports/`. `scripts/site-search/` holds the exploratory tools used to look for site geometries (item 8; see its README).
- `golden/census.jsonl.gz`: the golden result for every plan in the council's
  census. `golden/levers.jsonl.gz`: the golden result of every plan with timing
  and aim that `scripts/levers.ts` ran (item 7). Both are on the prototype's
  sites (`PROTOTYPE_LEVELS`) and its neighbour-hit rule. `golden/sites.jsonl.gz`:
  the sites the game plays (`LEVELS`, item 8), under the game's rule.

## Plan ids

`test/lib/plans.ts` writes plans as steps in placement order, for example
`C0L>K1R`: a Charge on the ground floor's left column, then a Kicker on floor 1's
right column (columns `LMR` on 3-column sites, `LlrR` on 4). Item 7 adds two
optional suffixes per step: `@<ms>` sets the firing time in milliseconds after
detonation (a multiple of 125), and `/<compass>` aims a Kicker (`E`, `SE`, `S`,
`SW`, `W`, `NW`, `N`, `NE`; `S` is down). `C0L@0>K1R@500/W` fires the Charge at
once and the Kicker 0.5 s later, pushing west. Ids without suffixes mean what
they always did.

## Commands

Node 22.18 or later runs the TypeScript directly; only the app needs a build.

```sh
npm install
npm run dev               # the app, with hot reload
npm run build             # the app -> dist/ (relative paths, ready for a WebView)
npm run preview           # serve dist/
npm run compare           # app vs ../index.html in Chromium at 390x844 -> reports/render.json, reports/render/
npm test                  # unit, determinism, golden subset and quick S0 checks
npm run typecheck
node scripts/measure-item5.ts [label]  # effective column target sizes (about 6 min) -> reports/item5-<label>.json
npm run s0                # S0 study: repeatability gate and robustness report -> reports/s0.json
npm run golden            # re-check every golden plan (census and lever plans)
node scripts/levers.ts    # what timing and aim change on each site (item 7) -> reports/levers.json, golden/levers.jsonl.gz
node scripts/lever-steps.ts  # how results respond to finer timing and to each aim (item 7) -> reports/lever-steps.json
npm run measure:item6     # layout of the criteria and results at 390x844 and 360x640 -> reports/item6.json
npm run solve             # item 8: solve every site in LEVELS (par from data, robustness, chance rates, lesson share) -> reports/solve.json
npm run census            # regenerate the goldens on the prototype's sites and reports/census.json
npm run census:sites      # item 8: goldens on the game's sites (golden/sites.jsonl.gz) and reports/site-census.json
npm run verify:prototype  # replay the council's 13,155 runs in Chromium -> reports/prototype-fidelity.json
npm run cross-engine      # Node vs Chromium vs Bun -> reports/cross-engine.json (set BUN_PATH)
node scripts/slowmo-physics.ts  # why the game's census differs from the prototype's -> reports/slowmo-physics.json
```

The Chromium scripts use Playwright. They load it from the project, from
`PW_PATH`, or from the copy pre-installed in the Claude Code cloud container.
For Bun, install the binary package for your platform from npm, then point
`BUN_PATH` at it, for example
`npm i --prefix /tmp/bun @oven/bun-linux-x64` and
`BUN_PATH=/tmp/bun/node_modules/@oven/bun-linux-x64/bin/bun`.

## Playtest build (item 9)

```sh
npm run build:playtest    # -> dist-playtest/: static files, fonts inside, no test hook
node scripts/playtest-summary.ts export.jsonl ...   # one summary per session
```

The facilitator's materials are in `../playtest/`. The build is `vite build --mode playtest`:
`__BP_PLAYTEST__` is true only there, which removes `window.__bp`, ignores query strings,
keeps progress in memory, and loads `src/app/playtest/` (facilitator screen, the full game,
its rating, free play, the event log). Its only page is `index.html`, the design; `classic.html`
is not in it. Both pages report through `src/app/tele.ts`, which does
nothing without a listener. Data goes to `Sink`s (`playtest/telemetry.ts`): `LocalSink` (memory and
localStorage, export by Copy and by download as JSON Lines) and `DbSink` (`playtest/dbsink.ts`: the
database of the private page the build is published as, through `window.claude.use('db')`; off
anywhere else). `node scripts/db-to-jsonl.ts chunks.json` turns saved chunks back into JSON Lines.
The watch-only plans in `playtest/watch-plans.ts` are used by tests only; rating items are in
`playtest/ratings.config.ts` and are a draft for the owner to confirm.

## Rules for changing `src/sim`

- Time is simulated time only. One tick is 1/60 s, made of two matter.js steps
  of 1000/120 ms. Frame rate and slow motion change how many ticks run per real
  second, never what a tick does.
- Randomness comes only from the generator passed in, which is seeded per site.
  Cosmetic randomness belongs to the renderer.
- Trigonometry goes through `this.math` (detmath). `test/determinism.test.ts`
  scans the sources for anything else.
- A change that alters any result must regenerate the goldens
  (`npm run census`) in the same commit, with the reason in `../DECISIONS.md`.
