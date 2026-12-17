# BREAKPOINT: the council's final review

> **Provenance.** Written on 17 December 2026 by a separate Claude reviewer that did not build the game, as the council (six modelled seats), from `EVIDENCE_BRIEF.md`, the repository and the screenshots. It is kept as written. The builder checked its numbers against the repository; corrections are listed in the appendix of `../FINAL_REVIEW.md`, which is the synthesis.
>
> **Paths.** This text was written in the builder's working folder. Paths there under `/tmp/.../scratchpad/review/` now live here: the measurements in `measure/` and JPEG copies of the screenshots in `img/`, each file named from its number (`img/24-parkside-plan.jpg`). Screenshot numbers: 11 title, 13 Signal House rigged, 16 its fall, 17 its result, 21 Plinth Block, 23 the list of sites, 24 Parkside Tower, 25 the bakery hit during the fall, 26 its result.


*17 December 2026; build `3eca0ee`, four sites.*

> **Modelled perspectives.** The six seats are Claude's own assessment of how each discipline would judge the evidence. No real person was consulted. Paths are relative to `/home/user/New-ideas-lab/breakpoint-prototype/`; `game.js`, `scene.js` and `art.js` are in `game/src/app/sun/`. "The brief" is `/tmp/claude-0/s/408813688559/scratchpad/review/EVIDENCE_BRIEF.md`; "screenshot NN" is `img/NN-*.png` beside it. **Measured** = from a run, log, file or screenshot; **Estimate** = worked out, arithmetic shown; **Assumption** = judgement.

## 1. Verdict

**There are red flags. Do not start the 4 × 10 season build now.** The engineering is strong: the same plan gives the same result at every frame rate and on every engine, and the brief's engineering figures checked out. The owner's design is the game's best face yet. But nobody knows whether new players enjoy finding the answers themselves, and the physics has so far supplied three one-tap answers, not forty stages. Three Blockers: no counted player has played any build, and the sites give their answers away; the owner's Stage A gate cannot be met as written; and no source of content for 40 stages has been measured. All three can be settled in about two weeks (section 4). In the 10 Dec plan, 40 stages is Phase 2–3 work, and Phase 0's gates S1 and S4 are still open (`council-review/COUNCIL_REVIEW.md` §9).

| Seat | 10 Dec | Now | One-line reason | Red flag against 4 × 10 now? |
|---|---|---|---|---|
| Cognitive neuroscientist | 4 | 4 | Plans cause outcomes now; little is left to predict; aim is noise | Yes |
| Behavioural psychologist | 3 | 3 | Cleaner rewards, a written ethics line; no sign players want more | Yes |
| Visual perception scientist | 4 | 4 | Bigger tower, a shape cue for steel; the load view still says nothing | No (Majors only) |
| Senior game designer | 3 | 2 | Strongest hook yet; measured depth is one tap on three ideas | Yes |
| UX and human factors | 3 | 4 | Touch geometry passes on the owner's phone; never tested with users | Yes |
| Experimental psychologist | 3 | 3 | S0 is exemplary; no human evidence, and the gate's comparison is gone | Yes |

## 2. Findings by seat

### Cognitive neuroscientist (4/5)

1. **Measured.** The 10 Dec worry, that chance blurred "my plan did this", is fixed. All 1,920 re-runs of winning plans end in the same state at 30, 60 and 120 fps, and intended plans keep their stars on 19–20 of 20 new noise seeds (`game/reports/s0.json`).
2. **Assumption / Measured** (screenshots 13, 16, 17; `game.js` lines 23, 129–135). The 1.0 s hold builds anticipation, and the sun flooding in makes the goal the reward. But pilots found an earlier build's destruction "not satisfying enough" (DECISIONS 2026-12-14), and no new player has seen this one.
3. **Measured.** Little is left to predict. Par is 1 on every site (`game/src/sim/levels.ts`). The column to cut flashes on sites 01 and 03 (`game.js` line 30). The tips read "Cut higher." (02) and "Pull a column sideways to kick." (03) (lines 25–28), and site 04 repeats 01's answer. *The brief omits the tips.* **Assumption:** with the answer given, only the spectacle rewards.
4. **Measured.** Nobody can learn what aim does. At Core Wall's seed, K1M earns 3★ aimed E, SE, W or NE, and fails at the other four aims (`council-review/final-review/measure/one-action.json`), as the aim measurements predict (best separation 0.98 against the 2.6 a lesson needs, DECISIONS 2026-12-12). **Assumption:** players will call it random.

### Behavioural psychologist (3/5)

1. **Measured.** Most of the 10 Dec reward problems are fixed. The stars sit on the result ring at 60, 80 and 90% (`art.js` line 161; screenshot 17), par shows before play (screenshot 21), a failed plan survives Retry (except on site 01), and the ethics line is in `PLAN.md`. The bakery rule shows only after a hit (screenshot 26).
2. **Measured.** The pilots did not chase stars: 7 of 8 site visits were cleared first time, with 3★ only once (DECISIONS 2026-12-14). **Assumption:** a 3★ that is shown, or found by trying each column, tells players nothing about their skill.
3. **Measured.** Nobody has shown they want more. The one free-play signal on the design is the owner stopping after 4 s (P06's log), and progress is not saved (`game.js` lines 36, 51), so return visits cannot be seen.
4. **Estimate.** Forty one-tap stages last about 12–55 minutes. P06, who knew every answer, took 71.3 s for four sites: 71.3 ÷ 4 × 40 = 713 s, about 12 min. The brief's range from the pilots is 15–55 min (§6c). So short a journey depends on replay, which is unmeasured.

### Visual perception scientist (4/5)

1. **Measured.** The design fixes the 10 Dec size problem. Storeys are 44.0–50.2 pt at 393 × 647 (DECISIONS 2026-12-15), so a 6-floor tower stands about 301 pt tall (**Estimate:** 6 × 50.2), against 150 pt in the classic look (look review).
2. **Measured.** Steel columns have a shape cue, an X-brace with rivets, not just a colour (`scene.js` line 61; screenshot 21). Nobody has run colour-vision checks or measured marker contrast on this design.
3. **Measured.** The load view is the one criticised on 10 Dec: floor height plus 0.35 for each neighbouring charge (`game/src/sim/sim.ts` line 404), in one colour family, cream to red (`scene.js` line 37). It says "low columns carry most" on every site, which does not help on Core Wall, where the answer is a middle Kicker. *The brief omits it.*

### Senior game designer (2/5)

1. **Measured.** The four sites are a tutorial. On sites 01 and 02, 16 of 18 and 9 of 10 taps leave the building standing, so trying each column finds 3★ within 17 and 10 tries (`one-action.json`; **Estimate:** 2 winners among 18 means at most 18 − 2 + 1 = 17). With the flash and the tips, nobody needs to plan.
2. **Measured.** The physics has given three distinct answers (C0R, C1R, K1M), all single actions. No par 2–3 plan that needed timing or aim stayed robust across 10 random geometries. 3-bay towers reached at best 76% against the 90% lesson bar, and neighbours on both sides a 9.5–19% chance rate (DECISIONS 2026-12-11). **Assumption:** challenge cannot rise through longer plans, the usual route.
3. **Measured.** Parkside passes at the minimum. 53 of 58 random winners use its lesson; 0.9 × 58 = 52.2, so 53 is the least that passes. It kept its stars on 18 of 20 hold-out seeds, against a bar of 18 (`game/reports/solve.json`). *The brief says "closest to the bar"; it is on it.*
4. **Measured.** One thing works. Reinforced columns make the obvious cut fail, as this seat asked on 10 Dec, and which columns are cut decides reliably whether a building falls (DECISIONS 2026-12-11).
5. **Measured.** The 90% lesson and 12% chance bars are Claude's own ("12% and 90% are my choices", DECISIONS 2026-12-11), while this seat asked for "several workable" plans. In the site search, 3-bay towers failed only on lesson share: intended plans kept their stars on 19 of 20 seeds, at a 5–12% chance rate. The bar rules them out as teaching stages; whether they work as puzzles is untested.

### UX and human factors (4/5)

1. **Measured.** The touch target that failed on 10 Dec passes on the owner's phone: columns 58.7–66.9 pt apart, storeys 44.0–50.2 pt at 393 × 647. On a 360 × 640 phone, Parkside's storeys are 43.3 pt; above 7 floors, they fall to 38.9 pt or less at 393 × 647 (`council-review/final-review/measure/storey.json`).
2. **Measured.** S4 has never run, and the design's pick does not show the target above the thumb as the council recommended (DECISIONS 2026-12-15). Only P07's two taps tested the design by touch; P06's "touch" rating of 5 came from a mouse (P06's log: 867 × 987).
3. **Assumption.** From site 03, a drag over 20 px turns a tap into a Kicker (`game.js` line 102), so thumb drift could make kicks nobody meant.
4. **Measured.** Nothing is saved, the list of sites is four fixed bands (`game.js` line 277), and Retry clears the plan after a 1★ or 2★ result (line 143).

### Experimental psychologist (3/5)

1. **Measured.** S0, the only gate met, was met properly, down to 1,081 of 1,081 final states agreeing across three engines (brief §3).
2. **Measured.** Nothing has been counted, though counting has started three times (at P02, P05 and P06), each after a change to the build (DECISIONS 2026-12-14, 2026-12-15). P06 was the owner's check (brief §5), yet `playtest/SESSION_SCRIPT.md` line 7 still says counting starts there.
3. **Measured.** The gate's comparison is gone. S1 compares the game with watch-only, which was removed on 15 Dec with no study to replace it; the analysis plan itself says a sandbox-leaning result "is a reason to test a sandbox directly" (`playtest/ANALYSIS_PLAN.md`).
4. **Measured / Assumption.** On this build, "reached three stars" and "stated a correct theory" can be read off the flash and the tips, and a site that flashes its answer cannot test S5's rule, "≥90% clear Site 01 unaided" (COUNCIL_REVIEW §8). Eight to twelve players find problems but cannot show that one version beats another, so write the go/no-go rule first.

## 3. Red flags

| # | Flag | Severity | Evidence | What clears it | Who decides |
|---|---|---|---|---|---|
| B1 | No counted player evidence, and the sites cannot show planning | Blocker | Brief §5; `game.js` lines 25–30 | Eight counted phone sessions (P08–P15) on a frozen build with an unhinted block: mirrored sites 02–04, neutral tips, each re-checked by the solver and S0 (the zone side changes the physics, DECISIONS 2026-12-11) | Owner runs sessions; Claude builds and reads |
| B2 | The Stage A gate cannot be met as written (S1 needs watch-only) | Blocker | `PLAN.md`; DECISIONS 2026-12-15 | Keep S1 with a comparison arm (watch-only or sandbox) for later, or replace it with a rule written before P08 | Owner (a gate change) |
| B3 | No measured source of content for 40 stages | Blocker | DECISIONS 2026-12-11, 12; `solve.json` | A timeboxed spike: 10 Season 1 stages and one new Season 2 mechanic that pass the solver and S0. If it fails, the pivot question returns | Claude runs it; owner decides any pivot or change to the 18-of-20 bar |
| M1 | Kicker aim is noise, and a drag can make kicks nobody meant | Major | `one-action.json`; `game.js` line 102 | The site sets the aim (solver-chosen), not the player; re-run the solver and S0 before P08; count unwanted kicks in S4 | Claude (tell the owner: it changes their design) |
| M2 | Taller buildings and small phones go under 44 pt | Major | `storey.json` | A camera that keeps working storeys at 44 pt or more; S4 on a 360 pt phone | Claude; owner if a phone must be bought |
| M3 | Never measured on a real phone | Major | DECISIONS 2026-12-16 | Frame recorder in the design build; the owner plays five Parkside collapses | Claude builds; owner runs |
| M4 | The load view carries no site information | Major | `sim.ts` line 404 | Drop it, or show what matters with more than colour; a 2-second judgement test (S3-lite) | Claude |
| M5 | No saving, navigation or plan-keeping for 40 stages | Major | `game.js` lines 36, 143, 277 | Local save, a season map and plan-keeping retry, built before content | Claude; owner for accounts or cloud save |
| M6 | Seasons and prices untested commercially | Major | Brief §2, §7 | Decide what a season is within "free with packs"; a fake-door price test before paid seasons | Owner (spend, store listing) |
| M7 | 40 one-tap stages last about 12–55 minutes | Major | Behavioural finding 4 | Design for replay (a first-try mark, exam stages); measure free play in B1 | Claude |
| m1 | The count is out of step with the documents | Minor | SESSION_SCRIPT line 7 | Log P06 and P07 as check runs; count from P08; give check runs their own prefix | Claude |
| m2 | No score breakdown; the bakery rule shows only after a hit | Minor | Screenshots 17, 26 | A one-line breakdown; "no damage" shown before play | Claude |
| m3 | Sound balance never checked by ear | Minor | DECISIONS 2026-12-15 | The owner listens on the phone and picks the glass voice | Owner |

**Count: 3 Blockers, 7 Majors, 3 Minors.**

## 4. The next two weeks, in order

1. **Day 1 (Claude).** Log P06 and P07 as check runs, count from P08, and write the go/no-go rule into the analysis plan.
2. **Days 1–3 (Claude).** Build the unhinted block (B1), settle Kicker aim (M1), add the frame recorder (M3), run the solver, S0 and the tests, and freeze the build.
3. **Before P08 (owner).** Restate the Stage A gate (B2).
4. **Days 3–12 (owner).** Eight counted sessions on phones, one on a small phone if possible; Claude reads each within a day. **Assumption:** holiday recruiting may be slow; even so, do not change the build mid-count.
5. **Days 3–10 (Claude, alongside).** The content spike (B3), timeboxed like the 12 Dec one (about 3 hours of work, DECISIONS 2026-12-12); report how many stages pass.
6. **Any day (owner).** Five Parkside collapses with the recorder on; listen to the sound (M3, m3).
7. **Day 14.** Proposed rule (**Assumption**; fix it before P08): Season 1 goes ahead only if (a) at least half the players show the analysis plan's "carrying on as designed" pattern on the unhinted block, (b) nobody fires by accident (S4's rule), and (c) the spike yields 10 passing stages. If all three hold, Claude proceeds, as the owner asked. If not, the owner chooses between redesigning the planning half and testing the sandbox directly.

## 5. Season guidance (only if the flags clear)

**What the physics allows** (measured; DECISIONS 2026-12-11, 12). Which columns are cut decides the fall, reliably. The side you cut sets the direction, and reinforced columns move the answer up a floor or onto a Kicker. Zones must be wide: 244–316 units to hold 93% of a 6-floor, 2-bay block's rubble in 92% of seeds. Today 6–7 floors fit 44 pt on the owner's phone. Neighbours need care: 70 of Parkside's 189 single actions hit the bakery (`one-action.json`), so run S6 (does the hit rule match what people see?) before a neighbours season.

**A season** teaches one structural idea that players can read from the building and test with one action. Build Season 1 as a vertical slice first. Seasons 1–3 can grow from the three measured answers: "the side you cut", "steel" (reinforcement that pushes the cut up a floor or across) and "cores" (the middle Kicker, its aim set by the site). Season 4 waits for whichever new mechanic passes the spike. **Assumption:** each season should also change how buildings fall, or forty similar topples will habituate.

**Ten stages.** Stage 1 introduces the idea with a hint; 2–3 vary it without one (mirrored, other floors); 4–5 add a neighbour; in 6–7 the obvious cut is steel; 8–9 combine it with an earlier season's idea; 10 is an exam with no tip. Challenge rises by removing cues and adding plausible wrong answers, not by longer plans. For exam stages only, Claude may swap the 90% lesson bar for "several workable answers, chance at most 12%, intended plans robust", which may admit 3-bay towers after a robustness check.

**Perks** must never change par, star thresholds, budget or physics for some players only: the solver's checks would no longer hold, and stars would stop being comparable. Good perks:
- cosmetic: crew, skies, roofs (screenshot 23's four palettes already give each season a look);
- a site survey earned by play (10 Dec growth idea 15);
- an unscored sandbox per season (idea 11);
- replays, and a "called it" mark for 3★ at the first attempt (idea 6), rewarding prediction over trying every column.

New tools are challenges, not perks: scored the same way, and only after passing the solver. The ethics line rules out random rewards, expiring perks, hints sold for money or forced ads (ads stay opt-in, never needed to progress) and any timer on play.

**Ruled out by the measurements:**
- timing puzzles and aim puzzles;
- exact landing spots or narrow zones;
- par 2–3 combinations in one tower;
- 3-bay towers as teaching stages, and neighbours on both sides;
- a low-noise "precision mode" (still chaotic at 1/1000 of the noise);
- Cutter puzzles about slowing the sequence;
- buildings over 7 floors with today's camera.

**Not yet tested** (spike first): two buildings per stage, chain reactions, materials, wind, a generator, an editor, a daily building.

## 6. Where the council disagrees

- **Build some content now?** The designer wants Season 1 built during the playtest, as the cheapest test of B3. The experimental psychologist accepts the spike, but no art or polish until the sessions are read. Agreed: spike yes, production no.
- **Hints.** UX keeps the flash on each season's first stage. The experimental psychologist counts only unhinted stages; the designer wants no tip to name its answer; the behavioural psychologist accepts hints never sold.
- **Kicker aim.** The designer and the experimental psychologist would take aim from the player. The neuroscientist would keep the drag, which is satisfying in itself, if direction stops mattering. UX calls a direction that does nothing a false promise. If aim stays, count `RANDOM?` notes.
- **Is content supply a Blocker?** The visual seat sees only Majors; the designer and the experimental psychologist see B3 as the central risk, and the majority keeps it a Blocker. UX rose to 4 and the designer fell to 2 because the build got easier to use as the content question got sharper.
