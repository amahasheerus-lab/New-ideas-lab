# BREAKPOINT red team: build 4 seasons × 10 stages now?

> **Provenance.** Written on 17 December 2026 by a separate Claude reviewer that did not build the game, as the red team (five modelled seats), from `EVIDENCE_BRIEF.md`, the repository and the screenshots. It is kept as written. The builder checked its numbers against the repository; corrections are listed in the appendix of `../FINAL_REVIEW.md`, which is the synthesis.
>
> **Paths.** This text was written in the builder's working folder. Paths there under `/tmp/.../scratchpad/review/` now live here: the measurements in `measure/` and JPEG copies of the screenshots in `img/`, each file named from its number (`img/24-parkside-plan.jpg`). Screenshot numbers: 11 title, 13 Signal House rigged, 16 its fall, 17 its result, 21 Plinth Block, 23 the list of sites, 24 Parkside Tower, 25 the bakery hit during the fall, 26 its result.


*17 December 2026. Sources: the brief, the repository at commit 5058497 (build 3eca0ee), the P06 and P07 logs, and the nine screenshots.*

> **The seats are modelled perspectives:** Claude's own assessment of how people in these roles at chart-topping mobile studios typically reason. No real person or studio was consulted, and none is named. Players appear as codes only.

**Labels:** *Measured* (file, log or run), *Estimate* (arithmetic shown), *Assumption* (judgement). "D-L77" is line 77 of `DECISIONS.md`. Paths are relative to `breakpoint-prototype/`; `game.js` is `game/src/app/sun/game.js`; `one-action.json` and `storey.json` are in `council-review/final-review/measure/`.

## 1. Verdict

**No: do not build 4 × 10 now. There are four blockers.** The engineering is unusually sound. But no counted player has played any build, and the Stage A gate cannot be measured as written. The puzzle shows its answer on three of the four sites. The physics has allowed only three distinct answers, each a single action. The game fails if every stage is one action, either shown or found by trying each column, and most misses leave the building standing. Nothing rules that out yet. Seasonal districts are the council's Phase 3, after a soft launch (`council-review/COUNCIL_REVIEW.md` §9), and the project is in Phase 0. The two to four weeks of cheap tests in section 5 could make this a yes. If they pass, build one season of 10 as the vertical slice.

| Seat | Greenlight 4 × 10 now | Reason | Cheapest result that would change my mind |
|---|---|---|---|
| Portfolio and greenlight | No | The gate is unmet, no player is counted, and the pivot is open | Half the counted first-time players solve a hint-free site, give a correct reason, then play on |
| Live-ops and economy | No | Nobody returns and nothing is saved; perks that change the physics break validation | Data on returning players from a soft launch of one district |
| User acquisition and marketing | No | No market, price or acquisition data; the collapse is untested as an ad | A test of two hooks with a placeholder store page, judged on benchmarks the owner sources |
| Content and level production | No | Four sites, three answers; only two-bay buildings of six or seven floors | 10 passing stages, no answer used more than twice, and one new mechanic |
| Mobile technical director | Conditional | The core can carry 40 stages once it is proven on a phone and loads stages from data | A steady 60 fps on the owner's phone with the frame recorder on |

## 2. Seat by seat

### 2.1 Former portfolio and greenlight lead

1. **The gate is unmet, and S1 can no longer be measured.** Stage A needs S0, S1 (the full game beats watch-only) and S4 (PLAN.md). Only S0 is met, and watch-only was removed on 2026-12-15 (D-L77). The choice between redesign and sandbox is still open (brief §2), so content built now may serve the losing side. *Measured.*
2. **No player has been counted.** Counting started at P02 and restarted at P05 and P06 (D-L72, D-L74, D-L76), each time after a change to the game. Pilots may fix only "things that stop a session (not the game)" (playtest/ANALYSIS_PLAN.md, Procedure 1). P06 was the owner, on a mouse, and rated every item 5. *Measured.*
3. **The puzzle gives its answers away.** The answer flashes on sites 01 and 03 (`HINT`, game.js line 30). Site 02's tip says "Cut higher" (line 26). Site 04's answer is C0R, the same as site 01's. *Measured.* So no session on this build can show players solving unaided. *Assumption.*
4. **Every stage is one action.** Par is 1 on every site (game/src/sim/levels.ts), so each stage is one choice among 10 to 189 actions (one-action.json). Richer lessons reached at best 76% and 78% of random winners, against a 90% bar (D-L43). *Measured.*

### 2.2 Former live-ops and economy lead

1. **There is nothing live to run.** Retention is first measured in Stage C (PLAN.md, S8). Stars live in memory for four sites, and nothing is saved (game.js lines 36, 51, 190). *Measured.* Four seasons built ahead are a content plan, not live operations. *Assumption.*
2. **A season must be worth buying.** The first district is free, later ones are one-time purchases, and prices are unknown (PLAN.md). Ten stages last 10 × 22–83 s = 3.7–13.8 minutes at the pilots' pace, or 71 s ÷ 4 × 10 ≈ 3 minutes at the owner's. *Estimate (two uncounted pilots on an older build; brief §6c).* The owner must source price research.
3. **Perks that change the physics break validation.** A site ships only if its par plan keeps its stars on 18 of 20 new seeds (PLAN.md item 8). A stronger Kicker kept 3★ on 0–4 of 20 (D-L53). Four perks, each on or off, give 16 states × 40 stages × 103.5 s ≈ 18 hours of solver time (*Estimate*: (110 + 76 + 96 + 132) ÷ 4 = 103.5 s a site, game/reports/solve.json). Extra budget gains nothing, because 3★ needs charges within par, and par is 1 (game/src/sim/scoring.ts lines 50–53). *Measured.*
4. **Hints test the ethics line first.** In a puzzle with one answer, the obvious thing to sell is the answer. Keep hints free or earned, never bought. *Assumption.*

### 2.3 Former user-acquisition and marketing lead

1. **There is no market evidence and no store presence.** There is no market data, price test, acquisition-cost estimate or competitor scan (brief §2, §7), and no developer account or listing (PLAN.md item 10). The council's claim that nothing on mobile does exactly this still needs a scan (COUNCIL_REVIEW §4.4, finding 8). *Measured (absence).*
2. **The collapse is untested as an ad.** Nobody outside the project has rated a clip. The one independent comment on the destruction, after P02 and P03, was "not satisfying enough" (brief §5). *Measured (absence).*
3. **What the screenshots say as ad frames.** *Assumption (my reading).*
   - `11-title.png` is the best asset: the wordmark is the building, wired to a HOLD button.
   - `17-site0-result.png` ("Down in 4.9s with 1 charge", 100%) sells precision in one number.
   - The fall is not yet a spectacle. An "8%" gauge fills the top half of `25-parkside-hit.png`, and `16-site0-fall.png` shows a lean in a puff of dust.
   - `23-sites.png` reads as one building in four colours.
   - The drop zone in `13`, `21` and `24` does not read as a target.
4. **The ad and the game pull in different directions.** Demolition ads sell mayhem, but this game rewards restraint (COUNCIL_REVIEW §1). Test "one charge, 100%" against "OOPS, BAKERY" (`26-parkside-result.png`). *Assumption.*

### 2.4 Former content and level-production lead

1. **Supply is the bottleneck.** Ten random building shapes (about 900 plans each) and two designed concepts gave no robust lesson in timing or aim (D-L43). A spike of about 3 hours then made two sites with reinforced columns (D-L54, D-L56). That makes four sites with three answers. *Measured.*
2. **The lessons do not build on each other.** Plinth Block's "new" answer, C1R, already earns 3★ on Signal House. Parkside repeats C0R. Core Wall's K1M earns 3★ at four aims, so the aim does not matter (one-action.json). *Measured.* Each new answer came from blocking the obvious column. *Assumption.*
3. **The buildings are narrow and short.** Only two-bay designs pass. The project's rule is that each storey is at least 44 pt tall on screen (storey.json):
   - at 393 × 647 with today's camera, 7 floors without a neighbour give 43.7 pt, and 8 floors give 38.7–38.9 pt;
   - at 360 × 640, only 6 floors without a neighbour pass, at 49.3 pt.

   The brief's "taller than 7 floors" understates the limit. *Measured.*
4. **Misses are dull, and trying every column works.** 16 of 18 single taps on Signal House and 9 of 10 on Plinth Block leave the building standing (one-action.json). Tapping each column in turn finds 3★ (brief §6a). P02 and P03 cleared 7 of 8 site visits at the first attempt (brief §5). *Measured.*

### 2.5 Former mobile technical director

1. **The core is strong.** *Measured* (brief §3):
   - 1,920 of 1,920 S0 re-runs match.
   - 1,081 of 1,081 final states agree across Bun (JavaScriptCore), Chromium and Node.
   - 262 tests pass.
   - The build is 8 files and 359,840 bytes, with no outside URL.

   Agreement on JavaScriptCore bodes well for iOS, but it is not an iPhone. *Assumption.*
2. **No frames have been measured on a real phone.** All frame figures come from headless Chromium without a GPU (brief §3). There, the natural looks doubled the typical frame gap from 16.7 to 33.4 ms (D-L92), so richer art for the seasons will cost frames. Stage B needs "steady 60 fps on the reference iPhone" (PLAN.md), but no document names that phone. *Measured.*
3. **There is no app shell, and the app is built for four sites.** There is no Capacitor package (game/package.json), iOS project or pipeline, and item 10 waits for the owner's developer account. game.js hard-codes four sites:
   - arrays of four (line 36);
   - an end after site four (line 142);
   - the Kicker unlocked by site position (line 102);
   - hints tied to position (lines 24–30);
   - four bands in the site list (line 277).

   *Measured.*
4. **Touch has not been measured on this design.** S4 has not run. On older builds the owner rated touch 3 of 5 (P05). Pilots had 11 and 14 taps refused, and one player let go of DETONATE too early 9 times (brief §5). *Measured, not counted.*

## 3. Red flags

| # | Flag | Severity | Evidence | Cheapest test or change | Who decides |
|---|---|---|---|---|---|
| 1 | No player counted; counting has started three times | Blocker | brief §5; D-L72, D-L74, D-L76 | Freeze a build and count 8–12 first-time players. Allow only fixes for faults that stop a session. The owner plays under check codes | Owner (players, freeze); Claude (analysis) |
| 2 | The Stage A gate cannot be measured; the pivot is open | Blocker | PLAN.md; D-L77 | In free play, offer "free demolition" or "improve your stars" and count the choices. Or rewrite the gate | Owner (gate) |
| 3 | Answers are given away | Blocker | game.js lines 24–30 | Before counting, drop site 03's flash and site 02's "Cut higher". This changes text only | Claude |
| 4 | Only three one-action answers, two bays, and capped height | Blocker | D-L43, D-L56; storey.json | A two-week spike: 10 passing stages, no answer used more than twice, one new mechanic | Claude; owner if it fails |
| 5 | No data from a real phone; the reference phone is unnamed | Major | brief §3; PLAN.md | Port the frame recorder to this design. The owner plays once and names the phone | Owner; Claude |
| 6 | No app shell, store account or purchases | Major | game/package.json; PLAN.md item 10 | A Capacitor and TestFlight spike once the account exists | Owner (account, fee); Claude |
| 7 | No market, price or acquisition data; a season's worth is unknown (3.7–13.8 minutes) | Major | brief §2, §6c, §7 | Scan competitors, and time each hint-free site in counted sessions. Then test two hooks | Claude (scan); owner (spend, accounts, price) |
| 8 | Nothing is saved, and four sites are hard-coded | Major | game.js lines 36, 142, 277 | Load stages from data and save progress locally | Claude |
| 9 | Perks could break validation or sell power | Major | PLAN.md item 8; D-L53 | Perks only inform or change looks. Perks that change physics are validated in every state, and 3★ stays reachable without them | Owner (monetisation); Claude |
| 10 | Misses are dull, and trying every column works | Major | one-action.json | Show which way the building leans after a miss. Count retries that repeat the plan against retries that change it | Claude |
| 11 | The solver's bars are the builder's own ("12% and 90% are my choices") | Major | D-L40, D-L43 | Playtest the 76% and 78% near-misses as par-2 stages | Claude |
| 12 | Storeys fall under 44 pt above 6–7 floors and on 360 × 640; S4 not run | Major | storey.json; brief §5 | Frame the camera by storey before adding taller sites. Run S4 on three phone sizes | Claude; owner (recruiting) |
| 13 | The public repository holds the port of the owner's design | Minor | D-L93 | Make it private, or accept the risk | Owner |
| 14 | The score gauge hides the fall; there is no store art | Minor | `25-parkside-hit.png` | Show the gauge after the debris lands. Make store art once the look settles | Claude (gauge); owner (listing) |
| 15 | The sound balance has not been checked by ear | Minor | D-L95 | The owner listens once on the phone | Claude, after the owner listens |

## 4. Kill criteria, set now

"A third" and "half" are the analysis plan's own thresholds for a pattern, and they are themselves assumptions (playtest/ANALYSIS_PLAN.md). Each item gives the trigger, then the action.

1. **Solving.** In 8–12 counted sessions on the frozen build, fewer than half of players earn 3★ on a hint-free site with a correct `THEORY` note. → No content. The owner chooses a redesign or a sandbox test.
2. **Wanting more.** Fewer than a third carry on in free play and improve a site's stars (`free_*` and `result` events). → The same. Between a third and a half, make one change and run 4–6 more sessions (the plan's "mixed" rule).
3. **Confusion.** Half or more get `RANDOM?` or `LOST` notes. → Redesign the planning first.
4. **Touch.** Any accidental detonation, or more than 2% wrong columns in 150 or more placements. This is the council's proposed S4 rule, not a benchmark. → Fix the controls first.
5. **Supply.** Fewer than 10 stages pass the current solver bars, or a looser bar that players have validated, with no answer used more than twice and one new mechanic (*Assumption*). → No four-season plan. Rescope to one premium district, a daily building or the sandbox.
6. **Device.** The heaviest site misses "steady 60 fps" on the reference iPhone the owner names (PLAN.md), and a WebGL renderer does not fix it. → Port the game, as PLAN.md's fallback says, before any content. The owner sets the tolerance.
7. **Soft launch.** Day-1, day-7 or day-30 return, crash-free sessions, store rating, share rate or pack purchases fall below thresholds fixed before launch (COUNCIL_REVIEW §9). → No more seasons. The owner sets the thresholds from benchmarks they source, because the project has none.

## 5. The next two to four weeks instead

Content production should wait for four results: counted players solving unaided, one season through the solver, a measurement on a real phone, and a decision on the gate.

| # | When | Step | Owner's cost |
|---|---|---|---|
| 1 | Days 1–2 | Freeze the build. Remove the giveaways on sites 02 and 03. Give the owner separate codes. Port the frame recorder. Add the free-play choice if the owner agrees | One decision on the gate; no spend |
| 2 | Weeks 1–2 | 8–12 counted first-time players, in person | Recruiting, plus about 23 minutes a session (SESSION_SCRIPT.md: 15 play, 3 welcome, 5 talk). That is 3.1–4.6 hours in all (*Estimate*: 8 × 23 to 12 × 23 minutes). Any payment to players |
| 3 | Weeks 1–3, in parallel | The builder's spike: a generator, the solver, one new mechanic (a chain of two buildings, or a neighbour on the zone side), and the near-miss par-2 designs | None; solver time only |
| 4 | Week 2 | The owner plays the four sites once with the recorder on, and names the reference iPhone | About 10 minutes |
| 5 | Weeks 2–3 | Scan competitors, draft a store page, and load stages from data with saving | None |
| 6 | Week 4 | Decide against section 4. If all pass: a developer account, a Capacitor and TestFlight spike, and Season 1 (10 stages) as the vertical slice | The account and its fee. Later, spend and ad accounts for the hook test |

**Cut now:**
- three of the four seasons, until there is soft-launch data;
- perks that change physics;
- changes to look or sound while counting runs;
- buildings above six or seven floors, and three-bay designs, until the camera changes;
- the owner playing under participant codes.

## 6. If the flags clear: seasons, perks and 40 stages

**Seasons.** One season is one district and one pack, which fits "first district free, further districts as one-time purchases" (PLAN.md). Build each season around one mechanic with an all-or-nothing effect, because that is what this physics settles reliably: which columns fail, and which way the building falls (brief §4). *Assumption.*
- Season 1, *Cut*: the zone side and reinforced bases (C0R, C1R).
- Season 2, *Neighbours*: buildings that block a fall the wrong way, workable under the fairer hit rule (D-L45).
- Season 3, *Cores*: Kickers that tip a building over a solid side (K1M).
- Season 4, *Chains*: only if a spike shows one collapse reliably toppling the next. Otherwise, a remix of the first three.

Inside each season, use the council's order: introduce, develop, twist, conclude (§4.4). "New challenges" are optional goals the simulation already scores: zone share, a spared neighbour, charges within par, and time to fall. Each goal must first pass the 18-of-20 seed test. *Assumption.*

**Perks must be:**
- earned in play, never sold;
- informational, such as an X-ray survey of load paths (COUNCIL_REVIEW §10, idea 15) or a preview of the fall's direction, or cosmetic, such as worlds, replay cameras or the crew;
- never needed for 3★.

**Perks must not become:**
- paid power, such as stronger charges or extra budget;
- answers bought with money or ad views;
- anything tied to energy, timers or streaks;
- a change to the simulation shipped without validation in every state.

**How to make 40 stages without building each by hand:**
1. **Generate** stages from a small set of building rules:
   - 6 floors, or 7 with a neighbour, until the camera changes;
   - two bays of 44–48 units;
   - reinforcement and neighbours;
   - a zone wide enough for the real spread (244–316 units holds 93% of the rubble on 92% of seeds, D-L41);
   - budget and tools.
2. **Gate** them with the unchanged solver: 18 of 20 seeds, hold-out seeds, the chance and lesson bars, and steady difficulty. Each candidate takes about 104 s (*Estimate*, §2.2), and most of that time goes on rejects.
3. **Label** each passing stage by its answer (C0R, C1R, K1M …), and use no answer more than twice in a season.
4. **Re-skin** passing stages into each season's world, and count them as reuse, not new challenges. Re-run mirrored stages, because the side the zone is on sets the direction of fragments (D-L41).
5. **Filter** with counted first-time players. A stage joins a season once they solve it unaided.
6. **Fix the camera before adding height.** Framing by storey lifts the cap of six or seven floors.

## 7. What the team got right

- **Determinism first.** 1,920 of 1,920 and 11,820 of 11,820 re-runs are identical, and 1,081 of 1,081 states agree across engines. That is the hardest part of a physics puzzle, and it is done.
- **The limits were measured, not hidden.** Timing and aim separated plans by 0.98, against about 2.6 needed, and the spread barely moved even at 1/1000 of the noise (D-L49, D-L53). The claim was dropped, not faked.
- **The tests resist tuning.** Hold-out seeds are never tuned on, and the solver checks every site.
- **The record is honest.** Decisions made after seeing data are labelled, and the brief's own §6a exposes the giveaway.
- **The ethics line came before any economy.**
- **The stakes have character.** The neighbour rule is fairer, and the bakery visibly takes damage.
- **The owner's design works.** Its title teaches the one action (hold, then let go) without text. The result is one number mapped to stars, and the look is its own.
- **The logging respects players.** It uses codes, not names, and device records carry no identifiers (D-L89).
