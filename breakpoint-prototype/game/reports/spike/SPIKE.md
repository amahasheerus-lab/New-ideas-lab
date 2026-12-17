# Content spike: Stage A gate, part (c)

17 December 2026. Scripts are in `game/scripts/spike/`. Every validated candidate is in `game/reports/spike/stages.json`, and the full solver output for each batch is in `game/reports/spike/runs/`. The numbers below come from those files; the tables were printed by `node scripts/spike/table.ts all others fails`. Anything not measured is marked as an estimate.

**Checked by the main session, 17 December.** The validator calls `solveSite` with the sample sizes and bars of `scripts/solve.ts`. As in `solve.ts`, the hold-out is reported but is not a bar. The ten gate stages' numbers match the raw output in `runs/`, and the type check passes. One addition, an inference that was not measured: the sim counts a touch on a neighbour as a hit only above a speed (`HitRule` in `src/sim/sim.ts`). So a building can settle against the tall kiosk without losing a star. Whether the par plan touches it was not measured. A player may find that at odds with "mind the neighbour".

## Answer

**Gate part (c) is met as the gate is written.** There are 10 passing stages with 7 distinct answer labels, no label is used more than twice, and two of the stages have a new mechanic: a kiosk on the zone side that changes the outcome. For all 10, the zone was chosen on separate design seeds, so the 18-of-20 acceptance test was out of sample.

The pass is narrow. Under the strictest reading tried here, it falls short by 6 stages (see "Stricter readings"). That reading also requires each stage to keep its stars on 18 of the 20 hold-out seeds, to have its zone clearly to one side, and not to reuse a shipped building with its answer. Only 4 stages meet all of that, with 3 labels and no new mechanic.

## Method

1. **Explore** (`explore.ts`). I used 17 geometries: 4 to 6 floors, two bays of 44, 46 or 48, with the zone on the east. Nine have no neighbour and eight have a kiosk on the zone side. For each, I ran every one-charge plan at the site seed: Charges at all 17 times, and Kickers at every time and aim. I also ran the 2 default plans per column (a Charge, or a site-aimed Kicker fired at once) on the acceptance seeds 2 to 21 and on the design seeds 3001 to 3020. Each final state was cached. The zone reaches the physics only through which side it is on, and steel columns are built like any other column (they only refuse a charge). So one run serves every zone and every steel pattern.
2. **Fit** (`fit.ts`, `make-stages.ts`). For each default plan that wins, every other column with any winning plan is made steel. Then a zone is chosen where the plan keeps its stars on at least 18 of 20 fit seeds. A candidate is kept only if three things hold: that plan is then the only default winner, the estimated chance is below 10%, and, for a Kicker answer, at least 95% of the winning plans use a Kicker on that column. Every candidate has par 1, a budget of 2800, site seed 1 and x0 120. The tip text is a placeholder.
3. **Validate** (`validate.ts`). Each candidate goes through the unchanged solver: `scripts/lib/solve-site.ts` at the `npm run solve` sample sizes, with the `solve.ts` checks. S0 is measured as `scripts/s0.ts` does: the par plan and up to 9 other winners, re-run on 10 attempt seeds at 30, 60 and 120 fps.

Zones were chosen in two ways:
- on the acceptance seeds (in sample, as the item 8 search did): 19 candidates, named SPIKE;
- on the design seeds, leaving the acceptance test out of sample: 21 candidates, named D and S.

The hold-out seeds 5001 to 5020 were never used to choose a stage.

Labels are zone-relative: tool, then floor, then column (Z zone side, M middle, F far side). A near-duplicate counts once. That means the same label and number of floors, with steel that differs in at most 2 columns.

## Results

- **Validated: 40. Pass every solver bar and S0: 33.** Merging near-duplicates leaves 15 distinct passing stages with 8 labels: C0Z, C1Z, K0Z, K1F, K1M, K1Z, K2M and K3M.
- **S0:** every one of the 40 kept its result in all 11,730 re-runs, each time with an identical final state.
- **Zones chosen on the acceptance seeds:** 17 of 19 pass. Mean acceptance was 19.42 and mean hold-out 18.89 (of 20). Both failures are on the lesson bar.
- **Zones chosen on the design seeds:** 16 of 21 pass. Mean acceptance was 18.33 and mean hold-out 17.81. All 5 failures are on robustness.
- **For comparison, the shipped sites (from `reports/solve.json`):** hold-out 18 to 20, chance 2.3 to 7.4% with levers and 4.2 to 11.1% with defaults.

### The gate set

| Stage | Label | Floors x bay | Mechanic | Zone (offset) | Acceptance | Hold-out | Chance, levers | Chance, defaults | Lesson (all wins) | Default winners (of options) | S0 kept | Zone chosen on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D K0Z 5X46 TALL KIOSK | K0Z | 5 x 46 | 9 of 15 columns steel; kiosk zone side | 80..285 (16.5) | 18/20 | 18/20 | 2.1% | 8.3% | 20/20 | K0R (of 12) | 300/300 | design |
| D K1Z 6X44 KIOSK | K1Z | 6 x 44 | 9 of 18 columns steel; kiosk zone side | 80..330 (41) | 20/20 | 16/20 | 1.3% | 5.6% | 19/19 | K1R (of 18) | 300/300 | design |
| D K1Z 4X44 | K1Z | 4 x 44 | 5 of 12 columns steel | 125..350 (73.5) | 19/20 | 20/20 | 4.9% | 7.1% | 52/53 | K1R (of 14) | 300/300 | design |
| D K1F 6X44 | K1F | 6 x 44 | 12 of 18 columns steel | 0..330 (1) | 19/20 | 20/20 | 2.2% | 8.3% | 21/21 | K1L (of 12) | 300/300 | design |
| D K2M 6X44 | K2M | 6 x 44 | 11 of 18 columns steel | 50..320 (21) | 19/20 | 17/20 | 8.1% | 7.1% | 88/88 | K2M (of 14) | 300/300 | design |
| D K0Z 5X44 | K0Z | 5 x 44 | 9 of 15 columns steel | 95..340 (53.5) | 19/20 | 16/20 | 2.6% | 8.3% | 25/25 | K0R (of 12) | 300/300 | design |
| D K1M 6X46 | K1M | 6 x 46 | 10 of 18 columns steel | 65..300 (16.5) | 19/20 | 20/20 | 6.6% | 6.3% | 82/82 | K1M (of 16) | 300/300 | design |
| D C0Z 6X48 | C0Z | 6 x 48 | 6 of 18 columns steel | 105..410 (89.5) | 20/20 | 19/20 | 0.4% | 4.2% | 9/9 | C0R (of 24) | 270/270 | design |
| D C1Z 6X44 | C1Z | 6 x 44 | 7 of 18 columns steel | 95..385 (76) | 19/20 | 19/20 | 1.2% | 4.5% | 22/22 | C1R (of 22) | 300/300 | design |
| D K1M 5X46 | K1M | 5 x 46 | 9 of 15 columns steel | 85..315 (34) | 19/20 | 19/20 | 7.5% | 8.3% | 70/70 | K1M (of 12) | 300/300 | design |

Labels: K0Z 2, K1Z 2, K1M 2, K1F 1, K2M 1, C0Z 1 and C1Z 1. That is 7 distinct labels, each used at most twice.

The "offset" is how far the zone's centre is from the building's centre. Among the shipped sites it runs from 39.5 (Core Wall) to 94.5.

How to read the table:
- **New mechanic: met, with a neighbour on the zone side and no change to the sim.** I compared each kiosk stage with the same building, zone and steel without the kiosk, using the exploration cache.
  - In D K0Z 5X46 TALL KIOSK, the kiosk works as a backstop. The par plan keeps its stars on 18 of 20 acceptance seeds with the kiosk and on 9 of 20 without it.
  - In D K1Z 6X44 KIOSK, the kiosk rules out the Charge on the answer column. Without the kiosk, C1R also earns three stars at the site seed; with it, only K1R does.
- **Neighbours:** these two stages have one, on the zone side; the other 8 have none. As the brief notes, a neighbour fails the 44 pt target on a 360 x 640 phone with today's camera. So both new-mechanic stages need the camera change before they can ship.
- **Chance with defaults only:** this is what a player can now do, since Kickers are aimed by the site. It runs from 4.2 to 8.3%. Every passing stage has exactly one default winner among its 12 to 24 default options.
- **The two Charge stages** (C0Z and C1Z) use the column as the lesson, with either tool. That is because some Kickers on that column win too, but only with a set time or aim, which players can no longer choose. With defaults only, the Charge is the only winner.

### Stricter readings

| Reading | Stages | Labels | New mechanic | Gate (c) |
|---|---|---|---|---|
| As written; all zones chosen on design seeds (the set above) | 10 | 7 | yes, 2 stages | met |
| Hold-out at least 18 of 20, as every shipped site manages | 10 | 8 | yes (tall kiosk) | met, but 2 of the 10 had zones chosen on the acceptance seeds |
| Zone centre at least 39.5 from the building centre (Core Wall), so a player can tell which way the site aims a Kicker | 10 | 7 | yes (low kiosk) | met, but 1 zone was chosen on the acceptance seeds and 3 stages keep stars on fewer than 18 hold-out seeds |
| No shipped building reused with its answer | 10 | 6 | yes, 2 stages | met, but 2 zones were chosen on the acceptance seeds, and no Charge answer is left |
| Design seeds, hold-out at least 18 and zone clearly to one side, all at once | 7 | 5 | no | not met: short by 3 stages and the new mechanic |
| The row above, plus no shipped building reused with its answer | 4 | 3 | no | not met: short by 6 stages, 2 labels and the new mechanic |

The set as written has these weak points:
- 3 of the 10 keep their stars on fewer than 18 of the 20 hold-out seeds: 16, 16 and 17.
- 5 of the 10 have a zone more central than Core Wall's. For D K1F 6X44 the zone is centred on the building to within 1 unit, so a player cannot predict which way the site will aim its Kicker.
- D C0Z 6X48 is the Signal House building with its answer, plus six steel columns. D C1Z 6X44 is the Plinth Block building with its answer, under a different steel pattern. Neither counts as a near-duplicate under the rule above, but a player may recognise them.

### Other passing stages (23)

| Stage | Label | Floors x bay | Zone (offset) | Acceptance | Hold-out | Chance, levers | Chance, defaults | Lesson (all wins) | Zone chosen on | Near-duplicate of, or same building and answer as |
|---|---|---|---|---|---|---|---|---|---|---|
| SPIKE K2M 6X48 | K2M | 6 x 48 | 55..320 (19.5) | 20/20 | 17/20 | 5.0% | 5.0% | 75/78 | acceptance | SPIKE K2M 6X48 TALL KIOSK |
| SPIKE K0Z 5X46 | K0Z | 5 x 46 | 65..330 (31.5) | 20/20 | 20/20 | 2.3% | 8.3% | 21/22 | acceptance | SPIKE K0Z 5X46 TALL KIOSK, SPIKE K0Z 5X44, D K0Z 5X46 TALL KIOSK, D K0Z 5X46 |
| SPIKE K3M 5X46 | K3M | 5 x 46 | 65..365 (49) | 18/20 | 19/20 | 7.3% | 8.3% | 67/68 | acceptance | SPIKE K3M 5X44 |
| SPIKE K1F 6X44 | K1F | 6 x 44 | 0..330 (1) | 19/20 | 20/20 | 2.2% | 8.3% | 21/21 | acceptance | SPIKE K1F 6X46, D K1F 6X44, S K1F 6X48 |
| SPIKE C1Z 6X44 | C1Z | 6 x 44 | 95..405 (86) | 20/20 | 20/20 | 1.2% | 4.5% | 22/22 | acceptance | D C1Z 6X44, PLINTH BLOCK |
| SPIKE K1Z 6X44 | K1Z | 6 x 44 | 55..325 (26) | 20/20 | 19/20 | 1.6% | 6.3% | 21/21 | acceptance | D K1Z 6X44, D K1Z 6X44 KIOSK |
| SPIKE K1Z 4X44 | K1Z | 4 x 44 | 125..325 (61) | 19/20 | 19/20 | 4.9% | 7.1% | 52/53 | acceptance | D K1Z 4X44 |
| SPIKE K2M 5X46 KIOSK | K2M | 5 x 46 | 70..315 (26.5) | 20/20 | 20/20 | 8.8% | 8.3% | 80/82 | acceptance | - |
| SPIKE K1F 6X46 | K1F | 6 x 46 | 0..335 (1.5) | 20/20 | 19/20 | 2.3% | 8.3% | 22/22 | acceptance | SPIKE K1F 6X44, D K1F 6X44, S K1F 6X48 |
| SPIKE K3M 5X44 | K3M | 5 x 44 | 75..360 (53.5) | 19/20 | 17/20 | 6.1% | 8.3% | 54/57 | acceptance | SPIKE K3M 5X46 |
| SPIKE K1M 5X46 | K1M | 5 x 46 | 75..290 (16.5) | 20/20 | 19/20 | 8.9% | 8.3% | 82/83 | acceptance | SPIKE K1M 5X46 TALL KIOSK, D K1M 5X46, S K1M 5X48 |
| SPIKE K0Z 5X46 TALL KIOSK | K0Z | 5 x 46 | 65..285 (9) | 18/20 | 18/20 | 2.2% | 8.3% | 20/21 | acceptance | SPIKE K0Z 5X46, SPIKE K0Z 5X44, D K0Z 5X46 TALL KIOSK, D K0Z 5X46 |
| SPIKE K1M 5X46 TALL KIOSK | K1M | 5 x 46 | 75..280 (11.5) | 20/20 | 19/20 | 9.4% | 8.3% | 86/87 | acceptance | SPIKE K1M 5X46, D K1M 5X46, S K1M 5X48 |
| SPIKE K2M 6X48 TALL KIOSK | K2M | 6 x 48 | 55..315 (17) | 20/20 | 17/20 | 5.0% | 5.0% | 75/78 | acceptance | SPIKE K2M 6X48 |
| SPIKE K1M 6X46 | K1M | 6 x 46 | 70..360 (49) | 20/20 | 20/20 | 5.7% | 5.6% | 78/79 | acceptance | D K1M 6X46, S K1M 6X48 |
| SPIKE C0Z 6X48 | C0Z | 6 x 48 | 105..395 (82) | 20/20 | 19/20 | 0.4% | 4.2% | 9/9 | acceptance | D C0Z 6X48, SIGNAL HOUSE |
| SPIKE K0Z 5X44 | K0Z | 5 x 44 | 75..330 (38.5) | 19/20 | 19/20 | 3.2% | 8.3% | 27/30 | acceptance | SPIKE K0Z 5X46, SPIKE K0Z 5X46 TALL KIOSK, D K0Z 5X44 |
| D K0Z 5X46 | K0Z | 5 x 46 | 90..335 (46.5) | 20/20 | 19/20 | 2.1% | 8.3% | 20/20 | design | SPIKE K0Z 5X46, SPIKE K0Z 5X46 TALL KIOSK, D K0Z 5X46 TALL KIOSK |
| D K1Z 6X44 | K1Z | 6 x 44 | 45..325 (21) | 20/20 | 19/20 | 2.0% | 7.1% | 22/22 | design | SPIKE K1Z 6X44, D K1Z 6X44 KIOSK |
| S K1M 6X48 | K1M | 6 x 48 | 75..350 (44.5) | 19/20 | 19/20 | 5.4% | 5.0% | 84/84 | design | SPIKE K1M 6X46, D K1M 6X46, CORE WALL |
| S K1M 5X48 | K1M | 5 x 48 | 80..335 (39.5) | 18/20 | 19/20 | 9.5% | 8.3% | 88/88 | design | SPIKE K1M 5X46, SPIKE K1M 5X46 TALL KIOSK |
| S K2M 6X44 | K2M | 6 x 44 | 50..360 (41) | 19/20 | 17/20 | 8.2% | 7.1% | 89/89 | design | D K2M 6X44 |
| S K1Z 4X46 | K1Z | 4 x 46 | 125..355 (74) | 19/20 | 19/20 | 6.4% | 8.3% | 60/60 | design | - |

### Near-misses (7 failures)

| Stage | Label | Failing bar | Fit seeds kept (of 20) | Acceptance | Hold-out | Lesson (all wins) | Zone chosen on |
|---|---|---|---|---|---|---|---|
| SPIKE K0Z 6X48 KIOSK | K0Z | lessonEnforced | 19 | 19/20 | 19/20 | 10/13 | acceptance |
| SPIKE K3M 4X48 | K3M | lessonEnforced | 18 | 18/20 | 19/20 | 16/20 | acceptance |
| D K0Z 6X46 | K0Z | robust18of20 | 20 | 17/20 | 14/20 | 7/7 | design |
| D K0F 6X46 | K0F | robust18of20 | 19 | 14/20 | 14/20 | 8/8 | design |
| S K1F 6X48 | K1F | robust18of20 | 20 | 17/20 | 17/20 | 28/28 | design |
| S K0F 6X46 | K0F | robust18of20 | 19 | 14/20 | 14/20 | 8/8 | design |
| S K2M 5X44 | K2M | robust18of20 | 19 | 17/20 | 19/20 | 45/45 | design |

Why they failed:
- **Lesson (2 stages).** Their other winners are Kickers with a set time and aim, at odd 125 ms steps that the first exploration did not run (for example K3L@125/E on SPIKE K3M 4X48; each stage's list is under `nonLessonWinnersAtSiteSeed` in `stages.json`). Players can no longer set the time or aim, so a player could not find these plans. The bar counts them anyway, and I kept the bar unchanged. Later picks used every kick time.
- **Robustness (5 stages).** All of these had zones chosen on the design seeds, where they kept their stars on 19 or 20 of 20. On the acceptance seeds they kept them on only 14 to 17. The 18-of-20 bar is close to the real rate for many of these stages, so a stage chosen on one set of 20 seeds can miss on another.

## Other findings

- **The answers are mostly Kickers.** 8 of the 10 in the gate set are Kicker answers. The only Charge answers that passed are C0Z on the Signal House building and C1Z on the Plinth Block building, which are the shipped sites' own buildings and answers.
- **Steel carries every stage.** Each stage has 5 to 12 steel columns, which leaves exactly one default winner.
- **With defaults only, every winning plan on every stage uses the lesson.** Every plan listed under `nonLessonWinnersAtSiteSeed` in `stages.json` needs a set time or aim.
- **A low kiosk mostly does nothing.** For SPIKE K2M 5X46 KIOSK, the counts are the same with and without the kiosk: 82 three-star plans either way, and acceptance of 20 either way.

## Solver time

- **Exploration:** 17 geometries and 64,155 runs, taking 2,223 s on 4 worker threads.
- **Validation:** 40 stages and 72,620 runs, including the S0 re-runs, taking 2,828 s.
- **Wall clock:** 1.44 hours from the first spike script to the last validation, which is within the 4-hour cap. The time spent reading the brief beforehand is not counted.
- **Why I kept going after 10 passes:** the batches chosen on the acceptance seeds gave 17 passing stages on their own. I continued to rule out in-sample selection (the design-seed batches) and to look for a neighbour stage whose zone is clearly to one side (D K1Z 6X44 KIOSK).

## What to try next, and what needs the owner

1. **Owner: decide which reading of gate (c) counts.** As written, it is met. If hold-out, a clear zone side and no reuse of shipped buildings are all required, it is 6 stages short. That is a gate decision, so it is yours.
2. **Run the chosen 10 through the project's own pipeline on a branch.** That means adding them to LEVELS and SITE_META, then running `npm run solve`, `s0` and the golden files. The solver seeds its random sample from the stage name, so renamed stages need a fresh run. Based on the times here, I estimate about 1 to 2 minutes of solver time per stage. The stages also need real names and tips.
3. **Owner: decide whether near-centred zones are acceptable.** There are two options. One is a visible kick direction, such as an arrow on the Kicker. The other is a rule that the zone must sit clearly to one side; under that rule the gate is still met, but only by using one zone chosen on the acceptance seeds.
4. **Camera:** both new-mechanic stages have a neighbour, so they depend on the camera change for the 44 pt target.
5. **Not tested:**
   - two buildings in a chain, which needs a sim change (left untested, as the brief asked);
   - a neighbour on the far side only.

   Not repeated, because the brief already covers them: neighbours on both sides (chance 9.5 to 19%) and three-bay designs (out of scope, since stages must have two bays).
6. **Playtest question:** with steel leaving a single default winner on every stage, will players reason their way to the answer or fall back on trial and error? The solver cannot tell; a playtest is needed.
