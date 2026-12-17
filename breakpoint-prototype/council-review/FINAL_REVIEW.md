# BREAKPOINT: final review by the council and a red team

*17 December 2026. The game at build `3eca0ee` (16 December): the owner's design "Let the sun in" running on the game's tested simulation, with four sites. The first review is `COUNCIL_REVIEW.md` (10 December). The same review as a page, private to the owner: **BREAKPOINT final review**, https://claude.ai/artifact/4rxap75N4US2rW3QWTm8FH.*

> **Bottom line: not yet.** There are four red flags against building four seasons of ten stages now, so, on the owner's own condition, that build does not start.
>
> - **What works:** the engineering is unusually sound, and the owner's design is the game's best face yet.
> - **What nobody knows:** whether new players enjoy finding answers themselves. No counted player has played any build, and three of the four sites show or name their answer.
> - **What is unproven:** that this physics can supply 40 stages. So far it has given three distinct answers, each a single action.
>
> All four flags can be settled in two to four weeks. The owner's decision is how the Stage A gate should read (section 7).
>
> **Update, 17 December:** the owner adopted the proposed gate (section 7). It is now the Stage A gate in `PLAN.md`, and its exact measures are fixed in `playtest/ANALYSIS_PLAN.md` before P08.

## How to read this report

**Who is speaking.**
- The council's six seats and the red team's five are modelled perspectives: Claude's own assessment of how people in those disciplines and roles typically judge this kind of evidence.
- No real person, studio or company was consulted, and none is quoted or named.
- The red team's seats are modelled on roles found at mobile studios whose games have topped the grossing charts. That describes the kind of experience the seats speak from. It does not claim any studio's view or data.

**How it was run.**
1. Claude, the builder, wrote an evidence brief (`final-review/EVIDENCE_BRIEF.md`).
2. Two separate Claude reviewers, which had not built the game, wrote the council's and the red team's findings from the brief, the repository and screenshots of the current build. Their full texts are `final-review/council.md` and `final-review/redteam.md`.
3. Claude checked the numbers they used against the repository and wrote this synthesis. Corrections are listed in the appendix.

**Labels.**
- **Measured:** from an automated run, a file or a session log.
- **Estimate:** worked out, with the arithmetic shown.
- **Assumption:** judgement.
- Pass marks are proposals, not industry benchmarks. Nobody has supplied market data, so there are no market figures.

## 1. Verdict

**Build 4 × 10 now? No.** Five of the council's six seats and four of the red team's five see at least one Blocker. The remaining two, the visual perception scientist and the mobile technical director, see Majors only. The technical director would greenlight conditionally, once the game is proven on a real phone and its stages load from data.

| Council seat | 10 Dec | Now | In one line |
|---|---|---|---|
| Cognitive neuroscientist | 4 | 4 | Plans now cause outcomes; little is left to predict, and Kicker aim behaves like noise |
| Behavioural psychologist | 3 | 3 | Cleaner rewards and a written ethics line; no sign yet that players want more |
| Visual perception scientist | 4 | 4 | Bigger tower, a steel look for reinforced columns; the load view still says nothing |
| Senior game designer | 3 | 2 | The strongest hook yet; the measured depth is one tap on three ideas |
| UX and human factors | 3 | 4 | Touch geometry passes on the owner's phone; never tested with real users |
| Experimental psychologist | 3 | 3 | S0 is exemplary; no human evidence, and the gate's comparison is gone |

| Red-team seat | Greenlight 4 × 10 now? | In one line |
|---|---|---|
| Former portfolio and greenlight lead | No | The gate is unmet, no player has been counted, and the pivot is still open |
| Former live-ops and economy lead | No | Nothing is saved, no player has returned, and physics perks would break validation |
| Former user-acquisition and marketing lead | No | No market, price or acquisition data; the collapse is untested as an ad |
| Former content and level-production lead | No | Four sites, three answers, two-bay towers of six or seven floors only |
| Former mobile technical director | Conditional | The core can carry 40 stages once proven on a real phone, with stages loaded from data |

## 2. Red flags and what clears each

Severity: **Blocker** = do not build 4 × 10 until cleared. **Major** = must be designed for before content is built at scale. **Minor** = fix when convenient. "Who decides" follows the owner's rule: the owner decides spend, accounts, store listings, a changed gate or a pivot, and Claude decides the rest.

| # | Flag | Severity | Evidence | What clears it | Who decides |
|---|---|---|---|---|---|
| B1 | **No counted player has played any build.** Counting began at P02 and restarted at P05 and P06, each time after the build changed. P06 and P07 were check runs | Blocker | Playtest database; `DECISIONS.md` 2026-12-14, 2026-12-15 | Freeze one build and count 8–12 first-time players from P08, fixing only faults that stop a session. The owner's own checks use T codes | The owner runs and recruits; Claude freezes the build and reads each session |
| B2 | **The sites give their answers away,** so this build cannot show unaided solving | Blocker | `game.js` lines 24–30: site 01's column flashes ("Cut the flashing column."); site 02's tip says "Cut higher."; site 03's flashes and says "Pull a column sideways to kick."; site 04's answer is site 01's (C0R) | Before counting, keep site 01 as the tutorial. Give sites 02–04 neutral tips and no flash. The council also asks for a hint-free block of mirrored sites, re-checked by the solver and S0, because the zone's side changes the physics | Claude; the owner sees it first, because it changes the design's words |
| B3 | **The Stage A gate cannot be measured as written,** and the pivot between a redesign and a sandbox is open | Blocker | `PLAN.md` (S1: the full game beats watch-only); watch-only removed 2026-12-15 | The owner restates the gate before P08 (proposal in section 7), or brings back a comparison arm, watch-only or a sandbox, for a full S1 | Owner (a gate change) |
| B4 | **No measured source of 40 stages.** Three distinct answers in four sites (C0R, C1R, K1M), all single actions; only two-bay towers pass; timing and aim cannot carry a lesson in this physics | Blocker | `DECISIONS.md` 2026-12-11, 2026-12-12; `game/reports/solve.json`, `physics-variants.json`; `final-review/measure/one-action.json` | A timeboxed content spike: 10 stages that pass the unchanged solver bars and S0, with no answer used more than twice and one new mechanic. If it fails, the pivot question returns | Claude runs it; the owner decides any pivot, or a change to the 18-of-20 bar |
| M1 | **Kicker aim behaves like noise,** and a drift of more than 20 px turns a tap into a kick | Major | On Core Wall, K1M earns 3★ aimed E, SE, W or NE and fails at the other four aims (`one-action.json`); `game.js` line 102 | Decide aim before the count build: either the site sets the aim, or the drag stays and `RANDOM?` notes are counted. Count kicks nobody meant under S4 | Claude; the owner sees it first (it changes the design) |
| M2 | **Touch targets for taller buildings and small phones** | Major | At 393 × 647, storeys are under 44 pt above 6 floors, or above 7 with a neighbour. On a 360 × 640 phone only a 6-floor site without a neighbour passes (49.3 pt) (`storey.json`). S4 has not run | A camera that frames by storey before any taller site, or any neighbour on small phones; S4 on three phone sizes | Claude; the owner recruits, and buys a phone only if needed |
| M3 | **Never measured on a real phone;** no reference phone named; no app shell or store account | Major | `DECISIONS.md` 2026-12-16 (container figures only); `PLAN.md` item 10; no Capacitor in `game/package.json` | Put the frame recorder in the design build. The owner plays five Parkside collapses and names the phone. Then a Capacitor and TestFlight spike once the account exists | Owner (account, fee, phone); Claude |
| M4 | **Nothing is saved, and the design is built for exactly four sites** | Major | `game.js`: four-element arrays (line 36), the end after the fourth site (line 142), the Kicker unlocked by position (line 102), the list's four bands (line 277) | Stages loaded from data, a local save and a season map, built before content | Claude |
| M5 | **Misses are dull and trying each column works** | Major | 16 of 18 single taps on Signal House and 9 of 10 on Plinth Block leave the building standing (`one-action.json`). Trying each column in turn finds 3★ within 17 and 10 tries. **Estimate:** 2 winners among 18 → at most 18 − 2 + 1 = 17 | Stages where a miss still falls and shows which way; a mark for 3★ at the first try; count changed against repeated retries | Claude |
| M6 | **The load view carries no information about the site** | Major | It is floor height plus 0.35 for each neighbouring charge (`sim.ts` `stress()`), in one colour family (`scene.js` `heat()`), so it says "low columns carry most" everywhere, including on Core Wall, where the answer is a middle Kicker | Drop it, or show what matters with more than colour; a 2-second judgement test (S3-lite) | Claude |
| M7 | **No market, price or acquisition data,** and what a season is worth is unknown | Major | None exists in the repository. **Estimate:** a season of 10 stages lasts 10 × 22–83 s = 3.7–13.8 min at the pilots' pace | A desk scan of competitors from public sources; time per hint-free site from counted sessions; then a fake-door or two-hook test | Claude (the scan); owner (spend, accounts, prices, listing) |
| M8 | **Perks could break validation or sell power** | Major | A site ships only if its par plan keeps its stars on 18 of 20 new seeds (`PLAN.md` item 8). A stronger Kicker kept 3★ on only 0–4 of 20 (`DECISIONS.md` 2026-12-12). **Estimate:** validating four on/off physics perks in every state takes 16 × 40 × 103.5 s ≈ 18 h of solver time (mean 103.5 s a site from `solve.json`) | Perks only inform or decorate. Any physics change is validated in every state, and 3★ stays reachable without perks | Owner (monetisation); Claude |
| M9 | **The solver's chance and lesson bars are the builder's own** | Major | "12% and 90% are my choices" (`DECISIONS.md` 2026-12-11). Only the 18-of-20 robustness bar is the owner's | Playtest the near-miss designs (best 76% and 78% of random winners) as candidate stages, so players validate or loosen the bars | Claude; the owner if the 18-of-20 bar is to change |
| m1 | **The count is out of step with the documents** | Minor | `playtest/SESSION_SCRIPT.md` said counting starts at P06 | P06 and P07 logged as check runs; counting from P08; T codes for the owner's checks | Claude (**done with this review**) |
| m2 | **Parkside passes at the minimum** | Minor | Lesson 53 of 58 random winners: 0.9 × 58 = 52.2, so 53 is the least that passes. Hold-out 18 of 20 against a bar of 18 (`solve.json`) | Re-tune it, or accept it and keep it under S0 | Claude |
| m3 | **During the fall, the sun gauge fills the top half of the screen,** squeezing the collapse into a strip; there is no score breakdown | Minor | Screenshot `25-parkside-hit` in the brief | Show the gauge once the debris lands, or shrink it; a one-line breakdown on the result | Claude; the owner sees it first (the design) |
| m4 | **Sound balance never checked by ear;** the glass voice not chosen | Minor | `DECISIONS.md` 2026-12-15 | The owner listens once on the phone | Owner |
| m5 | **The repository is public and holds the port of the owner's design** | Minor | `DECISIONS.md` 2026-12-15 (only the port is committed, not the design files) | Make the repository private, or accept that the port is public | Owner (account setting) |

**Count: 4 Blockers, 9 Majors, 5 Minors.** Separately, the council counted 3, 7 and 3 and the red team 4, 8 and 3. Neither panel raised a flag the other contradicts.

## 3. The council: findings by seat

**Cognitive neuroscientist (4/5).**
- The 10 December worry, that chance blurred "my plan did this", is fixed. All 1,920 re-runs of winning plans end in the same state at 30, 60 and 120 fps, and intended plans keep their stars on 19–20 of 20 new noise seeds (`game/reports/s0.json`). **Measured.**
- The 1.0 s hold (`game.js` line 23) builds anticipation, and the sun flooding in makes the goal the reward. But pilots found an earlier build's destruction "not satisfying enough", and no new player has seen this one. **Assumption / Measured.**
- Little is left to predict. Par is 1 everywhere; the answer flashes on sites 01 and 03; the tips name the move on 02 and 03; site 04 repeats 01. With the answer given, only the spectacle rewards. **Measured; the last point is an Assumption.**
- Nobody can learn what aim does (M1). This is what the aim measurements predicted: the best separation was 0.98, against the 2.6 a lesson needs. Players will likely call it random. **Measured / Assumption.**

**Behavioural psychologist (3/5).**
- Most of the 10 December reward problems are fixed:
  - the stars sit on the result ring at 60, 80 and 90%;
  - par shows before play;
  - a failed plan survives Retry, except on site 01;
  - the ethics line is written into `PLAN.md`.
- The pilots did not chase stars: 7 of 8 site visits were cleared first time, but 3★ came only once (`DECISIONS.md` 2026-12-14). A 3★ that is shown, or found by trying each column, tells players nothing about their skill. **Measured / Assumption.**
- Nobody has shown they want more. The one free-play signal on this design is the owner stopping after 4 s (P06), and progress is not saved, so return visits cannot be seen. **Measured.**
- **Estimate:** forty one-tap stages last about 12–55 minutes. The low end comes from P06, who knew every answer: 71.3 s ÷ 4 × 40 ≈ 12 min. The high end is the pilots' slowest pace: 83 s × 40 ≈ 55 min. So short a journey depends on replay, which is unmeasured.

**Visual perception scientist (4/5).**
- The design fixes the 10 December size problem. Storeys are 44.0–50.2 pt at 393 × 647, so a 6-floor tower stands about 301 pt tall (**Estimate:** 6 × 50.2), against 150 pt on Plinth Block in the old blueprint look (look review). **Measured.**
- Reinforced columns are drawn as riveted steel, a cue beyond colour (`scene.js`; screenshot 21). Nobody has run colour-vision checks or measured marker contrast on this design. **Measured.**
- The load view is still the one criticised on 10 December (M6). **Measured.**

**Senior game designer (2/5).**
- The four sites are a tutorial. With the flash and the tips, nobody needs to plan, and trying each column finds 3★ (M5). **Measured.**
- The physics has given three distinct answers, all single actions. A corrected search over 10 random geometries at par 2 or 3 found no plan needing timing or aim that stayed robust. Three-bay towers reached at best 76% of random winners against the 90% lesson bar. Sites with neighbours on both sides had chance rates of 9.5–19%, against the 12% bar (`DECISIONS.md` 2026-12-11, 2026-12-12). Challenge therefore cannot rise through longer plans, the usual route (**Assumption**).
- One thing works: reinforced columns make the obvious cut fail, as this seat asked on 10 December, and which columns are cut reliably decides whether a building falls. **Measured.**
- The 90% lesson bar may be stricter than a stage needs (M9).

**UX and human factors (4/5).**
- The touch target that failed on 10 December now passes on the owner's phone: columns 58.7–66.9 pt apart, storeys 44.0–50.2 pt. It fails for taller buildings and on small phones (M2). **Measured.**
- S4 has never run. The design's pick does not show the target above the thumb, as the council recommended. Only P07's two taps tested the design by touch; P06's touch rating of 5 came from a mouse. **Measured.**
- From site 03, a drag of more than 20 px turns a tap into a Kicker, so thumb drift could make kicks nobody meant (M1). **Assumption.**
- Nothing is saved, the list of sites is four fixed bands, and Retry starts empty after a 1★ or 2★ result (`game.js` line 143). **Measured.**

**Experimental psychologist (3/5).**
- S0, the only gate met, was met properly: 1,081 of 1,081 final states agree across three JavaScript engines. **Measured.**
- Nothing has been counted, though counting has started three times, each after a change to the build. **Measured.**
- The gate's comparison is gone: S1 compares the full game with watch-only, which was removed on 15 December, and nothing replaced it. The analysis plan itself says a sandbox-leaning result "is a reason to test a sandbox directly". **Measured.**
- On this build, "reached three stars" and "stated a correct theory" can be read off the flash and the tips. A site that flashes its answer cannot test S5's rule ("≥90% clear Site 01 unaided"). Eight to twelve players find problems but cannot show that one version beats another, so write the go/no-go rule before the next counted session. **Measured / Assumption.**

## 4. The red team: findings by seat

**Former portfolio and greenlight lead (No).**
- Only S0 of the Stage A gate is met, and the comparison S1 needs was removed. With the pivot still open, content built now may serve the losing option. **Measured.**
- Counting restarted after each build change, although the analysis plan allows pilots to fix only "things that stop a session (not the game)". **Measured.**
- Every stage is one choice among 10 to 189 actions. **Measured.**
- *What would change my mind:* half of the counted first-time players solving a hint-free site, with a correct reason, then playing on.

**Former live-ops and economy lead (No).**
- There is nothing live to run: retention is first measured in Stage C, and nothing is saved. Four seasons built in advance are a content plan, not live operations. **Measured / Assumption.**
- A season must be worth buying under "first district free, later districts one-time purchases", yet one would last 3.7–13.8 minutes at the pilots' pace (**Estimate**).
- Extra budget cannot help toward 3★, because 3★ needs charges within par and par is 1 (`scoring.ts`). Physics perks multiply validation (M8). **Measured / Estimate.**
- In a puzzle with one answer, the obvious thing to sell is the answer. Keep hints free or earned, never bought with money or ad views. **Assumption.**
- *What would change my mind:* data on returning players from a soft launch of one district.

**Former user-acquisition and marketing lead (No).**
- There is no market scan, price test, acquisition estimate, developer account or listing. The first review's claim that nothing on mobile does exactly this still awaits a scan (`COUNCIL_REVIEW.md` line 222). **Measured (absence).**
- The collapse is untested as an ad. The one comment on it from outside the project, in the sessions with P02 and P03, was "not satisfying enough". **Measured.**
- Read as ad frames (**Assumption**):
  - The title is the best asset: the wordmark is the building, wired to a red HOLD button.
  - The result "Down in 4.9s with 1 charge, 100%" sells precision in one number.
  - During the fall the gauge dominates the screen (m3).
  - The list of sites looks like one building in four colours.
  - The drop zone's pale chevrons do not read as a target.
- Demolition ads usually sell mayhem, but this game rewards restraint. Test "one charge, 100%" against "OOPS, BAKERY" before any spend. **Assumption.**
- *What would change my mind:* a test of those two hooks with a placeholder store page, judged against benchmarks the owner sources.

**Former content and level-production lead (No).**
- Supply is the bottleneck. Ten random building shapes, at about 900 plans each, and two designed concepts gave no robust lesson in timing or aim. A spike of about 3 hours then made two sites with reinforced columns. That makes four sites with three answers in all. **Measured.**
- The lessons do not build on each other:
  - C1R, Plinth Block's answer, also earns 3★ on Signal House;
  - Parkside repeats C0R;
  - K1M earns 3★ at four aims.

  Each new answer came from blocking the obvious column. **Measured / Assumption.**
- The buildings are narrow and short (M2). The brief's "taller than 7 floors" understated the limit; the corrected figures are in M2. **Measured.**
- *What would change my mind:* a spike that yields one season of 10 passing stages, with no answer used more than twice and one new mechanic.

**Former mobile technical director (Conditional).**
- The core is strong:
  - 1,920 of 1,920 S0 re-runs match;
  - 1,081 of 1,081 states agree across Bun (JavaScriptCore), Chromium and Node;
  - 262 tests pass;
  - the build is 8 files and 359,840 bytes, with no outside URL.

  Agreement on JavaScriptCore bodes well for iOS, but it is not an iPhone. **Measured / Assumption.**
- Frames have only been measured headless. There the natural looks doubled the typical frame gap, from 16.7 to 33.4 ms, so richer seasonal art will cost frames. The reference phone is not named. **Measured.**
- There is no app shell, and the code is built for four sites (M4). **Measured.**
- Touch is unmeasured on this design. On older builds the owner rated touch 3 of 5 (P05). Pilots had 11 and 14 taps refused, and one player let go of DETONATE 9 times before holding it. **Measured, not counted.**

## 5. What the two panels agree on, and where they differ

**Agreed:**
- Do not build 4 × 10 now.
- Count real players on a frozen build without giveaways.
- Run a content spike, alongside the sessions, to test supply.
- The owner restates the gate before the next counted session.
- Perks must never change par, stars, budget or physics for some players only.
- Season 1 comes first, as the vertical slice.

**Disagreements:**

| Question | The views | Resolution |
|---|---|---|
| Is content supply a Blocker? | The visual seat and the technical director see only Majors. The game designer, the experimental psychologist and all four other red-team seats see B4 as the central risk | It stays a Blocker |
| Build some content now? | The game designer would build Season 1 during the playtest, as the cheapest test of supply. The experimental psychologist accepts a spike, but no art or polish until the sessions are read | A spike yes, production no |
| Hints | UX keeps the flash on each season's first stage. The experimental psychologist counts only hint-free stages. The game designer wants no tip that names its answer. The live-ops lead accepts hints that are never sold | — |
| Kicker aim | The game designer and the experimental psychologist would take aim away from the player. The neuroscientist would keep the drag, which is satisfying in itself, if direction stops seeming to matter. UX calls a direction that does nothing a false promise | If aim stays, count `RANDOM?` notes |
| How many seasons to plan | The red team would cut three of four seasons until there is soft-launch data | Plan Season 1 only, and decide on the rest with evidence |

## 6. What changed since the first review (10 December)

| 10 Dec issue | Status now | Evidence |
|---|---|---|
| 1. Planning depth not shown | **Partly addressed.** Four solver-checked sites teach three distinct answers. Timing and aim exist in the simulation but cannot carry a lesson in this physics, and the design dropped the timing editor. Depth for players is untested | `DECISIONS.md` 2026-12-12; `game/reports/physics-variants.json` |
| 2. Same plan, different results | **Fixed.** 1,920 of 1,920 re-runs of the four sites' winning plans; 11,820 of 11,820 on the prototype gate; 1,081 of 1,081 final states agree across three engines | `game/reports/s0.json`, `cross-engine.json` |
| 3. No human evidence | **Still open:** no counted session on any build | B1 |
| 4. Neighbour rule caps good drops | **Fixed.** A hit is a piece larger than dust striking faster than 0.2 units/ms, and damage shows on the bakery | `DECISIONS.md` 2026-12-11, 2026-12-15 |
| 6. Touch targets under 44 pt | **Fixed at 393 × 647** for the current sites. Fails above 6–7 floors and on a 360 × 640 phone | M2 |
| 7. Retry erases the plan | **Partly fixed:** a failed plan comes back, except on site 01; after a 1★ or 2★ result Retry starts empty | `game.js` line 143 |
| 8. Colour meanings overloaded | **Partly:** reinforced columns look like riveted steel, but load is still shown by colour alone | `scene.js` |
| 10. Many plans give no collapse | **Still true, now measured on the design** | M5 |
| 11. Pause does not pause | **Moot:** the pause button shows only while planning | `main.ts` line 169 |
| 14. Too many full-screen flashes | **Reduced:** only the first blast and a burst flash, none under reduced motion. The rate has not been re-measured | `game.js` lines 172, 179, 268 |
| 16. No progression or saving | **Still open** | M4 |
| 17. Accessibility gaps | **Partly:** reduced motion turns off shake, flash and slow motion. Keyboard and screen reader not checked | `game.js` lines 35, 157, 249, 268 |

## 7. The decision, and what happens instead

**The 4 × 10 build does not start.** That follows the owner's condition: "if there are no red flags".

**Done with this review (Claude):** P06 and P07 are logged as check runs, counting starts at P08, and the owner's own checks use T codes. Only the documents change; the playtest page is unchanged.

**Stage A gate, proposed here and adopted by the owner on 17 December** (now in `PLAN.md`; exact measures in `playtest/ANALYSIS_PLAN.md`). It replaces S1's comparison with watch-only, which was removed on 15 December. Season 1 (ten stages, the vertical slice) goes ahead when:
- (a) at least half of 8–12 counted first-time players solve a hint-free site with a correct stated reason and carry on in free play to improve their stars, and kill criteria 1–3 below are not triggered;
- (b) S4's proposed rule holds: no accidental detonation, and at most 2% wrong columns;
- (c) the content spike yields 10 passing stages.

Seasons 2–4 wait until counted players have played Season 1, and the paid seasons also wait for the business test (M7). If (a) or (b) fails, the owner chooses between redesigning the planning half and testing a sandbox directly.

**The next two to four weeks:**

| # | When | Step | Who, and what it costs the owner |
|---|---|---|---|
| 1 | Once the gate is set | **The count build.** Sites 02–04 lose their giveaways, Kicker aim is decided (M1), the frame recorder goes in, and free play gains a choice if the gate uses one. Then the solver, S0 and the tests; the build is frozen and republished | Claude. The owner sees the design changes first |
| 2 | Weeks 1–2 | **Eight counted first-time players** on phones, one on a small phone if possible. Claude reads each session within a day | The owner: recruiting, and about 23 minutes a session, so about 3.1 hours for eight (**Estimate:** 8 × 23 min). Any payment to players is the owner's decision |
| 3 | Weeks 1–3, alongside | **The content spike (B4):** a generator, the unchanged solver, one new mechanic (two buildings in a chain, or a neighbour on the zone side), and the near-miss designs. Report how many stages pass | Claude; solver time only, about 76–132 s a candidate site (`solve.json`) |
| 4 | Any day | **Five Parkside collapses** with the recorder on; name the reference phone; listen to the sound and pick the glass voice | The owner, a few minutes (*estimate*: P06 played all four sites in 71 s) |
| 5 | Weeks 2–3 | **A desk scan of competitors** from public sources, with citations | Claude |
| 6 | When the sessions are read | **Decide against the gate.** If it passes: Season 1 as the vertical slice, with stages from data, saving, a season map and a camera that frames by storey. If not: the owner's choice of route | The owner decides. Later steps may need a developer account and its fee |

**Cut for now:**
- three of the four seasons, until Season 1 has been played;
- perks that change physics;
- look or sound changes while counting runs;
- sites over six floors, neighbours on a 360 × 640 phone, and three-bay teaching stages, until the camera changes;
- the owner playing under participant codes.

## 8. Kill criteria, set before more content

"A third" and "half" are the analysis plan's own thresholds for a pattern. They are assumptions, not benchmarks. Criteria 1–5 became part of the Stage A gate on 17 December; 6 and 7 remain proposals for Stages B and C.

| # | Criterion | Triggered when | Then |
|---|---|---|---|
| 1 | **Solving** | Fewer than half the counted players earn 3★ on a hint-free site with a correct `THEORY` note | No content; the owner chooses a redesign or a sandbox test |
| 2 | **Wanting more** | Fewer than a third carry on in free play and improve a site's stars | The same. Between a third and a half: one change and 4–6 more sessions (the plan's "mixed" rule) |
| 3 | **Confusion** | Half or more show `RANDOM?` or `LOST` | Redesign the planning half first |
| 4 | **Touch** | Any accidental detonation, or more than 2% wrong columns over at least 150 placements (S4's proposed rule) | Fix the controls first |
| 5 | **Supply** | Fewer than 10 stages pass, under the current bars or bars that players have validated, with no answer used more than twice and one new mechanic | Drop the four-season plan; rescope to one district, a daily building or the sandbox |
| 6 | **Device** | The heaviest site misses a steady 60 fps on the reference iPhone (`PLAN.md`'s performance gate) | Port the tested simulation to Godot or Unity before any content (`PLAN.md`'s fallback). The owner sets the tolerance |
| 7 | **Soft launch** | Day-1, 7 and 30 return, crash-free sessions, rating, shares or the fake-door price test (`PLAN.md`) fall below thresholds fixed before launch | No further seasons. The owner sources the benchmarks; the project has none |

## 9. If the flags clear: how four seasons should work

**What the physics allows** (measured, `DECISIONS.md` 2026-12-11 and 2026-12-12):
- Which columns are cut decides the fall, reliably.
- The side you cut sets its direction.
- Reinforced columns move the answer up a floor or onto a Kicker.
- Zones must be wide: a 6-floor, 2-bay block needs 244–316 units to hold 93% of its rubble in 92% of seeds.
- Neighbours need care: 70 of Parkside's 189 single actions hit the bakery, so S6 (does the hit rule match what people see?) runs before any neighbours season.

**A season** teaches one structural idea that players can read from the building and test with one action. Each season is one district and one pack, which fits "first district free, further districts as one-time purchases" (`PLAN.md`). Each should also change how buildings fall, or forty similar topples will dull (**Assumption**).

| Season | Idea | Status |
|---|---|---|
| 1, *Cut* | The zone side, and steel bases that push the cut higher (C0R, C1R) | Measured answers exist; to be built first, as the vertical slice |
| 2, *Cores* | Kickers that tip a building over a solid side (K1M) | A measured answer exists; needs the aim decision (M1) |
| 3, *Neighbours* | Buildings next door that block a fall the wrong way, under the fairer hit rule | Needs S6, the spike and, for small phones, the storey camera |
| 4, *Chains* | One collapse topples the next | Only if the spike shows it reliably; otherwise a remix of 1–3 |

**Ten stages per season.**
1. Stage 1 introduces the idea with a hint.
2. Stages 2–3 vary it without one: mirrored, or other floors.
3. Stages 4–5 add a neighbour (on a 360 × 640 phone, only once the camera frames by storey).
4. In stages 6–7, the obvious cut is steel.
5. Stages 8–9 combine the idea with an earlier season's.
6. Stage 10 is an exam with no tip.

Challenge rises by removing cues and adding plausible wrong answers, not by longer plans. Optional goals the simulation already scores can add depth: zone share, a spared neighbour, charges within par. Each must pass the 18-of-20 seed test first; time to fall may be too noisy.

**Perks: what they can be** (earned in play, never sold, never needed for 3★):
- information, such as an X-ray site survey (first review, idea 15);
- cosmetics: season palettes (the list of sites already gives each site its own), the crew, replay cameras;
- an unscored sandbox per season (idea 11);
- a "called it" mark for 3★ at the first attempt (idea 6), which rewards prediction over trying every column.

**What perks must not become:**
- paid power, such as stronger charges or extra budget;
- a preview of the fall's direction, or anything else that gives the answer away (B2);
- answers bought with money or ad views;
- anything tied to energy, timers or streaks;
- a physics change shipped without validation in every state.

New tools are challenges, not perks: they are scored the same way and ship only after passing the solver.

**How to make 40 stages without building each by hand:**
1. **Generate** candidates from a small set of building rules:
   - 6 floors at most, and no neighbour on a 360 × 640 phone, until the camera frames by storey (Table B);
   - two bays of 44–48 units;
   - a reinforcement pattern and a neighbour placement;
   - a zone wide enough for the real spread;
   - a budget and tools.
2. **Gate** them with the unchanged solver and S0.
3. **Label** each passing stage by its answer, and use no answer more than twice in a season.
4. **Re-skin** stages for each season's world, but count them as reuse, not new challenges. Re-run mirrored stages, because the zone's side sets the direction of blast fragments.
5. **Filter** with counted first-time players: a stage joins a season once they solve it unaided.

**Ruled out by the measurements:**
- timing puzzles and aim puzzles;
- exact landing spots or narrow zones;
- par 2–3 combinations in one tower;
- three-bay teaching stages;
- neighbours on both sides;
- a low-noise "precision mode" (still chaotic at 1/1000 of the noise);
- Cutter puzzles about slowing the sequence;
- with today's camera, any site over 6 floors, and any neighbour on a 360 × 640 phone (Table B).

**Not yet tested** (the spike first): two buildings per stage, chain reactions, materials, wind, a level editor, a daily building.

## 10. What the team got right

- **Determinism came first and is done.** It is the hardest part of a physics puzzle.
- **The limits were measured, not hidden.** When timing and aim could not carry a lesson, the claim was dropped instead of faked.
- **The tests resist tuning.** Hold-out seeds are never tuned on, and the solver checks every site.
- **The record is honest.** Decisions made after seeing data are labelled, and the builder's brief exposed its own giveaway (§6a).
- **The ethics line came before any economy.**
- **The bakery is fairer and has character,** and its damage shows.
- **The owner's design works.** The title teaches the one action without text; the result is one number that maps to stars; the look is distinctive.
- **The logging respects players:** codes, never names.

## Appendix: new evidence, method, corrections and limits

**Sessions on the design (16 December), neither counted.**
- **P06** was the owner's own check, on a computer with a mouse. All four sites earned 3★ at the first attempt, in 15–21 s each and 71 s in all. Every rating was 5, and free play ended after 4 s. The owner noted that the new version is much better than the old one.
- **P07**, on a phone, stopped after 38 s. Signal House and Plinth Block earned 3★ at the first touch each, including Plinth Block, which has no hint. The page was hidden 4 s after the second result, and there are no notes. It was most likely a check.

**Table A. Every single action the design allows, at each site's own noise seed** (`final-review/measure/one-action.ts`). A Charge on any column that can be rigged; from site 03, also a Kicker aimed each of 8 ways, with timing unset. Par is 1, so only these can earn 3★.

| Site | Actions | 3★ | Comes down | Bakery hit |
|---|---|---|---|---|
| Signal House | 18 | 2 (C0R, C1R) | 2 | – |
| Plinth Block | 10 | 1 (C1R) | 1 | – |
| Core Wall | 108 | 8 | 38 | – |
| Parkside Tower | 189 | 14 | 60 | 70 |

**Table B. Storey height on screen, in pt** (`final-review/measure/storey.mjs`, the design's plan camera). It reproduces the four heights measured on screen when the design was ported.

| View | 6 floors | 7 | 8 | 9 | 10 | 12 |
|---|---|---|---|---|---|---|
| 393 × 647, neighbour | 47.5 | 44.0 | 38.9 | 34.9 | 31.6 | 26.6 |
| 393 × 647, none | 50.2 | 43.7 | 38.7 | 34.7 | 31.5 | 26.5 |
| 390 × 844, neighbour | 47.1 | 47.1 | 47.1 | 46.3 | 42.0 | 35.4 |
| 360 × 640, none | 49.3 | 42.9 | 38.0 | 34.1 | 30.9 | 26.1 |
| 360 × 640, neighbour | 43.5 | 43.3 | 38.3 | 34.3 | 31.1 | 26.2 |

**Corrections made while checking the reviewers' texts.**
- The brief said buildings "taller than 7 floors" go under 44 pt. In fact, at 393 × 647 a 7-floor site without a neighbour is already under (43.7 pt). The red team caught this; M2 uses the corrected figures.
- The council's text says three-bay towers kept their stars on 19 of 20 seeds at a 5–12% chance rate. The repository's records do not show this, so this report does not use it.
- The council's text describes reinforced columns as having an X-brace; the code describes "riveted steel". This report says riveted steel.

**Limits.**
- No counted players.
- No real-phone frame profile.
- One browser engine for visuals.
- The facilitator's notes on P02 and P03 were written after the sessions.
- No market, price or acquisition data.
- The reviewers are modelled perspectives, not people.
