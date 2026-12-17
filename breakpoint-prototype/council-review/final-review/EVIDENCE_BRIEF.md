# BREAKPOINT final review: evidence brief

> **Paths.** This text was written in the builder's working folder. Paths there under `/tmp/.../scratchpad/review/` now live here: the measurements in `measure/` and JPEG copies of the screenshots in `img/`, each file named from its number (`img/24-parkside-plan.jpg`). Screenshot numbers: 11 title, 13 Signal House rigged, 16 its fall, 17 its result, 21 Plinth Block, 23 the list of sites, 24 Parkside Tower, 25 the bakery hit during the fall, 26 its result.


Prepared 16 December 2026 by the builder (Claude) for the final council review and the red team. Every number below comes from a file in the repository or from a measurement run for this review, and says which. **Measured** = from an automated run or a log. **Estimate** = worked out, not measured. **Assumption** = judgement. Repository root: `/home/user/New-ideas-lab/breakpoint-prototype` (below, paths are relative to it).

## 1. What is submitted

- **The game** at build `3eca0ee` (2026-12-16; the branch head `b935704` changes only documents). It is the owner's own design, "Let the sun in", made in Claude Design and ported onto the game's tested simulation. The simulation (`game/src/sim`) has not changed since before the port.
- **Four sites** (`game/src/sim/levels.ts`, `LEVELS`):

| # | Site | Floors | Columns | Rule | Intended answer (par 1 everywhere) |
|---|---|---|---|---|---|
| 01 | SIGNAL HOUSE | 6 | 3 | none | C0R: Charge, ground floor, zone side |
| 02 | PLINTH BLOCK | 6 | 3 | ground floor and middle column reinforced | C1R: Charge one floor up, zone side |
| 03 | CORE WALL | 6 | 3 | zone-side column reinforced on every floor | K1M: Kicker, first floor, middle, aimed |
| 04 | PARKSIDE TOWER | 7 | 3 | a bakery neighbour | C0R again, with the bakery at stake |

- **Controls in the design:**
  - Tap a column to rig a Charge; tap it again to take the Charge back.
  - From site 03, drag more than 20 px from a column to make a Kicker, aimed one of 8 ways.
  - Hold the round button until the ring fills, then let go.
  - There is no timing editor and no Undo.
  - A flashing hint shows the answer's column on sites 01 and 03.
  - Results show a "sun %" (rubble in the zone) and stars: 1★ needs the building down with ≥60% in the zone; 2★ needs ≥80% and no neighbour hit; 3★ needs ≥90% and charges within par (`game/src/sim/scoring.ts`).
- **The design page keeps no progress between visits.** Stars and best scores are held in memory for exactly four sites (`game/src/app/sun/game.js` lines 36, 51, 190), and the list of sites draws four bands (line 277).
- **Screenshots** of the current build at 393 × 647 pt (headless Chromium): `/tmp/claude-0/s/408813688559/scratchpad/review/img/`. They show the title (11), Signal House rigged (13), its fall (16) and result (17), Plinth Block (21), the list of sites (23), Parkside Tower in plan (24), the bakery hit (25) and its result (26).

## 2. Where the project stands against its own plan (`PLAN.md`, `DECISIONS.md`)

- **Stage A** (web; prove a fair, repeatable game): backlog items 1–8 are done, with item 8 short of its target (see section 4). Item 9, the playtest, is built and published privately, but **no counted participant session has run** (section 5). Item 10, the iOS shell and TestFlight pipeline, needs the owner's Apple account.
- **Stage A gate**, as written in `PLAN.md`:
  1. S0, the same plan gives the same result in ≥99% of re-runs: **met** (section 3).
  2. Study S1 (about 34 players) shows the full game beats watch-only: **not run.** On 2026-12-15 the owner removed watch-only from the small playtest (DECISIONS row of that date). That small test was the step before S1, so the comparison the gate names has no study planned to measure it. The analysis plan notes that a sandbox-leaning result would need its own test before any pivot.
  3. S4, one-thumb placement with no accidental detonations: **not run.**
- **Pending owner decision (a pivot):** redesign the planning half, or take the council's sandbox fallback. It waits on the small playtest (8–12 players).
- **The council's development plan** (`council-review/COUNCIL_REVIEW.md` section 9):
  - Phase 0, prove the fun: 8–10 sites; gates S0, S1, S4.
  - Phase 1, vertical slice: one district of 10–12 sites.
  - Phase 2, soft launch: 30–40 sites, part generated.
  - Phase 3: "seasonal districts".
- **Business model** (owner, 2026-12-11): free with packs. The first district is free; further districts are one-time purchases. No loot boxes, energy timers or streak penalties; ads only if opt-in. Prices are unknown, to be tested with a fake-door price test in soft launch. **No market data, price test, acquisition-cost estimate or competitor scan exists in the repository.**
- **The owner's new request (2026-12-16):** a full game of at least 4 seasons × 10 stages, each season with new challenges and perks, built only "if there are no red flags".

## 3. Engineering evidence (measured)

- **Repeatability (S0)** (`game/reports/s0.json`; DECISIONS 2026-12-12):
  - Game sites: all 1,920 re-runs of the 64 winning plans end in the same final state as the stored result. The re-runs cover 30, 60 and 120 fps, frame-time jitter and slow motion.
  - The prototype gate: 11,820 of 11,820 re-runs.
- **Robustness to new physics-noise seeds.** The owner's bar is that each intended par plan keeps its stars in at least 18 of 20 new seeds.
  - Results: Signal House C0R 20/20, Plinth Block C1R 19/20, Core Wall K1M 19/20, Parkside C0R 20/20.
  - Hold-out seeds: 19, 19, 20 and 18 of 20.
- **Cross-engine:** 1,081 of 1,081 final states agree across Bun (JavaScriptCore), Chromium 158 and Node 22.
- **Solver** (`game/reports/solve.json`): every site passes.
  - Chance rates are 2.3–7.4% with random levers and 4.2–11.1% with default timing and aim.
  - At least 90% of random winning plans use the site's lesson, though Parkside is the closest to the bar at 53 of 58.
- **Tests:** 262 pass and the typecheck is clean, at build 3eca0ee.
- **Bundle:** 8 files, 359,840 bytes, with no outside URL.
- **Frame cost.** This is relative only: headless Chromium with no GPU, 393 × 647 at 3×.
  - During a Parkside collapse every frame gap was 16.7 ms.
  - The design's work per frame was p50 0.9–1.0 ms and p95 2.5–2.8 ms.
  - **Not measured on a real phone.**
- **Touch targets at 393 × 647 pt:** neighbouring columns are 58.7–66.9 pt apart and storeys 44.0–50.2 pt, with Parkside the tightest.

## 4. Content: what the physics has allowed so far (DECISIONS 2026-12-11 and 2026-12-12)

- **Only four sites, with three distinct answers, pass the bar.** The bar is a non-obvious best plan, robust to noise, with the lesson used. Those three answers are C0R, C1R and K1M; Parkside repeats Signal House's answer with a neighbour. **No 3-bay or other design reached the lesson bar.** Twin Core, the prototype's fourth site, is out.
- **Timing and aim cannot carry a lesson in this physics.**
  - A lesson needs a zone edge that separates two plans' debris on 90% of seeds, about 2.6 times the spread across seeds.
  - The best separation found was 0.98 in the game's physics. Kicker ×3 reached 2.5 for one pair, but then throws debris out of the zone.
  - The collapse stays chaotic even at 1/1000 of the noise (`game/reports/physics-variants.json`).
- **Debris spreads widely.** A 6-floor, 2-bay block needs a zone 244–316 units wide to hold 93% of its rubble in 92% of seeds. Kicker aim and charge delays move the rubble by only 20–40 units.
- **Whether a building falls is decided by which columns are cut, robustly.** This is the lever that works.
- **Ideas logged but not built:** a Cutter tool (in the simulation as an opt-in, not in the game), multi-building chain reactions, materials, wind, a generator from a structural grammar, a level editor with solver-checked publishing, and a daily building (COUNCIL_REVIEW sections 7 and 10).

## 5. Player evidence. None of it is counted; it is all pilots or check runs.

| Code | Date, build | Device | What happened |
|---|---|---|---|
| T01, T02 | 12 Dec, a2693c2 | phone | Pilots. The play part took 1.5–5.5 min for four sites; watching took 40–45 s |
| P02, P03 | 14 Dec, 96b9190 | phone | Reclassified as pilots. The facilitator recalled, after the sessions: "fun but not easy to play"; "the destruction effects not satisfying enough (sounds and motion)"; neither player saw the point of watching; one wanted more challenge. 7 of 8 site visits were cleared at the first attempt, but 3★ came only once. Players had 11 and 14 picks refused (over budget or reinforced). One player let go of DETONATE 9 times before holding it |
| P04 | 14 Dec | phone | Check run: the documented winning plans, first time, all within 37 s |
| P05 | 15 Dec, 671749b | phone | The owner's own two sessions. Their notes: the new sounds were better except the glass; collateral damage had no visible effect; removing a charge was not intuitive; remove the watching part. They rated "touch" 3/5 and every other item 5 |
| P06 | 16 Dec 00:42 UTC, 3eca0ee | **computer, mouse** (867 × 987) | The owner's own check of the design; their notes identify them. All four sites earned 3★ at the first attempt, in 15–21 s each and 71 s in all. Every rating was 5. They ended free play after 4 s. Note: the new version is much better than the old |
| P07 | 16 Dec 21:36 UTC, 3eca0ee | phone (393 × 739) | Incomplete: 38 s. Signal House and Plinth Block each earned 3★ at the first touch; Plinth Block has no hint. The page was hidden 4 s after the second result. No notes. Most likely a check by someone who knew the answers (assumption) |

**So:** no participant has played the current design in a counted session, and no counted session has run on any build. Studies S1, S4 and S5 have not run. The owner's own impression of the design is strongly positive (P06), but the owner knows every answer.

## 6. Measurements made for this review

**6a. Every single action the design's controls allow, at each site's own noise seed** (`review/measure/one-action.ts`, run 16 Dec, 22 s on 4 cores). Par is 1, so only a single action can earn 3★.

| Site | Columns you can rig | Actions | 3★ | ≥2★ | ≥1★ | Building comes down | Bakery hit |
|---|---|---|---|---|---|---|---|
| SIGNAL HOUSE | 18 | 18 (Charge only) | 2 (C0R, C1R) | 2 | 2 | 2 | 0 |
| PLINTH BLOCK | 10 | 10 (Charge only) | 1 (C1R) | 1 | 1 | 1 | 0 |
| CORE WALL | 12 | 108 (Charge, or Kicker × 8 aims) | 8 | 18 | 37 | 38 | 0 |
| PARKSIDE TOWER | 21 | 189 | 14 | 31 | 56 | 60 | 70 |

What the table shows:
- On sites 01–02, 16 of 18 and 9 of 10 single taps leave the building standing, so there is no collapse at all.
- On site 01 the hint flashes the answer.
- A player who taps every column in turn is guaranteed 3★ within 18 tries on site 01 and 10 on site 02.
- On sites 03–04, 7.4% of actions earn 3★ (8 of 108; 14 of 189).

**6b. Storey height on screen against floor count.** This is the design's plan camera (`planCam`, game.js line 79), computed. It reproduces the measured 50.2 and 44.0 pt at 393 × 647 and the measured 47.1 and 62.1 pt at 390 × 844.

| Viewport (pt) | 6 floors | 7 | 8 | 9 | 10 | 12 |
|---|---|---|---|---|---|---|
| 393 × 647, no neighbour | 50.2 | 43.7 | 38.7 | 34.7 | 31.5 | 26.5 |
| 393 × 647, with a neighbour | 47.5 | 44.0 | 38.9 | 34.9 | 31.6 | 26.6 |
| 393 × 739, with a neighbour | 47.5 | 47.5 | 45.2 | 40.6 | 36.8 | 31.0 |
| 390 × 844, with a neighbour | 47.1 | 47.1 | 47.1 | 46.3 | 42.0 | 35.4 |
| 360 × 640, with a neighbour | 43.5 | 43.3 | 38.3 | 34.3 | 31.1 | 26.2 |

- With today's camera, buildings taller than 7 floors give storeys under the 44 pt rule on the owner's usual view (393 × 647).
- On a 360 × 640 phone, today's Parkside (43.3) and a 6-floor site with a neighbour (43.5) are already just under.

**6c. Content consumption (estimate).** The pilots took 1.5–5.5 min to play four sites, about 22–83 s a site. If later sites take as long, 40 stages would take about 15–55 minutes in all. This is an estimate from two uncounted pilots on an older build.

## 7. Known limits of this evidence

- One browser engine for the visuals.
- No real-phone frame profile.
- No counted players.
- The facilitator's notes on P02 and P03 were written after the sessions.
- The council's original pass marks are proposed targets, not benchmarks.
- No market, price or acquisition data at all.
