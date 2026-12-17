# BREAKPOINT: build plan (iOS first, Android second)

Status: agreed direction, 11 December 2026. Final review by the council and a red team, 17 December 2026: red flags, so the four-season build waits (`council-review/FINAL_REVIEW.md`). Source of truth for the evidence is
`council-review/COUNCIL_REVIEW.md`. Estimates below are judgement, not measurements.

## Who does what

- **Claude** does all coding, set-up, testing, build scripts, store metadata drafts and documentation.
- **The owner** watches and steers key decisions only. Claude decides everything else and records it in `DECISIONS.md`.
- Claude cannot do these, so the owner does them when asked: enrol in the Apple Developer Program, create the App Store Connect record, accept legal agreements, add signing secrets to the repository settings, install TestFlight builds on a real iPhone, recruit and run human playtests, and approve any spend.

## Stack decision (revised from the council's Unity suggestion)

The council suggested Unity because it assumed a human team. With Claude as the only builder, an editor-driven engine is a poor fit: scenes and prefabs are edited in a GUI, builds need a Mac and a licence. Instead:

- **TypeScript, a fixed-step deterministic simulation module with no DOM access, rendered with canvas/WebGL, bundled with Vite.** It extends the existing prototype and can be built and tested headlessly in Claude's own environment, including the census harness.
- **Capacitor** wraps it as an iOS app (then Android) with native haptics, purchases and safe-area handling through plugins.
- **Builds** run on GitHub Actions macOS runners with fastlane, so no Mac is needed locally. The owner supplies the Apple account and signing secrets once.
- **Risks to test, not assume:** WebView performance with a few hundred bodies on a mid-range iPhone; identical results across JavaScript engines (use only +, -, *, / and sqrt in the sim, or a fixed-point scheme, if trig differs); the isometric look in 2D canvas.
- **Fallback:** if the performance gate fails on a real iPhone, port the already-tested simulation to Godot or Unity. The sim module, level data, solver and tests carry over.

## Business model

Free with packs. First district free, further districts as one-time purchases (StoreKit, Restore Purchases). No loot boxes, energy timers or streak penalties. Ads only if opt-in. Prices are unknown; test with a fake-door price test during soft launch.

## Stages and gates

**Stage A: make it a fair, repeatable game (web, no Apple account needed).**
Gate to leave: the same plan gives the same result in at least 99% of re-runs across seeds and 30/60/120 fps (study S0; seeds vary attempt conditions such as frame timing, physics noise is fixed per site, see `DECISIONS.md`); then human study S1 (about 34 players) shows the full game beats watch-only; S4 one-thumb placement has no accidental detonations.

**Stage B: iOS slice.** Capacitor shell on TestFlight, native haptics, the four designed screens, district map, collapse HUD with replay, accessibility basics. Gate: steady 60 fps on the reference iPhone, S5 first-session pass rules.

**Stage C: soft launch.** One free district plus one pack, purchases, analytics, cloud save, retention tests (S8). Gate: thresholds fixed before launch.

**Stage D: Android.** Same codebase through Capacitor; device matrix, store listing.

## Stage A backlog (in order)

1. Extract the game logic from `index.html` into a TypeScript sim module: fixed step on simulated time, seeded random numbers, no DOM. Keep the old file untouched for comparison. **Done 2026-12-11** (`game/`, see `game/README.md`).
2. Turn the census harness into automated tests: golden results per plan, repeatability across seeds and frame rates (S0). **Done 2026-12-11:** S0 repeatability passes; see `game/reports/s0.json` and `DECISIONS.md`.
3. Port rendering and input onto the module with a Vite build, keeping the current look. **Done 2026-12-11** (`game/src/app/`, `npm run build`; still screens differ from the prototype by at most 0.16% of pixels, see `DECISIONS.md` and `game/reports/render.json`).
4. Quick fixes from the report: START button height, tap offset after Retry, real pause, confirmed reset, flash limit, canvas text size. **Done 2026-12-11** (`game/src/app/`, measured before and after in `game/reports/item4-*.json`; see `DECISIONS.md`).
5. Column picking that meets 44 pt: highlight on touch, target shown above the thumb, commit on release. **Done 2026-12-11** (`game/src/app/pick.ts`; 44 x 44 px cells for every column when the finger slides, measured in `game/reports/item5-*.json`; a bare tap keeps the 33 and 27 px geometry limit; see `DECISIONS.md`).
6. Retry keeps the plan; visible star criteria; one score with a breakdown. **Done 2026-12-11** (`game/src/app/`, `game/src/sim/scoring.ts`; goldens regenerated, only `score` changed; see `DECISIONS.md` and `game/reports/item6.json`).
7. Aimed Kicker and editable charge timing. **Done 2026-12-11** (`game/src/sim/sim.ts` `setTiming`/`setAim`, editor in `game/src/app/`; 1/8 s steps from 0 to 2 s and 8 aims; defaults bit-identical, goldens unchanged; lever plans pass S0 and agree across Node, Chromium and Bun; what the levers change per site in `game/reports/levers.json`; see `DECISIONS.md`).
8. A solver that validates every site (non-obvious best plan, par from data); retune Sites 01–03 and build 5–7 more. Acceptance includes robustness: winning plans must keep their stars with new physics-noise seeds (`npm run s0` reports it). Threshold (owner, 2026-12-11): each site's intended par plan keeps its stars in at least 90% of 20 new physics-noise seeds. **Done 2026-12-12 for four sites; S1's target of 6–8 sites is not met, so the owner chose a small playtest first (item 9).** The solver (`npm run solve`, `reports/solve.json`) passes every site: Signal House, Plinth Block, Core Wall and Parkside Tower (`game/src/sim/levels.ts`). Each intended par plan keeps its stars in at least 19 of 20 new noise seeds (hold-out 18 to 20 of 20); chance rates are 2.3–7.4% with random levers and 4.2–11.1% with defaults, falling steadily; at least 90% of winning plans use each lesson. Three distinct lessons (cut the zone side; the base is reinforced, cut one floor up; the zone side is reinforced, a Kicker in the middle); Parkside repeats Signal House's answer with a neighbour. Plinth Block and Core Wall use reinforced columns. Owner-delegated decisions: a fairer neighbour-hit rule, option (b) measured and rejected, an opt-in Cutter left in the simulation only. Twin Core and further sites are not built: no 3-bay or other design reached the lesson bar, and timing and aim cannot carry a lesson in this physics (see `DECISIONS.md`).
9. Telemetry and a private playtest build for a small think-aloud playtest and S4. Owner, 2026-12-12: run the small playtest first (about 8–12 players, full game against watch-only, on the four item 8 sites), then choose between a redesign of the planning half and the council's sandbox fallback on what players do; the full S1 (about 34 players) waits for that result. Owner, 2026-12-12: playtest data goes to the database of a private page on the owner's Claude account, with sessions run in person on the owner's phone (see `DECISIONS.md`). **Built and published 2026-12-12 (not yet run with players):** `npm run build:playtest`, watch-only mode, an event log saved to the page's database with the phone as a fallback, and facilitator materials in `playtest/`: a session script, an information and consent sheet, and the analysis plan. The rating items and the analysis plan are settled by Claude under the owner's delegation, and the owner may amend them before the first real session. The page is published privately on the owner's account as "BREAKPOINT playtest" (slug `38a7a029-3732-49a3-bf17-a5c64bb0e752`). Two pilot sessions, not counted, led to a longer watch part, a reminder on the rating screen and codes that cannot be names. The first two real sessions (P02, P03, 2026-12-14) stopped at the first watch-only clip because the part waited for a tap on NEXT; watch-only now moves on by itself and the facilitator screen takes the version from the code. After the facilitator's notes on those two sessions, a presentation pass went in (sound and motion of the destruction, the how-to-play card, the watch-only introduction and a rating item for the destruction), P02 and P03 became pilot sessions, and counting restarted at P05 on build 671749b. The owner played under P05 on 2026-12-15 (a check run, not counted). After the owner's notes, a second tap on a charge now removes it, a hit on the bakery shows damage, glass has new sound choices and, by the owner's decision, the watch-only part is gone: a session is now the full game, its rating and up to 4 minutes of optional free play. Then, before P06, the owner's own design, "Let the sun in" (made in Claude Design), replaced the game's look and its pick, on the owner's instruction: every player plays the same version (log version 6), and the earlier game stays as `game/classic.html`. Counting starts at P06 on build 3eca0ee, which the page runs. Without the comparison with watch-only, a sandbox result needs its own test before any pivot (see `DECISIONS.md`). **Final review, 2026-12-17** (`council-review/FINAL_REVIEW.md`): no counted player yet, three of four sites show or name their answer, the Stage A gate cannot be measured as written since watch-only was removed, and no source of 40 stages is measured. The owner's four-season build therefore waits for the owner's decision on the gate. P06 and P07 were check runs, so counting starts at P08.
10. In parallel from about week 3: Capacitor shell spike and TestFlight pipeline (needs the owner's Apple account).

## Standing rules

- Repeatability is a hard requirement; no content ships without passing the solver and S0.
- Do not invent numbers, studies or citations; mark assumptions; British spelling.
- Commit on `claude/...` branches, no pull requests unless asked.
