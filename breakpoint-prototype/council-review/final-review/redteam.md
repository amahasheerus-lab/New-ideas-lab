# BREAKPOINT red team: build 4 seasons × 10 stages now?

> **Provenance.** Written on 17 December 2026 by a separate Claude reviewer that did not build the game, as the red team (five modelled seats), from `EVIDENCE_BRIEF.md`, the repository and the screenshots. It is kept as written, in its final version: the reviewer revised its draft after the synthesis was first written, and the synthesis was then re-checked against it. The builder checked its numbers against the repository; corrections are listed in the appendix of `../FINAL_REVIEW.md`, which is the synthesis.
>
> **Paths.** This text was written in the builder's working folder. Paths there under `/tmp/.../scratchpad/review/` now live here: the measurements in `measure/` and JPEG copies of the screenshots in `img/`, each file named from its number (`img/24-parkside-plan.jpg`). Screenshot numbers: 11 title, 13 Signal House rigged, 16 its fall, 17 its result, 21 Plinth Block, 23 the list of sites, 24 Parkside Tower, 25 the bakery hit during the fall, 26 its result.

*17 December 2026. Sources: the brief, the repository at commit 5058497 (build 3eca0ee) and the later row D-L97, the P06 and P07 logs, and nine screenshots.*

> **The seats are modelled perspectives:** Claude's own assessment of how people in these roles at chart-topping mobile studios typically reason. No real person or studio was consulted, and none is named. Players appear as codes only.

**Labels:** *Measured* (file, log or run), *Estimate* (arithmetic shown), *Assumption* (judgement). "D-L77" is line 77 of `DECISIONS.md`. Paths are relative to `breakpoint-prototype/`; `game.js` is `game/src/app/sun/game.js`; `one-action.json` and `storey.json` are in `council-review/final-review/measure/`.

## 1. Verdict

**No: do not build 4 × 10 now. There are four blockers.** The engineering is unusually sound, but no counted player has played any build, and the Stage A gate cannot be measured as written. The puzzle flashes or points to its answer on three of the four sites, and the physics has allowed only three distinct answers, each a single action. A game where every stage is one action, shown or found by trying each column, and most misses leave the building standing, fails. Nothing rules that out yet. Seasonal districts are the council's Phase 3, after a soft launch (`council-review/COUNCIL_REVIEW.md` §9); the project is in Phase 0. If section 5's tests pass within two to four weeks, build one season of 10 as the vertical slice.

| Seat | Greenlight 4 × 10 now | Reason | Cheapest result that would change my mind |
|---|---|---|---|
| Portfolio and greenlight | No | Gate unmet, no player counted, pivot open | Half of counted newcomers solve a hint-free site with a reason, then play on |
| Live-ops and economy | No | Nobody returns, nothing is saved, and physics perks break validation | Returning-player data from a one-district soft launch |
| User acquisition and marketing | No | No market, price or acquisition data; the collapse is untested as an ad | A two-hook test against benchmarks the owner sources |
| Content and level production | No | Four sites, three answers, two-bay buildings of six or seven floors | 10 passing stages with varied answers and one new mechanic |
| Mobile technical director | Conditional | The core can carry 40 stages once proven on a phone and loading stages from data | Steady 60 fps on the owner's phone |

## 2. Seat by seat

### 2.1 Former portfolio and greenlight lead

1. **The gate is unmet, and S1 can no longer be measured.** Stage A needs S0, S1 (the full game beats watch-only) and S4 (PLAN.md). Only S0 is met; watch-only was removed (D-L77); the choice between redesign and sandbox is open (brief §2). *Measured.* Content built now may serve the losing side. *Assumption.*
2. **No player has been counted.** Counting started at P02 and restarted at P05, P06 and P08 (D-L72, D-L74, D-L76, D-L97). After pilots, the plan allows fixes only to "things that stop a session (not the game)" (playtest/ANALYSIS_PLAN.md, Procedure 1), yet the game changed twice. P06, the owner on a mouse, rated everything 5. *Measured.*
3. **The puzzle gives its answers away.** The answer flashes on sites 01 and 03 (`HINT`, game.js line 30); site 02's tip says "Cut higher" (line 26); site 04 repeats site 01's C0R. Par is 1 everywhere (game/src/sim/levels.ts). *Measured.* No session on this build can cleanly show unaided solving. *Assumption.*

### 2.2 Former live-ops and economy lead

1. **There is nothing live to run.** Retention is first measured in Stage C (PLAN.md, S8); stars live in memory and nothing is saved (game.js lines 36, 51, 190). *Measured.* Four seasons built ahead are a content plan, not live operations. *Assumption.*
2. **A season must be worth buying.** The first district is free, later ones are one-time purchases at unknown prices (PLAN.md). Ten stages last 10 × 22–83 s = 3.7–13.8 minutes at the pilots' pace, or 71 s ÷ 4 × 10 ≈ 3 minutes at the owner's. *Estimate (two uncounted pilots on an older build; brief §6c).*
3. **Perks that change the physics break validation.** A site ships only if its par plan keeps its stars on 18 of 20 new seeds (PLAN.md item 8); a stronger Kicker kept 3★ on 0–4 of 20 (D-L53). *Measured.* Four on-off perks mean 16 states × 40 stages × 103.5 s ≈ 18 hours of solving (*Estimate*: (110 + 76 + 96 + 132) ÷ 4 = 103.5 s a site, game/reports/solve.json). Extra charges cannot help toward 3★, which needs charges within par, and par is 1 (game/src/sim/scoring.ts lines 50–53). *Measured.*
4. **Hints test the ethics line first.** In a one-answer puzzle, the obvious thing to sell is the answer. *Assumption.*

### 2.3 Former user-acquisition and marketing lead

1. **No market evidence, no store presence.** No market data, price test, acquisition-cost estimate or competitor scan (brief §2, §7); no developer account or listing (PLAN.md item 10). The council labels "none of these does exactly this on mobile" an assumption needing a scan (COUNCIL_REVIEW §4.4, finding 8). *Measured.*
2. **The collapse is untested as an ad.** Nobody outside the project has rated a clip, and P02 and P03 found the destruction "not satisfying enough" (brief §5). *Measured.*
3. **The screenshots as ad frames.** The best are `11-title.png`, the wordmark as a building wired to a HOLD button, and `17-site0-result.png` ("Down in 4.9s with 1 charge", 100%). The fall is no spectacle yet: an "8%" gauge fills the top half of `25-parkside-hit.png`, `16-site0-fall.png` is a lean in a puff of dust, and `23-sites.png` reads as one building in four colours. *Assumption.*
4. **The ad and the game pull apart.** Demolition ads sell mayhem; this game rewards restraint (COUNCIL_REVIEW §1). Test "one charge, 100%" against "OOPS, BAKERY" (`26-parkside-result.png`). *Assumption.*

### 2.4 Former content and level-production lead

1. **Supply is the bottleneck.** Ten random building shapes (about 900 plans each) and two designed concepts gave no robust lesson in timing or aim; the richer near-misses reached lesson shares of 76% and 78% against a 90% bar (D-L43). A spike of about 3 hours then made two reinforced sites (D-L54, D-L56). *Measured.*
2. **The lessons do not build.** Each stage is one choice among 10 to 189 actions. Plinth Block's "new" answer, C1R, already earns 3★ on Signal House; Parkside repeats C0R; Core Wall's K1M earns 3★ at four aims, including opposite ones, E and W (one-action.json). *Measured.*
3. **The buildings are narrow and short.** Only two-bay designs pass, and storeys must be at least 44 pt on screen. At 393 × 647, 7 floors without a neighbour give 43.7 pt; at 360 × 640, only 6 floors without a neighbour pass (49.3 pt; storey.json). So the brief's "taller than 7 floors" understates the limit. *Measured.*
4. **Misses are dull, and trying every column works.** 16 of 18 single taps on Signal House and 9 of 10 on Plinth Block leave it standing (one-action.json); tapping each column in turn finds 3★ (brief §6a). P02 and P03 cleared 7 of 8 site visits first time (brief §5). *Measured.*

### 2.5 Former mobile technical director

1. **The core is strong.** Re-runs and engines agree (section 7); 262 tests pass; the build is 8 files, 359,840 bytes, with no outside URL (brief §3). *Measured.* Agreement on Bun's JavaScriptCore bodes well for iOS, but it is not an iPhone. *Assumption.*
2. **No frames measured on a phone.** All frame figures are from headless Chromium without a GPU (brief §3), where the natural looks doubled the typical frame gap from 16.7 to 33.4 ms (D-L92). Stage B needs "steady 60 fps on the reference iPhone" (PLAN.md), and no document names that phone. *Measured.* Richer season art will cost frames. *Assumption.*
3. **No app shell; built for four sites.** No Capacitor package (game/package.json), iOS project or pipeline; item 10 waits for the owner's developer account. game.js hard-codes four sites: arrays of four (line 36), an end after site four (line 142), the Kicker unlocked by position (line 102), hints by position (lines 24–30) and four bands in the site list (line 277). *Measured.*
4. **Touch is unmeasured on this design.** S4 has not run. On older builds the owner rated touch 3 of 5 (P05); pilots had 11 and 14 taps refused, and one let go of DETONATE early 9 times (brief §5). *Measured, not counted.*

## 3. Red flags

| # | Flag | Severity | Evidence | Cheapest test or change | Who decides |
|---|---|---|---|---|---|
| 1 | No player counted; counting restarted three times | Blocker | brief §5; D-L72, D-L74, D-L76, D-L97 | Freeze the build; count 8–12 first-time players from P08, fixing only faults that stop a session | Claude (freeze); owner (recruiting, any payment) |
| 2 | Stage A gate unmeasurable; pivot open | Blocker | PLAN.md; D-L77 | Count free-play choices between "free demolition" and "improve your stars", or rewrite the gate | Owner (gate, pivot) |
| 3 | Answers given away | Blocker | game.js lines 24–30 | Drop site 03's flash and site 02's "Cut higher" (lines 26, 30) before counting | Claude |
| 4 | Three one-action answers; two bays; capped height | Blocker | D-L43, D-L56; storey.json | Two-week spike: 10 passing stages, no answer more than twice, one new mechanic | Claude; owner if it fails |
| 5 | No phone data; reference phone unnamed | Major | brief §3; PLAN.md | Port the frame recorder; the owner plays once and names the phone | Owner (phone); Claude |
| 6 | No app shell, store account or purchases | Major | game/package.json; PLAN.md item 10 | Capacitor and TestFlight spike once the account exists | Owner (account, fee); Claude |
| 7 | No market, price or acquisition data; a season may last 3.7–13.8 minutes | Major | brief §2, §6c, §7 | Scan competitors; time hint-free sites in counted sessions; then test two hooks | Claude (scan); owner (spend, accounts, price) |
| 8 | Nothing saved; four sites hard-coded | Major | game.js lines 36, 142, 277 | Load stages from data; save progress locally | Claude |
| 9 | Perks could break validation or sell power | Major | PLAN.md item 8; D-L53 | Perks inform or change looks; physics perks validated in every state; 3★ never needs one | Owner (what is sold); Claude |
| 10 | Dull misses; trying every column works | Major | one-action.json | Show which way the building leans after a miss; count retries that change the plan | Claude |
| 11 | Solver bars are the builder's own ("12% and 90% are my choices") | Major | D-L40, D-L43 | Playtest the 76% and 78% near-misses as par-2 stages | Claude |
| 12 | Only 6-floor sites without a neighbour keep 44 pt storeys on every screen measured; S4 not run | Major | storey.json; brief §5 | Frame the camera by storey; run S4 on three phone sizes | Claude; owner (recruiting) |
| 13 | Public repository holds the port of the owner's design | Minor | D-L93 | Make it private, or accept the risk | Owner |
| 14 | Score gauge hides the fall; no store art | Minor | `25-parkside-hit.png` | Show the gauge after the debris lands; store art once the look settles | Claude (gauge); owner (listing) |
| 15 | Sound balance unchecked by ear | Minor | D-L95 | The owner listens once on the phone | Claude, after the owner listens |

## 4. Kill criteria, set now

"A third" and "half" are the analysis plan's pattern thresholds, which it labels assumptions (playtest/ANALYSIS_PLAN.md). Trigger, then action:

1. **Solving.** In 8–12 counted sessions on the frozen build, fewer than half earn 3★ on a hint-free site with a correct `THEORY` note. → No content; the owner chooses redesign or sandbox.
2. **Wanting more.** Fewer than a third carry on in free play and improve a site's stars (`free_*`, `result` events). → The same. Between a third and a half: one change, then four to six more sessions (the plan's "mixed" rule).
3. **Confusion.** Half or more get `RANDOM?` or `LOST` notes. → Redesign the planning first.
4. **Touch.** Any accidental detonation, or over 2% wrong columns in 150 or more placements (the council's proposed S4 rule, not a benchmark). → Fix the controls first.
5. **Supply.** Fewer than 10 stages pass the solver bars (current, or looser ones players have validated) with no answer used more than twice and one new mechanic (*Assumption*). → No four-season plan; rescope to one premium district, a daily building or the sandbox.
6. **Device.** The heaviest site misses "steady 60 fps" on the reference iPhone the owner names (PLAN.md, Stage B). → Port the simulation to Godot or Unity, PLAN.md's fallback, before any content. The owner sets the tolerance.
7. **Soft launch.** Day-1, day-7 or day-30 return, crash-free sessions, store rating or share rate (COUNCIL_REVIEW §9), or the fake-door price test (PLAN.md), falls below thresholds fixed before launch. → No more seasons. The owner sources the benchmarks; the project has none.

## 5. The next two to four weeks instead

Content waits for four results: unaided solving by counted players, one season through the solver, a phone measurement and a gate decision.

| # | When | Step | Owner's cost |
|---|---|---|---|
| 1 | Days 1–2 | Freeze the build; remove the giveaways on sites 02 and 03; port the frame recorder; add the free-play choice if the owner agrees | A decision on the gate |
| 2 | Weeks 1–2 | 8–12 counted first-time players, in person, from P08 | Recruiting, any payment, and about 23 minutes a session (SESSION_SCRIPT.md: 15 play, 3 welcome, 5 talk): 3.1–4.6 hours (*Estimate*: 8 × 23 to 12 × 23 minutes) |
| 3 | Weeks 1–3 | The builder's spike, in parallel: a generator, the solver, one new mechanic (a chain of two buildings, or a neighbour beside the zone) and the par-2 near-misses | None |
| 4 | Week 2 | The owner plays the four sites with the recorder on and names the reference iPhone | Minutes (P06 took 71 s) |
| 5 | Weeks 2–3 | Scan competitors, draft a store page, load stages from data, save progress | None |
| 6 | Week 4 | Decide against section 4. If all pass: developer account, Capacitor and TestFlight spike, and Season 1 (10 stages) as the vertical slice | The account and its fee; later, spend and ad accounts for the hook test |

**Cut now:** three of the four seasons until soft-launch data exists; physics perks; look or sound changes while counting runs; three-bay designs (none passed) and sites over six floors until the camera changes.

## 6. If the flags clear: seasons, perks and 40 stages

**Seasons.** One season is one district and one pack, matching "First district free, further districts as one-time purchases" (PLAN.md). Build each around one all-or-nothing mechanic, because what this physics settles reliably is which columns fail and which way the building falls (brief §4). *Cut* (season 1): the zone side and reinforced bases (C0R, C1R). *Neighbours* (2): buildings that block a wrong-way fall, under the fairer hit rule (D-L45). *Cores* (3): Kickers that tip a building over a solid side (K1M). *Chains* (4): only if a spike shows one collapse reliably toppling the next; otherwise a remix. Within each, use the council's order: introduce, develop, twist, conclude (§4.4). "New challenges" are optional goals the simulation already measures (zone share, a spared neighbour, charges within par, time to fall), each passing the 18-of-20 seed test first. *Assumption.*

**Perks** must be earned in play, never sold; informational (the X-ray survey of load paths, COUNCIL_REVIEW §10, idea 15) or cosmetic (worlds, replay cameras); and never needed for 3★. They must not become paid power (stronger charges, extra budget), answers bought with money or ad views, anything tied to energy, timers or streaks, or an unvalidated change to the simulation.

**Making 40 stages without building each by hand:**
1. **Generate** from rules: two bays of 44–48 units; heights and neighbours that keep storeys at 44 pt or more on every target screen (storey.json); reinforcement; a zone wide enough for the spread (244–316 units holds 93% of the debris in 92% of seeds, D-L41); budget and tools.
2. **Gate** with the unchanged solver: 18 of 20 seeds, hold-out seeds, the chance and lesson bars, steady difficulty. About 104 s a candidate (*Estimate*, §2.2); most will fail (D-L43), so a passing stage costs several times that (*Assumption*).
3. **Label** stages by answer (C0R, C1R, K1M …); no answer more than twice a season.
4. **Re-skin** passing stages per season, counted as reuse, not new challenges; re-run mirrored ones, because the zone side sets the debris direction (D-L41).
5. **Filter** with counted first-time players: a stage joins a season once they solve it unaided.
6. **Fix the camera first.** Framing by storey lifts the cap on height and neighbours.

## 7. What the team got right

- **Determinism first.** 1,920 of 1,920 and 11,820 of 11,820 re-runs are identical; 1,081 of 1,081 states agree across engines. The hardest part is done.
- **Limits measured, not hidden.** Timing and aim separated plans by 0.98 against about 2.6 needed; the spread barely moved even at 1/1000 of the noise (D-L49, D-L53). The claim was dropped, not faked.
- **An honest record.** Hold-out seeds are never tuned on, decisions made after seeing data are labelled, and the brief's own §6a exposes the brute-force route.
- **Ethics before economy:** no loot boxes, energy timers or streak penalties, and opt-in ads (PLAN.md; COUNCIL_REVIEW §12, decision 9).
- **Character.** The owner's title is the building wired to a HOLD button (`11-title.png`), and the bakery visibly takes damage under a fairer neighbour rule (D-L45).
- **Logging that respects players.** Codes, not names; no device identifiers (D-L89).
