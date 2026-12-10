# BREAKPOINT: expert council review

*A review of the UX and visual design (four phone screens) and the playable prototype (`index.html`) on branch `claude/gifted-noether-my8d9l`, 10 December 2026.*

> **Bottom line.** Medium potential, low-to-moderate confidence. The collapse already delivers. The planning half and the reliability of outcomes do not yet. Both can be tested cheaply in the 2D prototype before anyone builds the 3D design.

## How to read this report

**Sources.**
- *Brief*: `REVIEW_BRIEF.md`.
- *Design 1–4*: the four design screens (map, plan, collapse, site cleared).
- *Shot 1–5*: the five prototype screenshots (intro, stress view, slow motion, results, site menu).
- *L123*: line 123 of `index.html`.

**Labels.** Facts from the materials cite their source.
- **Measured** marks numbers from the council's own automated runs of the prototype: headless browser, scripted plans, no human players (method in the appendix).
- **Assumption** marks judgement not yet backed by evidence in these materials.
- **Estimate** marks a number we worked out rather than measured.

**Access.** We read every file the links point to from a clone of the branch (commit `9d3fb51`), so nothing was out of reach. One substitution: the prototype loads matter.js 0.19.0 from cdnjs, which our machine could not reach, so our runs used the identical 0.19.0 release from npm.

**What we added.**
- 13,065 automated runs of the prototype: a census of possible plans on all three sites, re-runs with new random numbers and at other frame rates, and flash timing;
- colour-vision simulations and contrast ratios;
- on-screen size measurements at four phone sizes.

These test the code, not the fun. Nothing here replaces human playtests.

## 1. Verdict

**Potential: medium. Confidence: low to moderate.** The ceiling is high if the planning half proves deep. We can't rate it higher until humans have played it, and we can't rate it lower because the payoff already works.

**The three main reasons**

1. **The payoff is real and distinctive.**
   - A 30-second loop of plan, hold and watch (brief). The goal is precision rather than mayhem, with a characterful neighbour at stake.
   - The collapse is well made: slow motion, splitting slabs, shattering glass, a boom and impact crunches (L294–348, L362–378).
   - It sits in a toy-diorama look that reads well and passes text contrast (section 2).
2. **The thinking half is not a game yet.** The stress colour shows only floor height (L238), the Kicker aims itself (L283, L292) and timing is fixed (L522). In our census, 23% of all 2-charge plans on Site 01 earn 3 stars, mostly without using the site's lesson. On Site 02, 75% of plans that land the debris well are capped at one star by the bakery rule, and on Site 03 only 9 of the 6,752 plans within par that we tried earned two stars, each only just, and kept them in only 1 of 90 re-runs with new random numbers.
3. **The same plan does not give the same result.** Blasts and splits draw random numbers (L285–286, L332–333), and the physics advances per drawn frame, not per second (L520–521). Plans that had just earned 3 stars kept them in 60% of re-runs on Site 01 and 29% on Site 02. At 120 frames a second, the same Parkside plans earned 3 stars 17% of the time, against 31% at 60. A planning game depends on "my plan caused this".

| Expert | Score /5 | In one line |
|---|---|---|
| Cognitive neuroscientist | 4 | The prediction-and-payoff loop suits the reward system; chance blurs the signal |
| Behavioural psychologist | 3 | Healthy intrinsic core; rewards send mixed signals; retention unknown |
| Visual perception scientist | 4 | Distinctive and legible; colour meanings and the stress view need rebuilding |
| Senior game designer | 3 | Strong, ownable hook; depth unproven and mostly absent from today's sites |
| UX and human factors | 3 | Aims at the right problems; the core touch target and retry flow fail |
| Experimental psychologist | 3 | Plausible but unevidenced; cheap to test |

## 2. What already works

- **Concrete goals on screen.** Two goal chips sit under the title (Design 2, Shot 2), and the chip flips to "BAKERY HIT" on failure (Shot 4, L312). Players always know the two aims.
- **Firing is hard to do by accident.** You hold for 0.6 s while a ring fills (L57, L514). The button is disabled until a charge is placed (L249) and cancels on release (L274).
- **The plan is visible as a sequence.** Numbered markers on the columns match the sequence bar (Shot 2, L248, L481–489).
- **The collapse is juicy.**
  - Slow motion on the first blast (L299, L517).
  - Flash, shake, and a boom with a falling low tone (L296, L362–371).
  - Impact crunches spaced at least 70 ms apart (L320).
  - Facades shatter into glass chips (L341–348); slabs and columns split on hard impacts (L318, L324–339).
  - Short vibrations on Android (L379).
- **The round ends looking at your work.** The camera lifts the rubble above the results sheet (L448–450, Design 4, Shot 4).
- **A coherent visual identity with readable text.** **Measured:** all 14 text and background colour pairs in the prototype pass 4.5:1 (5.4 to 16.2:1). The brief's contrast claim holds.
- **The map shows each site's state by its look.** Blueprint, standing or rubble (Design 1): recognition, not recall.
- **The design anticipates the hardest problem.** It has a fall arc and landing ring, a load tag (Design 2), and a stripped-down collapse HUD with a live "debris in zone" bar (Design 3).
- **A short, cheap loop.** **Measured:** the collapse takes a median 5.0 s (Site 01), 5.9 s (Site 02) and 5.4 s (Site 03) from the end of the hold to the result at 60 fps, then the results sheet follows 0.5 s later. Retry is one tap.
- **Built to be tested.** One file, easy to instrument. Our 13,065 runs took about 34 minutes on four processor cores, so automated balancing of every site is practical.
- **Sensible teaching intent.** One idea per site (brief) with a tip for each (L172–174).
- **Stakes you can care about.** A small bakery with an awning and a heart badge (Design 2) gives the player something to protect. **Assumption:** that this raises emotional stakes; S1 and S7 can check.

## 3. What is missing or risky, most severe first

| # | Severity | Issue | Evidence |
|---|---|---|---|
| 1 | Critical | **Planning depth is not shown.** The stress colour encodes floor height only, the Kicker aims itself, timing is fixed, and the current sites can be cleared by chance or barely at all. *(Brief known limit: the stress view is a rough guess.)* | L238, L283, L292, L522. **Measured:** Site 01: 23% of all 2-charge plans earn 3 stars, 56% of 3-star plans skip the lesson. Site 02: 75% of good drops capped by the bakery. Site 03: 9 of 6,752 plans within par earned two stars; 1 of 90 re-runs of them kept two |
| 2 | Critical | **The same plan gives different results.** Blasts and splits draw random numbers; the physics advances per drawn frame, so phones with faster or slower screens play out differently. | L285–286, L332–333, L520–521. **Measured:** 3-star plans kept 3 stars in 60% (Site 01) and 29% (Site 02) of re-runs; collapse length 8.0 s at 30 fps, 5.5 s at 60, 3.9 s at 120 (Site 02) |
| 3 | Critical | **No human evidence yet.** No playtests, no sessions on a real phone, no performance profiling. *(Brief known limit.)* | Brief |
| 4 | High | **The neighbour-damage rule caps good drops.** The bakery stands 21.5 world units from an 8-storey tower 288 units tall, and large pieces count as a hit at a speed of 0.08 against 0.35 for small ones. *(Brief known limit.)* | L173, L213, L311. **Measured:** 807 of 1,074 Parkside plans with ≥80% in the zone (75%) flagged as a hit; 779 of those by a large piece moving slower than 0.35 |
| 5 | High | **The isometric 3D design multiplies the selection and readability problems,** with hidden columns and ambiguous fall direction, at an unknown performance cost. The 2D prototype already caps pieces at 240. | Design 2, L325 |
| 6 | High | **Core touch targets are below the design's own 44 px rule.** | **Measured:** column hit area about 33 px tall at 390 × 844, 27 px at 360 × 640; START DEMOLITION renders 24 px tall (L78 `flex:1` in a column layout) |
| 7 | High | **Retry erases the plan,** so every attempt starts from zero. | L557 → L225 |
| 8 | High | **Colour meanings are overloaded,** and the stress view fades for colour-blind players. | Section 4.3; **Measured (simulation)** |
| 9 | High | **The score can't be explained.** Two "SCORE" numbers on one screen, money added to points, $12,000 collateral shown but never deducted, and "CHAIN" praises extra charges. | Shot 4; L394, L402, L301 |
| 10 | Medium | **Many plans produce no collapse at all.** Without the collapse there is no payoff, and the failure is dull rather than instructive. *(Brief known limit: the physics is simplified.)* | **Measured:** left standing: 30% of 2-charge plans on Site 01, 56% on Site 02, 83% on Site 03 |
| 11 | Medium | **"Pause" does not pause.** It opens the site list while the simulation keeps running. | L103, L562–565, L512–547 |
| 12 | Medium | **Reset sits next to Undo with a near-identical icon,** no confirmation, and works mid-collapse. | Shot 1–2, L110–111, L555 |
| 13 | Medium | **In the design, Skip sits where Detonate was,** and "BAKERY SAFE" shows before the pieces settle. | Design 2 vs Design 3 |
| 14 | Medium | **Full-screen flashes can exceed three per second.** | L296, L507. **Measured:** 4 flashes inside one second with the 8 charges Twin Core's budget allows; 3 with 6 on Parkside |
| 15 | Medium | **Taps land on the wrong floor for about half a second after Retry or Next.** | L253 vs L449–450. **Measured:** see 4.5, finding 7 |
| 16 | Medium | **No progression, economy or saving beyond one browser.** The design's star gate forces a replay. *(Brief known limit.)* | Brief; Design 1 (14★ + 3 < 18★) |
| 17 | Medium | **Accessibility gaps.** Only Detonate works from the keyboard, and it skips the hold; the canvas has a static label; reduced motion only affects one slide. *(Brief known limit.)* | L275, L100, L95 |
| 18 | Low | **Design and prototype disagree on details.** Parkside has 11 floors against 8; the plan is limited by both budget and counts; "3 of 6 charges used"; a 0.60 s third charge. | Design 1, 2, 4; L173 |
| 19 | Low | **Canvas text is tiny:** "DROP ZONE" about 6 px, charge numbers about 7 px. | **Measured** at 390 × 844 |

## 4. Each expert's findings

Each expert worked from the same materials and our measurements, independently, before the council compared notes (section 6).

### 4.1 Cognitive neuroscientist: is it satisfying at the level of the brain?

**Summary.** BREAKPOINT is, underneath, a prediction test: imagine the fall, commit, watch the world answer. That is a strong recipe for reward, because the brain's learning signal is the gap between what it expected and what happened. The recipe needs three things the current build only half supplies: a clear prediction to test, an outcome caused by the plan rather than by chance, and an error the player can see. The spectacle half (hold, boom, slow motion, crunch) is already well tuned for arousal. Its timing is fixed to the first charge, so the slow motion is often over before the moment that decides the outcome.

**Concepts applied.** Reward prediction error; anticipatory signalling under uncertainty; incentive salience ("wanting" versus "liking"); sense of agency and intentional binding; attentional capture and competition between salient events; multisensory integration; the peak-end rule; curiosity as an information gap.

**Findings**

1. **The plan-to-outcome signal is diluted by chance.** Dopamine neurons in the midbrain fire when an outcome is better than expected and dip when it is worse. Animal work from the 1990s on showed this, and it is the best-established account of how reward teaches. A planning game exploits it only if the error is *about the plan*. In the prototype each blast throws four fragments with random speeds (L285–286), split pieces get random speeds and spin (L332–333), and the physics advances a fixed amount per drawn frame rather than per second (L520–521). **Measured:** We took 40 plans that had just earned 3 stars on Site 01 and re-ran each with 10 new sets of random numbers. Only 60% of re-runs kept 3 stars, and only 6 of the 40 plans kept them every time. On Site 02 the figure was 29%, and no plan kept 3 stars every time. The frame rate matters too. The same Parkside plans took a median 5.5 s to settle at 60 frames a second, 3.9 s at 120 and 8.0 s at 30, and their 3-star rate fell from 31% at 60 to 17% at 120. When the same action sometimes wins and sometimes loses for reasons the player cannot see, the error signal becomes noise: it still arouses, but it stops teaching.
2. **There is no moment of prediction.** The prototype never asks the player what they expect: no arc, no landing ring (brief, design-versus-prototype table). Without an explicit expectation the outcome can only be "nice" or "bad", not "I was right". The design's dotted arc and landing ring (Design 2) fix this, but an exact arc removes the surprise the reward depends on. In monkey studies, some dopamine neurons ramp up during the wait before an uncertain reward, most strongly when the odds are near even. That is an analogy for games, not proof (see 4.6), but it argues for showing a *range* of likely outcomes rather than a single exact path.
3. **The anticipation arc is short and only visual.** The hold lasts 0.6 s with a filling white ring (L57, L514); the first charge fires on the same frame the ring completes (L514, L522). No rising sound or haptic accompanies the hold. Anticipation is a large part of reward, so this is the cheapest place to add intensity: a rising tone and haptic ticks while holding, a short silent beat once armed, audible clicks that match the sequence timeline.
4. **Slow motion is spent on the cut, not the decision.** Slow motion starts at the first charge and lasts 1.7 s of real time at 0.33× speed, then ramps back over 0.6 s (L299, L517). That covers roughly the first half-second of simulated time. **Measured:** On Parkside the bakery counted as hit a median 1.63 s into the simulation (10th–90th percentile 1.13–2.68 s). Slow motion covers only about the first 0.56 s of simulated time and is back to full speed by about 0.96 s. So the moments that decide the stars, like the tip toward or away from the neighbour and the first big impact, mostly play at full speed. Slow motion helps memory and the sense of "I did that": people remember frightening events as lasting longer, and a study of legal video found that viewers judge actions shown in slow motion as more deliberate. It should be triggered by events (tilt past a threshold, a near miss to a neighbour, the first big impact), not by the clock.
5. **Every salient signal fires in the same instant.** Flash (60% white over the whole screen), shake, sparks, 26 dust puffs and a pop-up label all start on the blast frame (L294–300). Attention goes to sudden onsets, so these compete with the one thing the player needs to see: which way the building starts to lean. The brain gets the boom but not the cause. Stagger them: the cut and lean first, then dust and text.
6. **Agency: the timer, not the player, pulls the trigger.** Firing happens when the hold completes (L514), not at a discrete act such as a release. In intentional-binding experiments, people perceive their own voluntary actions and the outcomes as closer together in time, a marker linked to feeling in control. "Hold to arm, release to fire" could strengthen that feeling. It could also cost safety; the UX specialist disagrees (section 6).
7. **The multisensory timing is good.** Boom, flash, shake and vibration are triggered in the same call (L296), and impact crunches are spaced at least 70 ms apart (L320) so they read as separate events, not mush. That temporal coincidence is what makes a hit feel weighty. On iPhone browsers the vibration probably does nothing. **Assumption:** to our knowledge Safari on iOS does not implement the Vibration API (L379), so check on a device.
8. **The round ends on its weakest moment.** People judge an experience mostly by its peak and its end. The peak (the collapse) is never replayed; the end (Shot 4) is a results card with two different "SCORE" numbers and "DOWN, WITH DAMAGE" in large type. End each round on a short replay of the decisive moment, then the score.
9. **What brings players back without hooks:** liking, not just wanting. Variable, unpredictable rewards are good at creating *wanting* (the urge to try again) without increasing *liking* (the pleasure itself). The healthy hooks here are liking-driven: a collapse that is lovely to watch, competence, and curiosity ("what if I cut here instead?"). New physical behaviour keeps prediction errors fresh: new materials, chain reactions, wind.

**Score: 4/5.** The loop has the ingredients the reward system responds to. The current build blurs the signal (chance, no prediction), and that is fixable.

**Top 3 recommendations**
1. Make outcomes attributable: remove gameplay randomness or seed it per site, tie physics to simulated time, and show the decisive moment clearly.
2. Give the player a prediction to test, with some uncertainty left in: a likely-fall *cone* or a "call your shot" landing pin that is scored. Avoid an exact arc.
3. Build the anticipation-to-payoff arc: audio and haptics during the hold, a beat once armed, slow motion triggered by events, and a short highlight replay before the results.

### 4.2 Behavioural psychologist: motivation, habit and the line to compulsion

**Summary.** The intrinsic core is healthy: competence (my plan worked) plus the pleasure of watching. The reinforcement around it sends mixed signals. The criteria for stars are hidden while planning. Praise is handed out for things that are not achievements. A single neighbour contact caps the round at one star, and in our runs that contact was often unavoidable or invisible. Retrying is expensive because it erases the plan. None of this needs heavier extrinsic rewards. It needs the existing rewards to carry information.

**Concepts applied.** Operant reinforcement and schedules (fixed criteria versus variable ratio); self-determination theory (competence, autonomy, relatedness); intrinsic versus extrinsic motivation and the undermining effect; informational versus controlling feedback; goal-setting theory; response cost; near-miss effects; learned helplessness; habit formation in stable contexts; the IKEA effect.

**Findings**

1. **The star criteria are invisible when they matter.** Stars need 60%, 80% and 90% of debris in the zone, no neighbour hit, and no more charges than par (L389–393). Neither build shows the thresholds or the par during planning (Design 2, Shot 2). The prototype mentions par only after the round, in small print ("3 charges · par 3", Shot 4). Goal-setting research is consistent: specific goals that people can see before acting improve performance, and hidden goals cannot guide behaviour.
2. **The neighbour rule punishes harder than anything rewards.** Any neighbour hit caps the result at one star, whatever the accuracy (L393). **Measured:** On Parkside, 807 of the 1,074 census plans that put at least 80% of the debris in the zone (75%) were capped at one star by a bakery hit. In 779 of those 807, the hit was a large piece touching the bakery more slowly than the speed the game requires of small pieces (0.08 against 0.35, L311). When penalties feel uncontrollable, people stop trying to avoid them. That is the core finding of learned-helplessness research. **Assumption:** a mild version of the same effect is what players report as "this game is unfair"; S1 can listen for it.
3. **Praise is not contingent on skill.** "CLEAN SHEAR" appears for any charge on the ground floor (L300). "CHAIN ×n" appears whenever two or more charges fire, and counts charges (L301), so it celebrates using *more* charges while par rewards using fewer. Praise that is not earned carries no information about the plan. **Assumption:** players soon learn to ignore it, and feedback that contradicts the goal does more harm than none.
4. **The score teaches the wrong lesson.** Score = zone share × 10,000 + 2,500 if no neighbour was hit + money left + a live tally (L394). The live tally adds 250 per charge fired (L302) and points for every large piece that lands, including pieces *outside* the zone (L531). Money left is added one dollar to one point, while "COLLATERAL $12,000" is shown but never deducted (L394, L402). A player cannot reason about this score, so it cannot shape behaviour.
5. **Retrying costs effort.** Retry reloads the site and clears every charge (L557, L225), so each attempt means re-placing the whole plan. In behavioural terms that is a response cost on exactly the behaviour you want, which is small changes and another try. Physics puzzle games live on that loop.
6. **The mastery display is thin.** Only the best stars and best score per site are kept (L395–396). There is no record of plans, no "1 charge fewer than last time", no replay of your best. Mastery-oriented players need to see improvement, not just a high-water mark.
7. **Near misses are honest only when outcomes are controllable.** In a skill game, "74% in the zone, one star" (Shot 4) is useful information. In a chance game, near misses keep people playing in the way slot machines do. Gambling research finds near misses recruit reward-related brain areas and increase the urge to continue. **Measured:** Re-running 2-star plans unchanged with new random numbers turned 35% of runs into 3 stars on Site 01 and 20% on Site 02. 16 of 20 and 14 of 20 of those plans reached 3 stars at least once. Until outcomes are repeatable, part of "one more try" here is a re-roll. That is the line between engagement and compulsion, and it runs through the physics code.
8. **The design's star gate forces a replay.** The map shows 14 of 36 stars, Site 08 needs 18, and the next site (07) can add at most 3 (Design 1). If those numbers are as drawn, players hit a wall right after a new site. Star gates can push mastery, but only if the requirement is shown on the lock and the replay is fun.
9. **The healthy habit is short and voluntary.** A 30-second round (brief) fits a micro-break. A daily building, the same for everyone with no penalty for missing a day, gives a cue without coercion and adds relatedness (comparison with friends). People also value what they made themselves more highly; a replay of *their* plan is the natural thing to share.

**Score: 3/5.** Good intrinsic core, muddled reinforcement, retention entirely unknown.

**Top 3 recommendations**
1. Make every reward informational: show the three star criteria with their thresholds and par before detonating, tick them off on results, and cut praise that is not earned.
2. Make retry cheap: "Try again" keeps the plan, with one tap to move or swap a single charge.
3. Write an ethics line now, before an economy exists: no loot boxes, no energy timers that stop play at the moment of motivation, no streak penalties. Make the daily challenge an invitation, not an obligation.

### 4.3 Visual perception scientist: can players see what they need to see?

**Summary.** The building pops out of the scene in both builds, and the art direction is strong. Three things work against the player. Colour meanings are overloaded, orange most of all. The stress view relies on hue alone, on thin lines, and disappears for colour-blind players in our simulations. The collapse is hard to follow because dust, flashes and text land on the exact spot where the cause happens. The isometric design adds depth ambiguity that the side-on prototype does not have.

**Concepts applied.** Figure-ground segregation; Gestalt grouping (proximity, similarity, common fate); pre-attentive "pop-out" and visual search; luminance versus colour contrast; colour-vision deficiency (CVD); depth cues (occlusion, shading, cast shadows, perspective); multiple-object tracking; change and inattentional blindness; legibility and visual angle.

**Findings**

1. **The figure is clear, until the collapse.** Light concrete on deep navy, with a lighter disc behind the site (L446), makes the building the figure at a glance (Shot 2, Design 2). During the collapse, the prototype keeps the whole planning HUD: goal chips, side rail, sequence bar, tool tray and Detonate (Shot 3). By the CSS, that is 315 px of an 844 px screen, about 37% (L27, L34, L43, L51), plus the side rail, all competing with the event. The design's stripped collapse HUD (Design 3) is the right answer.
2. **"One colour per meaning" is not yet true.** Orange marks the player's charges, the target zone, the Detonate button, the high-load end of the stress ramp, the selected tool, the results stars, the "+2,500" banner and the debris bar (Design 2–4, Shot 1–4). The onboarding card uses orange for two meanings in consecutive lines: "orange carries the load" and "the orange zone" (Shot 1). Pink-red (#FF2E63) marks both maximum stress (L243) and failure ("BAKERY HIT", L37, L313). Stars are yellow on the map and site list (Design 1, Shot 5) but orange on results (Design 4, Shot 4). The Cutter icon is cyan, the information colour; the Wrecking ball is yellow, the reward colour (Design 2). The neighbour to protect is drawn in orange and yellow, with teal only on a small badge (Design 2) and nowhere on the prototype's bakery (L433–439). A colour pops out pre-attentively only if it is unique to one meaning. Here the charge stops popping out the moment the stress view is on.
3. **Charges nearly vanish on hot columns.** **Measured:** a charge marker (#FF5B2E) on a maximum-stress column (#FF2E63) has a luminance contrast of 1.17:1. Their colour difference (CAM02-UCS ΔE) is 16 for typical vision, 12 for simulated deuteranopia and 3 for simulated tritanopia. The dark 1.5 px outline (L486) is what keeps the marker visible. Keep the outline, and add a white halo or keep the column neutral under a charge.
4. **The stress view does not read at a glance, and not at all for many colour-blind players.** In the prototype the colour depends only on floor height (L238), so it repeats what position already shows. In the design, stress is a hue tint on thin column edges (1–3 px at phone scale, from the image), and fine detail is carried mainly by brightness, not hue. The "LOAD 78%" tag has no leader line to its column (Design 2). **Measured (simulation):** under simulated deuteranopia and protanopia the ramp collapses to similar olive and beige tones in both builds, and the bakery's teal heart turns grey (figures below). On the lower floors of Parkside, where decisions are made, neighbouring floors differ by ΔE 5.7–8.9 in typical vision and 2.1–4.7 under simulated deuteranopia. Roughly 1 in 12 men and 1 in 200 women of Northern European descent have red-green colour-vision deficiency.

   ![Prototype stress view under simulated colour-vision deficiency](evidence/cvd-prototype-stress.png)
   ![Design plan screen under simulated colour-vision deficiency](evidence/cvd-design-plan.png)

5. **Text passes contrast but fails size.** **Measured:** all 14 text colour pairs in the prototype pass 4.5:1 (5.4–16.2:1). On a 390 px-wide phone, however, the "DROP ZONE" label renders at about 6 px and charge numbers at about 7 px. Both are far below the roughly 11-point minimum that platform guidelines recommend.
6. **2D is perceptually the easier view for the core judgement.** The question players ask is "which way will it fall, and how far?" In the side-on prototype, that motion happens in the picture plane, the easiest case to judge. The isometric design maps left and right on the ground to diagonals on screen. Parallel projection removes perspective size cues, and the back columns are hidden, so the design needs a camera-turn button. The design also has no cast shadows, which are among the strongest cues for where a falling object is above the ground. Add simple contact shadows to falling chunks.
7. **People can track only about four moving objects at once.** A collapse can have up to 240 pieces (L325) plus dust, sparks and chips. Early on, common fate groups the pieces into "the tower leans", which is readable. Once it shatters, nobody can follow individual pieces, so the aggregate "debris in zone" bar (Design 3) is the right summary. Dust is drawn over the structure at 80% opacity and grows (L494). Pop-ups are placed at the blast point (L300), so they cover the cut (Shot 3 shows "CLEAN SHEAR" and "KICK!" overlapping the bakery and the dust). A 60% full-screen flash (L507) washes out roughly the first quarter-second after each cut.
8. **Map labels group with the wrong sites.** On the zigzag route (Design 1), labels sit on the side opposite their diorama. "SIGNAL MAST ★★☆" is closer to Site 07's orange ring than to its own site, and "SITE 08 · 18★" is closer to Site 09's diorama. By proximity, the eye pairs them wrongly.
9. **Critical news changes off where the player is looking.** "BAKERY HIT" replaces a chip at the top of the screen (Shot 4, L312) while the player's eyes are on the building near the bottom. Change blindness and inattentional blindness are robust: people miss changes outside their attended region. Mark the hit in the scene, at the point of contact, and show it in the replay.

**Score: 4/5.** The visual identity is distinctive and already legible. The problems are semantic and readability problems, all fixable before art production scales.

**Top 3 recommendations**
1. Rebuild the colour system so each meaning has one colour, and give every colour-coded signal a second cue (brightness, shape, number). Use a stress ramp that survives colour-blindness simulation, and check every sprint.
2. Make the collapse followable: slow motion triggered by events, dust behind the structure, no text over the action, contact shadows, a marker where a neighbour is hit.
3. Set a minimum on-canvas text size, about 11 points, and fix the map's label grouping.

### 4.4 Senior game designer: loop, levels, tools and what makes it different

**Summary.** The hook is strong: precision demolition, where the skill is restraint rather than mayhem. The levels as built do not yet ask for planning. Our census of the plan space shows Site 01 can be cleared with three stars by chance about once in four tries. On Site 02 the damage rule, not reading the building, decides most good results: it caps 75% of the plans that land the debris well at one star. Site 03, the hardest, produced only 9 plans within par that earned two stars out of 6,752 we tried, and those plans kept two stars in only 1 of 90 re-runs with new random numbers. The levers that would create depth are missing or automated: timing, aim, load paths and structural features.

**Concepts applied.** Core and meta loops; meaningful choice; solution space and "aha" design; tool verbs; teaching through level design (introduce, develop, twist, conclude); scoring as a language; replayability through optimisation; difficulty curves; comparable-game analysis.

**Findings**

1. **The plan space is shallow on the evidence of the census.** **Measured.** We ran plans without any thought, either every possible plan of a given size or a random sample:

| Site (par) | Charges | Plans run | 3 stars | ≥1 star | Left standing | Neighbour hit |
|---|---|---|---|---|---|---|
| 01 Signal House (2) | 1 (all) | 30 | 10% | 23% | 77% | — |
| 01 Signal House (2) | 2 (all) | 840 | 23% | 69% | 30% | — |
| 02 Parkside Tower (3) | 1 (all) | 48 | 2% | 8% | 92% | 23% |
| 02 Parkside Tower (3) | 2 (all) | 2,208 | 3% | 44% | 56% | 68% |
| 02 Parkside Tower (3) | 3 (random sample) | 1,000 | 6% | 70% | 29% | 78% |
| 03 Twin Core (3) | 1 (all) | 56 | 0% | 0% | 100% | 36% |
| 03 Twin Core (3) | 2 (all) | 3,024 | 0% | 16% | 83% | 76% |
| 03 Twin Core (3) | 3 (random sample) | 1,000 | 0% | 41% | 57% | 93% |
| 03 Twin Core (3) | 3, all using only the two lowest floors | 2,688 | 0% | 82% | 17% | 81% |
| 03 Twin Core (3) | 4, all ground-floor columns (over par) | 384 | 0% | 100% | 0% | 96% |

A random 2-charge plan clears Site 01 with 3 stars almost one time in four, the shallow end of any curve. On Site 02, three stars are about 9 times rarer for 2-charge plans. The bakery rule is part of that: without it, 27% of 2-charge plans would earn two stars or more; with it, 6% do (4.2, finding 2). But even without the rule, only 5% of them put 90% of the debris in the zone. Site 03 is a wall in practice: only 9 of 6,752 plans within par earned two stars, each with 80.1–84.1% in the zone, against the 80% needed. Re-run with new random numbers, they kept two stars in 1 of 90 runs. Only 74 of the 6,752 put at least 80% of the debris in the zone, and all but 9 hit a neighbour. Even the textbook 'straight down' plan, cutting all four ground-floor columns (over par, in all 384 orders and tool mixes), left a median 72% in the zone, hit a neighbour in 96% of runs, and never earned two stars. Random plans are not human plans, so these figures describe how forgiving each site is, not how hard it will feel. But they show the difficulty curve is a cliff and is not set by the lessons.
2. **The levels do not enforce their lessons.** Site 01's lesson is "cut low on one side and it leans that way" (brief). Yet 111 of its 197 three-star plans (56%) cut no ground-floor column at all. 3 single-charge plans earn 3 stars under a par of 2, all on the first floor above the ground, never the ground floor itself. The tip text that states the lesson disappears at the first tap (L230, L266).
3. **The richest lever, timing, is fixed.** Charges fire in placement order 0.25 s apart (L522), and the only way to reorder is to delete and re-place. Real demolition crews steer a fall with the delays between charges. The design's timeline shows the third charge at 0.60 s rather than 0.50 s (Design 2), which hints at editable timing, but no control for it is drawn.
4. **The Kicker thinks for the player.** It pushes "toward the zone" automatically (L283, L292). The player never chooses a direction, so the tool removes a decision instead of adding one. On Twin Core the zone is centred on the building, so the code's direction is zero and the Kicker defaults to pushing right, toward the kiosk (L283: `Math.sign(0)`; L292: `dir || 1`). **Measured.** In the Twin Core census, Kicker-only plans hit the kiosk 245 times and the bakery 108; Charge-only plans hit the bakery 144 times and the kiosk 71. Let the player aim it.
5. **The design's tools have no verbs yet.** Cutter and Wrecking ball appear in the design (Design 2) with no behaviour described in the brief. Each tool should open a new *kind* of plan, not be a better charge. One proposal (**assumption**, to test):
   - Charge removes support.
   - Cutter weakens a member so it fails later, under load, like a hinge or delayed fuse.
   - Kicker pushes, in a direction the player sets.
   - Wrecking ball strikes from outside at a chosen height, to topple from the top.
6. **Two limits on the same choice.** The design limits charges by budget ($4,200) *and* by counts (Charge ×3, Cutter ×2, Ball ×1; Design 2). The results then say "3 of 6 charges used" (Design 4). Pick one constraint for planning (counts are clearer for authored puzzles), and use money or par only as the optimisation score.
7. **Scoring needs one language.** The current score mixes zone share, a fixed bonus, money and a live tally (L394). Three components that map to the three stars, each in one unit with its breakdown shown, would make "how do I score more?" answerable: precision as % in the zone, safety as damage, efficiency as charges against par.
8. **Comparable games, and the gap BREAKPOINT fills.**
   - *Angry Birds* shares physics collapses and star ratings, but its act is aiming a shot, not a plan.
   - *Poly Bridge* and *Bridge Constructor* share the plan, test, watch loop and a stress view; you build instead of subtract.
   - *Burnout's* Crash mode had planned destruction, scored damage and slow-motion replays.
   - *Teardown* has voxel destruction and preparing a level before executing a run.
   - *Blast Corps* demolished buildings, in an action game.
   - *Into the Breach* shows outcomes before you commit, so the puzzle is pure planning.
   - *Opus Magnum* shows each solution against histograms of everyone else's.
   - *Monument Valley* has the isometric diorama look and is a premium mobile puzzle.

   BREAKPOINT's difference is the inverse goal of most destruction games, precision and restraint, with a cute neighbour at stake: *subtractive engineering*. **Assumption:** none of these does exactly this on mobile; a market scan should confirm.
9. **The depth has to come from the buildings.** If the best plan is always "cut the ground floor on the zone side", the game is solved in three sites. Buildings need features that make the obvious cut fail. Examples: cores, transfer beams, setbacks, cantilevers, uneven loads, mixed materials, neighbours on the zone side, sloped ground, two buildings that interact.

**Score: 3/5.** Strong, ownable hook; depth unproven and, in the current sites, mostly absent.

**Top 3 recommendations**
1. Add the levers that make plans interesting: editable timing, tools the player aims, a load model that varies within a floor, and buildings with structural features.
2. Design levels with an automated solver like our census: every site should have a non-obvious best plan, several workable ones, and a par set from data.
3. Give the score one language: three components that map to three stars, shown before and after the round.

### 4.5 UX and human factors specialist: can people actually operate it with one thumb?

**Summary.** The design solves many of the right problems:
- It keeps the payoff clear of clutter.
- It protects against accidental firing.
- It shows level state on the map.
- It aims to predict the fall.

It has one catastrophic gap: the primary touch targets, the columns, are the smallest things on screen, and in the isometric view half of them are hidden. The prototype adds avoidable friction: retry erases the plan, a destructive reset sits beside undo, the pause button doesn't pause, and the results screen shows two different scores. The per-screen heuristic review is in section 5.

**Concepts applied.** Nielsen's ten usability heuristics and severity scale (0–4); Norman's slips, mistakes and mode errors; Fitts's law and touch-target guidelines (44 pt on iOS, 48 dp on Android, WCAG 2.2's 24 px minimum); thumb reach in one-handed use; Hick's law; working-memory load; progressive disclosure; forcing functions and recovery; WCAG flash and motion criteria.

**Findings**

1. **The core targets are too small.** **Measured** at 390 × 844: a tap picks the nearest column centre within 18 world units (L257). That gives a hit area about 33 px tall, set by the floor spacing (32.7 px), shrinking to 27 px on a 360 × 640 phone. The columns are drawn 8 px wide. The brief promises 44 px targets. In the isometric design the columns are thinner still, and the back ones are hidden (Design 2).
2. **Placement commits on touch-down with no preview** (L254). A slightly-off tap on a column that already holds a charge *removes* it (L260–261). A tap that hits nothing gives no feedback at all (L259). Best practice for small targets is to highlight on touch, show the target above the thumb, and commit on release.
3. **Hold-to-detonate is good error prevention, with one bypass.** A 0.6 s hold with a visible ring (L57, L514), disabled until a charge exists (L249), cancelled on release (L274). The keyboard path fires instantly without the hold (L275).
4. **Recovery is weak.**
   - Undo removes only the last charge (L554).
   - Reset is one tap away from undo, looks almost the same (two circular arrows, Shot 1–2) and asks for no confirmation. It also works during the collapse (L555).
   - Retry erases the plan (L557, L225).
   - The "pause" icon opens the site list and does not pause: the simulation keeps running behind the menu (L562–565, L512–547).
5. **The two scores contradict each other.** Shot 4 shows "SCORE 1,959" top left and "SCORE 10,636" on the results card. The first is the live tally (L535), the second the final score (L394, L406).
6. **Feedback timing.**
   - A placed charge appears at once with an 8 ms vibration (L264), and "NO BUDGET" pops at the column (L263). Good.
   - The hold ring fills over 0.6 s. Good, but silent.
   - Results slide in 0.5 s after the pieces settle (L409). Good.
   - The neighbour-hit news appears off where the player is looking (see 4.3).
   - The design shows "BAKERY SAFE" while the building is still falling (Design 3). It can be contradicted moments later.
7. **The camera offset breaks taps for a moment after Retry or Next.** Taps are mapped to the world without the camera's vertical offset (L253), but the drawing uses it (L450). When the results sheet closes, the scene eases back down over about half a second (L449). **Measured:** after a Parkside round at 390 × 844, we tapped where the ground-floor right column is drawn. Immediately after Retry the charge landed four floors up; after 0.2 s, two floors up; at 0.3–0.4 s, one floor up. Only from about 0.6 s did it land on the right column. A fast player who taps straight after Retry rigs the wrong column.
8. **Thumb reach.** Detonate and the tools sit at the bottom, where a right thumb rests (Shot 2: Detonate centre about 86–90% down the screen). The side rail with stress, undo, reset and sound spans 150–356 px from the top, the upper half of the screen, on every phone size we measured. Undo is a frequent action and should come down to the tray. Left-handed players have to reach across for Detonate, so offer a mirrored layout.
9. **Onboarding is a wall of text with a squashed button.** The first screen is a three-step text card (Shot 1). **Measured:** its START DEMOLITION button renders 24 px tall instead of the intended 54 px. The cause is that `.btn.p{flex:1}` (L78), meant for the results row, collapses the button's height inside the column-shaped card. The only in-game prompt ("Tap a column to rig a charge", L230) vanishes at the first tap (L266).
10. **Cognitive load is near the limit before the design's additions.** The play screen (Shot 2) carries two goal chips, the budget, four side buttons, the sequence bar, two tools, Detonate and 24 coloured columns. The design adds a third tool, camera turning, a load tag, an arc and a ring. Working memory holds about four chunks at once, so introduce these across sites, one at a time.
11. **Accessibility.**
    - Charges cannot be placed by keyboard or screen reader (brief).
    - The canvas has one static label (L100).
    - Reduced-motion settings only remove the results-sheet slide (L95). Flash, shake and slow motion stay.
    - **Measured:** Each charge flashes the whole screen with a 60% white overlay (L296, L507). With the 8 charges Twin Core's budget allows, we counted 4 flashes inside one second. That is above the three-per-second limit in WCAG 2.3.1, the success criterion that protects people with photosensitive epilepsy. Six charges on Parkside reached 3.

**Score: 3/5.** The design aims at the right problems; the core interaction and the iteration flow need redesign before anything else is built on them.

**Top 3 recommendations**
1. Redesign column selection to meet 44 pt in whatever view ships. Highlight on touch, show the target above the thumb, commit on release. Snap to columns, or pick on a floor plan.
2. Make iteration cheap and safe: retry keeps the plan, reset moves into the menu with a confirmation, pause really pauses, undo comes down to the tray.
3. Show one score with its breakdown, and the star criteria on screen before and after the round.

### 4.6 Experimental psychologist: what would count as evidence?

**Summary.** Every big claim about BREAKPOINT is currently a hypothesis. Nobody outside the team has played it, the screenshots come from a script, and the fun has not been measured. The good news is that the prototype is cheap to test and easy to instrument. Our first census of 6,182 runs took 16 minutes on four processor cores, so the main risks can be settled with small, well-designed studies before money goes into 3D. The studies are in section 8. Here I flag where the council's own claims rest on weak ground.

**Concepts applied.** Hypothesis-driven playtesting; within- versus between-subjects designs; counterbalancing; power and sample size; behavioural versus self-report measures, including the free-choice measure of intrinsic motivation; signal detection; formative versus summative usability testing; pre-registration; confounds such as novelty, order and selection.

**Findings: claims that need evidence before they steer decisions**

1. **"The collapse is satisfying"** is supported by nothing except the team's judgement and ours. It is the first thing to measure (S1).
2. **"Planning adds to the fun"** is the brief's own open question 1. Our census shows the current levels can be solved by chance. That is a fact about the levels, not about players. Humans do not plan at random, so the census measures how *forgiving* a site is, not how hard it feels.
3. **Neuroscience analogies are analogies.** Reward prediction error and the uncertainty-driven anticipation in 4.1 come from animal experiments with simple cues. They suggest designs; they do not predict effect sizes in a phone game. The slow-motion-and-intent finding comes from viewers judging legal video. Treat each as a hypothesis for S7.
4. **Intentional binding** is used in 4.1 as a marker of agency. Its interpretation is debated: it may partly reflect causal inference rather than a feeling of control. Use self-report and behaviour (accidental fires, cancels) alongside it.
5. **Colour-blindness results are simulations.** They use the widely used Machado-style model, via the open-source colorspacious library. Confirm with participants who have colour-vision deficiency (S3).
6. **Our physics measurements are from one browser engine** with a scripted clock and seeded random numbers. Real devices add frame-time jitter, and real players place charges in human patterns. The direction of the findings (chance matters, frame rate matters) is solid. Their size on phones needs a device test.
7. **"Five users find most usability problems"** is a rule of thumb for spotting problems in rounds. It is not a basis for measuring effects. Use small think-aloud rounds to find problems and powered studies to compare designs.
8. **Market and business claims** in this report are assumptions. None of us has sales data, and we did not invent any.

**Score: 3/5.** The potential is plausible but entirely unevidenced; the encouraging part is how cheaply it can be tested.

**Top 3 recommendations**
1. Run the fun-decomposition study (S1) before any 3D work. It answers whether the planning half pulls its weight.
2. Make reliability an automated acceptance test (S0): every 3-star plan must repeat its result across seeds and frame rates.
3. Pre-register pass and fail rules for each study, and prefer behaviour over ratings. What players choose to do next is more telling than what they say.
## 5. UX review

Severity uses Nielsen's scale: **1** cosmetic, **2** minor, **3** major, **4** catastrophic (fix before release). Sizes read off the design images assume they are exported at 2× a 390-point-wide phone (they are 780 px wide). That assumption makes them **estimates**.

### 5.1 Heuristic review of the four design screens

**Design 1: district map.** It works: the site state shows in the look (blueprint, standing, rubble), and the big "Survey site" button sits in thumb reach.

| Issue | Heuristic | Sev. | Fix |
|---|---|---|---|
| Labels sit nearer to other sites than to their own: "Signal Mast" sits under Site 07's orange ring, and "Site 08 · 18★" sits under Site 09 | Recognition (grouping by proximity) | 2 | Put each label beside or under its own diorama; connect with a short line |
| Star gate: 14★ held, Site 08 needs 18★, Site 07 gives at most 3, so a replay is forced and nothing says so | Visibility of status; error prevention | 3 | Show "4 more ★ needed" on the lock and suggest which site to replay, or set gates a first pass can reach |
| The job card lists floors, structure, budget and neighbours, but not the star thresholds or par | Recognition over recall | 2 | Add "≥90% in zone · spare 1 · par 3" to the card |
| Star ratings and site numbers are tiny (**estimate**: 6–8 pt) | Legibility; accessibility | 2 | 11 pt minimum; larger stars |
| Interaction unspecified: can finished or locked sites be tapped? Does the map scroll? | User control; consistency | 2 | Every node is a ≥44 pt target that opens its card; locked cards explain the gate |
| "NEW" uses the reward yellow | Consistency | 1 | Use white or the "next" orange |

**Design 2: plan the blast.** It works:
- goal chips under the title;
- numbered charges that match the sequence bar;
- a large hold-to-detonate button in thumb reach;
- tool cards well above 44 pt;
- a heart badge tying the bakery to its goal chip.

| Issue | Heuristic | Sev. | Fix |
|---|---|---|---|
| The columns, the main touch targets, are the thinnest things on screen (**estimate**: 3–6 pt wide), and the back columns are hidden | Fitts's law; error prevention | 4 | Pick columns on a floor-plan strip, or snap to the nearest column with a magnifier above the thumb; fade the front faces while planning |
| Turning the camera, tapping to place and dragging are not separated; placing on hidden faces is not designed | Consistency; user control | 3 | Turn the camera in 90° steps from the button only; no free drag while planning |
| "LOAD 78%" floats with no pointer to its column | Visibility of status | 2 | Leader line to the column; tap any column to see its load |
| The timeline shows 0.60 s for charge 3 but offers no way to edit timing | Visibility; consistency | 2 | Decide: drag markers on the timeline, or fixed steps |
| Budget ($4,200) and per-tool counts (×3, ×2, ×1) both limit the plan | Minimalist design | 2 | One constraint; show either cost or count on each card |
| Star thresholds and par are not visible while planning | Recognition | 2 | Chips carry the numbers: "≥90% in zone", "Spare the bakery", "Par 3" |
| Undo, a frequent action, sits in the upper rail | Efficiency | 2 | Move undo to the tray; keep stress and camera in the rail |
| Detonate is fixed bottom-right | Flexibility | 2 | Mirrored layout for left-handed players |
| An exact arc may promise more than the physics delivers | Error prevention; trust | 2 | Show a cone of likely outcomes; test none / cone / arc (section 6) |
| The bakery is drawn in the action and reward colours; teal appears only on its badge | Consistency | 2 | Neutral neighbour palette with a teal outline or glow |

**Design 3: collapse.** It works: the HUD is cut to essentials, the slow-motion tag is clear, and the live "debris in zone" bar summarises what nobody can track by eye.

| Issue | Heuristic | Sev. | Fix |
|---|---|---|---|
| Skip sits bottom-right, where Detonate was a moment earlier; a second press can skip the payoff | Error prevention | 3 | Show skip only after about 1 s, top-right, or only on repeat views |
| "BAKERY SAFE" appears while the building is still falling | Accurate system status | 2 | Live "clear so far" icon; confirm when the pieces settle |
| Large pop-ups ("+2,500 CLEAN SHEAR", "CHAIN ×3") sit over the building | Minimalist design | 2 | Smaller, near the score, one at a time, earned events only |
| The debris bar has no marks for the star thresholds | Visibility | 1 | Ticks at 60, 80 and 90% |

**Design 4: site cleared.** It works: the rubble stays in view above the panel, personal best is flagged, and "Next site" is an unmistakable primary action.

| Issue | Heuristic | Sev. | Fix |
|---|---|---|---|
| The three stars do not say which criterion each stands for | Help users recognise and recover from errors | 2 | Label the stars (zone, neighbour, par), each ticked or crossed |
| The headline number is time ("DOWN IN 4.2s"), which is not a scoring criterion in the brief | Match; minimalism | 2 | Lead with what scored ("94% in zone · bakery safe"), or make time count |
| Replay is an unlabelled circular arrow: retry, or watch the replay? | Recognition; consistency | 2 | Two labelled actions: "Watch replay" and "Edit plan" |
| "3 of 6 charges used": the 6 is not defined anywhere | Match | 1 | "3 charges · par 3" |
| No score breakdown; how "budget left" feeds the score is unexplained | Help and documentation | 2 | Show the three components |

### 5.2 How far the prototype falls short of the design

The prototype tests the *feel* of tap, hold and watch. It does not test the design's three big bets: the prediction aid, isometric readability and selection, and the map with progression.

| Element | Design | Prototype | Why the gap matters |
|---|---|---|---|
| Fall prediction | Arc and landing ring | None | The design's main answer to "is planning thinkable?" is untested |
| Stress information | Load tag, crack marks, tinted columns | Tint by floor only (L238) | Nothing to read within a floor, so no planning signal |
| View | Isometric diorama | Side-on with a slight 3D edge | The prototype tests the easy perceptual case, without occlusion or turning |
| Collapse HUD | Score, slow-mo tag, debris bar, skip | Full planning HUD stays, plus live score (Shot 3) | The payoff competes with a third of the screen |
| Results | Labelled metrics, replay icon | Same layout, adds par, shows two scores (Shot 4) | Mixed signals at the moment that shapes memory |
| Progression | District map, star gates | Site list in the "pause" menu, all open | Motivation over sessions untested |
| Tools | Charge, Cutter, Wrecking ball | Charge, Kicker (self-aiming) | Tool variety and verbs untested |
| Timing | Suggests editable delays | Fixed 0.25 s steps | The richest planning lever untested |
| Onboarding | Not designed | Text card shown once | First-session flow untested |

### 5.3 Which UX elements to build first

1. **Column selection that meets 44 pt**: highlight on touch, target shown above the thumb, commit on release. Build it in the 2D prototype now. Paper-test the isometric version (S4).
2. **Cheap, safe iteration**: retry keeps the plan; move or swap one charge; reset in the menu with a confirmation; a real pause.
3. **Visible criteria and one score**: goal chips with thresholds and par before the round, labelled stars and a score breakdown after.
4. **The design's collapse HUD** with a safe skip and a 3–5 s highlight replay at the end.
5. **The prediction aid as an experiment**, not a default: none, cone or arc (S2, S7).
6. **Stress view version 2**: brightness and shape as well as hue, and a leader line from the load tag.
7. **Then** camera turning, the district map with visible gates, and onboarding by doing.

## 6. Where the council disagrees

**D1. Should the game show where the building will fall?**
- *UX:* Yes, an exact arc and ring. It prevents errors and teaches cause and effect.
- *Neuroscientist:* Not exactly. An exact arc removes the surprise the reward depends on; show a cone, or let the player call the shot.
- *Game designer:* Make it a resource. A site survey costs budget or is earned, so prediction becomes part of the strategy.
- *How to settle:* three arms (none, cone, exact arc) in S2 and S7. Measure attempts to 3 stars, the error between the predicted and actual landing, enjoyment, and whether players choose to keep playing.

**D2. How true to engineering should it be?**
- *Game designer:* Invented, consistent rules ("toy engineering"): tunable and explainable.
- *Visual perception:* Whatever the structural rules, the *motion* must look right (gravity, mass, timing). People spot wrong motion instantly.
- *Neuroscientist:* Outcomes must agree with intuitive physics, or prediction errors feel unfair rather than instructive.
- *How to settle:* in S2 and S6, record how often outcomes contradict players' predictions and whether those contradictions are rated unfair.

**D3. 2D, 2.5D or full 3D?**
- *Visual perception:* 2D side-on makes the key judgement, which way and how far, easiest.
- *Game designer:* 3D adds a second fall axis, twisting, and neighbours on every side, so more puzzle space. The diorama is the brand.
- *UX:* 3D adds camera turning, hidden columns and gesture conflicts for one thumb.
- *Neuroscientist:* A 3D collapse is probably more rewarding to watch (**assumption**).
- *How to settle:* two thin technical spikes on one building, isometric rendering over planar physics (2.5D) and full 3D. Compare readability (S3), placement errors (S4), enjoyment (S1-lite), frame time on a reference phone, and engineering cost.

**D4. When should the blast fire?**
- *Neuroscientist:* Hold to arm, release to fire: a crisp voluntary act that strengthens the feeling of control.
- *UX:* At hold completion, as now. Release is how people cancel, so release-to-fire makes cancelling ambiguous and invites accidents.
- *How to settle:* A/B within S7. Measure accidental fires, cancels, self-rated control and satisfaction.

**D5. Show par from the start, or after the first clear?**
- *Behavioural:* From the start. Specific goals guide behaviour.
- *Game designer:* After the first clear. Solve it first for discovery, then optimise, as in golf.
- *How to settle:* A/B in S5 and S8. Measure the first-clear rate, voluntary replays chasing 3 stars, and enjoyment.

**D6. Celebrate everything, or only what was earned?**
- *Game designer:* Reacting to every event is part of the feel; "CLEAN SHEAR" is flavour.
- *Behavioural:* Only earned events. Unearned praise devalues all feedback.
- *Visual perception:* Text over the action hides the cause whatever it says.
- *How to settle:* within-subjects in S7 (none, earned only, current). Measure whether players can explain why they got their stars, and enjoyment.

**D7. Which business model?**
- *Behavioural:* Premium, or a free trial plus a one-time unlock. It fits a mastery game best and carries the least compulsion risk.
- *Game designer:* Free with level packs, plus a long tail from a sandbox and editor. Ads only if opt-in.
- *Experimental:* None of us has market data. Run fake-door and price tests before choosing (section 11).

## 7. Answers to the brief's open questions

**0. Does the UX design solve the right problems? What first?** Mostly yes. It targets prediction, readability, protecting the payoff and legible progression. It misses three things: the core touch target (thin, partly hidden columns), colour meanings, and showing the star criteria before play. Build first: column selection that meets 44 pt, plan-keeping retry, visible criteria with one score, and the collapse HUD with a safe skip. Then test the prediction aid (section 5.3).

**1. Does planning give enough to think about, or is the collapse doing the work?** In the current build, the collapse does most of the work. The stress view carries no information within a floor (L238). The Kicker aims itself (L283, L292). Timing is fixed (L522). Our census shows that Site 01 gives 3 stars to 23% of random 2-charge plans, most of which ignore its lesson. On Site 02, 75% of plans that land the debris well are capped by the bakery rule, and on Site 03 only 9 of 6,752 plans within par earned two stars, each only just, and kept them in only 1 of 90 re-runs with new random numbers. Planning can carry weight if you add the levers in 4.4 and make outcomes repeatable. Study S1 tells you whether it does for real players.

**2. How true to real engineering?** An invented but consistent rule set that agrees with intuitive physics, with motion tuned to look plausible. Not real structural analysis: it would be costly on phones (**assumption**) and does not by itself make better puzzles. Not pure spectacle: that removes the planning game. Repeatability matters more than realism. Keep pure spectacle for a sandbox mode.

**3. Stay 2D, or move to 2.5D or 3D?** The council recommends spiking **2.5D**: isometric 3D rendering over physics that stays in one vertical plane per building. It keeps the design's look and the readable fall direction, and avoids most of the cost of 3D physics and fracture. Full 3D stays a later experiment. We cannot price these without engineering estimates (section 11). The cost drivers are physics bodies and fracture on mobile, art per building, camera and selection UX, and deterministic replays.

**4. Which version has the best chance?** The council leans toward a premium-quality puzzle core with a free entry: first district free, one unlock. A creative sandbox and editor follow later. An ad-heavy "satisfying" game would fight the planning tempo and the premium look. That is an **assumption** without market data; see D7 and section 11.

**5. What content can grow without hand-building every level?**
- Generated buildings from a grammar of structural modules (bays, cores, transfer beams, setbacks), each checked by an automated solver like our census so it is solvable, non-trivial and has a data-set par.
- Materials as rule modifiers: steel bends, brick crumbles, timber snaps.
- Wind as a directional force.
- Chain reactions between buildings.
- A daily seeded building.
- An editor whose levels must pass the solver before they publish.
- Shareable replays.

Our harness shows the solver step is practical: 13,065 runs took about 34 minutes on four processor cores of one machine.

**6. What has to be proven next, and what is the smallest test?** Three things, in this order:
1. **Same plan, same result:** an engineering fix plus the S0 acceptance test. Days, not weeks (**estimate**).
2. **Planning adds to the fun:** S1 with 24–36 players on the fixed 2D prototype and 6–8 new sites that use timing and aim.
3. **Columns can be picked reliably with one thumb:** S4 on three phone sizes.

## 8. Research and playtest plan

Proposed by the experimental psychologist with the other five. All pass marks are the council's **proposed targets**, not benchmarks. Sample sizes use standard power formulas (α = .05 two-sided, power .80).

| # | Study | Question | Method | Participants | Key measures | Pass rule (proposed) |
|---|---|---|---|---|---|---|
| S0 | Reliability acceptance (automated) | Does a plan give the same result every time? | Re-run every 3-star plan across random seeds and 30/60/120 fps, as in our census | Bot | Share of re-runs that keep the star count | ≥99% for every authored par plan |
| S1 | Fun decomposition | Does planning add to the fun, or is it the collapse? | Within-subjects, three modes: full game; watch-only (pre-made plans); plan-only (instant result, no animation). Latin-square order | 34 for a medium effect (dz = 0.5); target mobile puzzle players | Enjoyment scale (e.g. the IMI interest/enjoyment items); free-choice play at the end; think-aloud notes | Full game beats watch-only by ≥0.5 SD and is chosen in ≥60% of free-choice rounds |
| S2 | Learnability and attribution | Do players get better from outcomes, and does determinism help? | Between-subjects: current physics vs deterministic, ± prediction aid (cone) as a second factor | 29 per group for d = 0.75 | Attempts to 3 stars on new sites; landing-prediction error; "I understood why it fell" (1–7) | Deterministic arm needs ≥25% fewer attempts; attribution ≥1 point higher |
| S3 | Stress-view and prediction readability | Can players read load and direction at a glance, including colour-blind players? | Rapid judgements on static plan screens (2 s): "which column carries most?", "which way will it fall?"; 3–4 overlay variants | 24 plus ≥8 with red-green CVD; about 40 trials per variant | Accuracy, response time, confidence | ≥80% accuracy at 2 s; CVD within 5 points of others |
| S4 | One-thumb placement | Can people place, remove and reorder charges without mistakes? | Task-based test on small, medium and large phones, one-handed, both hands' users | 8–12 per round, 2–3 rounds (formative), then a 150+ placement check | Wrong-column rate, accidental removals, time per placement, accidental detonations or skips | 0 accidental detonations or skips; wrong-column rate ≤2% (0 errors in 150 placements bounds it near 2%) |
| S5 | First session | Do new players get the goal and rules without text walls? | Think-aloud (8–12), then an unmoderated funnel test (100+) | New players | Time to first detonation, Site 01 completion without help, a three-question rules quiz after Site 03, drop-off points | ≥90% clear Site 01 unaided; ≥80% can state all three star rules |
| S6 | Fairness of the damage rule | Does the game's "neighbour hit" match what people see? | Rate 40 recorded collapses: "was the bakery damaged?" (yes/no + confidence); signal-detection analysis | 30–50 online raters | Agreement between the game rule and majority judgement; false alarms | ≥90% agreement; false alarms ≤5% |
| S7 | Anticipation, agency and juice | Which hold, slow-motion and pop-up variants feel best without more errors? | Within-subjects A/B blocks: hold-complete vs arm-and-release; clock vs event slow-mo; pop-ups none, earned, current | 34 (dz = 0.5); optional skin conductance in a lab subset | Satisfaction, "I made that happen" (1–7), accidental fires, ability to explain the stars, replay choice | ≥0.3 SD better satisfaction with no rise in errors |
| S8 | Retention and motivation (soft launch) | Which loop and meta features keep people playing healthily? | Live A/B tests: visible vs revealed par, daily building on/off, replay sharing | Thousands per arm: about 1,500 per arm to detect 40% → 45%, 1,100 for 20% → 25% (illustrative baselines) | D1, D7 and D30 return; sessions; voluntary replays; shares; churn survey | Thresholds set before launch from benchmarks the team trusts |

Likely confounds to design out:
- novelty, and the order of exposure (counterbalance);
- plan quality in watch-only mode (use median human plans);
- unequal difficulty between arms (equate with the census);
- phone size and grip;
- recruiting only people who already like physics puzzlers;
- in soft launch, acquisition mix and seasonality.

Pre-register every hypothesis and pass rule. In live A/B tests, don't stop when a result looks good unless you use a sequential-testing method.

## 9. Development plan

**Estimates** of duration are the council's judgement for a small team and should be replaced by the team's own.

### Phase 0: prove the fun (about 4–6 weeks, estimate)
- **Goals:** show that plans cause outcomes, that planning adds to the fun, and that columns can be picked with one thumb.
- **Features**, all in the 2D prototype:
  - fixed-step physics on simulated time, with no gameplay randomness (or a seeded generator);
  - editable charge timing;
  - an aimed Kicker;
  - plan-keeping retry;
  - visible star criteria and one score with its breakdown;
  - the design's collapse HUD, with a safe skip and a highlight replay;
  - event-triggered slow motion;
  - a damage rule that ignores dust-sized pieces;
  - telemetry for every plan and result.
- **UX and visual deliverables:** column selection that meets 44 pt; colour roles fixed (one meaning per colour, with redundant cues); stress view version 2 in 2D.
- **Content:** 8–10 sites, each solver-checked for a non-obvious best plan.
- **Gating studies:** S0, S1, S4 (formative), S2-lite.
- **Go / no-go:** S0 ≥99% repeatability; S1 pass rule met; S4 with no accidental detonations and ≤2% wrong-column taps. If S1 fails, rethink the planning half before spending on 3D, or pivot to a pure "satisfying" sandbox.

### Phase 1: vertical slice
- **Goals:** prove the look, performance and first-session flow at shippable quality on a reference mid-range phone.
- **Features:**
  - 2.5D isometric rendering, or 3D if the D3 spike says so;
  - the district map with visible gates;
  - plan screen with stress view version 2 and the winning prediction variant;
  - collapse HUD and replay;
  - results with labelled stars;
  - Charge, Cutter and aimed Kicker; Wrecking ball if it has a distinct verb;
  - audio and haptics pass;
  - accessibility basics: reduced motion, a colour-safe mode, mirrored layout.
- **UX and visual deliverables:** all four design screens built; onboarding by doing; a style guide for building kits.
- **Content:** one district of 10–12 sites from a modular building kit.
- **Gating studies:** S3, S5, S6, S7.
- **Go / no-go:**
  - 60 fps (or a steady target the team sets) on the reference phone;
  - S5 pass rules;
  - an S1 re-run on the slice still beats watch-only;
  - art cost per site within the budget the team sets.

### Phase 2: soft launch
- **Goals:** learn retention and monetisation in a limited market.
- **Features:**
  - 3 districts;
  - the business model chosen via D7 and section 11;
  - a daily building;
  - replay export and sharing;
  - cloud save;
  - analytics;
  - live A/B framework.
- **UX and visual deliverables:** store listing, replay-led creative, settings, the full accessibility pass.
- **Content:** 30–40 sites, part generated and solver-checked.
- **Gating studies:** S8 plus continuous S0 on all content.
- **Go / no-go:** D1, D7 and D30 return, crash-free sessions, store rating and share rate against thresholds set *before* launch from benchmarks the team sources (the council has none to give).

### Phase 3: scale-up
- **Goals:** sustainable content and community.
- **Features:**
  - the building generator at scale;
  - materials;
  - weather;
  - chain-reaction sites;
  - a level editor with solver-verified publishing;
  - asynchronous challenges;
  - seasonal districts.
- **UX and visual deliverables:** editor UX, sharing surfaces, community moderation tools.
- **Content:** a stream of new sites, mostly generated and curated.
- **Gating studies:** ongoing A/B tests and community research.
- **Go / no-go:** cohort retention holds across districts, content cost per site falls, and player-made levels pass the solver and get played.

## 10. Growth ideas

Impact and effort are the council's judgement: **H** high, **M** medium, **L** low.

| # | Idea | Impact | Effort | Backed by |
|---|---|---|---|---|
| 1 | Editable charge timing (a delay sequencer) | H | L–M | Game designer |
| 2 | Shareable replays: auto-cut 6–10 s of the decisive moment with the result overlaid | H | M | Neuroscientist, Behavioural |
| 3 | Generated buildings from a structural grammar, checked by the solver | H | H | Game designer, Experimental |
| 4 | Daily building, the same for everyone; one scored attempt, free practice, no streak penalty | H | M | Behavioural |
| 5 | Solution histograms: your charges, accuracy and cost against all players (as in *Opus Magnum*) | M–H | M | Behavioural |
| 6 | "Call your shot": place a predicted landing pin, with a bonus for accuracy | M | L | Neuroscientist |
| 7 | Materials (steel bends, brick crumbles, timber snaps, glass shatters), each with distinct, readable behaviour | H | H | Game designer, Visual perception |
| 8 | Chain reactions: multi-building sites where one collapse is the tool for the next | H | M–H | Game designer |
| 9 | Wind as a visible, directional force; rain for slippery debris | M | M | Game designer |
| 10 | Level editor with solver-verified publishing | H | H | Game designer, Experimental |
| 11 | Sandbox: free demolition with no score, as pure spectacle and a relief valve | M | L–M | Neuroscientist |
| 12 | A city that changes: new buildings rise where you cleared, so progress shows on the map | M | M | Behavioural |
| 13 | Asynchronous challenges: send a friend your building with your par to beat | M | M | Behavioural |
| 14 | Accessibility as reach: colour-safe palettes, reduced motion, mirrored layout, assisted placement | M | L–M | UX, Visual perception |
| 15 | X-ray site survey as a paid-with-budget tool that reveals load paths | M | L | Game designer |

## 11. Questions this council can't answer

| Area | Question | What we'd need to find out |
|---|---|---|
| Engineering | Which engine and physics setup gives repeatable results on all target phones, in 2.5D or 3D, with hundreds to thousands of pieces? | Two-week spikes on two or three engines; a determinism test across devices; frame-time and thermal profiles on a low-end Android and a mid-range iPhone |
| Engineering | Fracture: pre-broken meshes, runtime fracture, or rigid modules? | A fracture spike measuring visual quality, memory and frame time |
| Engineering | Replays: record inputs and re-simulate (needs determinism), or record piece positions (needs storage)? | Prototype both on one site; measure file size and fidelity |
| Engineering | Native engine, or keep a web build? | The team's skills, store requirements, performance of the spikes |
| Art production | What does one building kit cost, and how many kits make generated sites feel varied? | Build one modular kit, track hours, generate 50 buildings and run a variety rating test |
| Art production | Can dust and debris effects stay this rich on low-end phones? | An effects stress test inside the performance spike |
| Art production | Does the night diorama stay distinct across 100+ sites? | A style-guide test with 3 districts' moods |
| Business | Who is the player, and will they pay up front? | Audience survey; fake-door store page; price test |
| Business | What does a player cost to acquire in this genre, and do collapse replays lower it? | Ad creative tests with replay clips before full production |
| Business | Premium, free with packs, subscription platforms: which channels are realistic? | Market data from a provider; conversations with platform holders |
| Business | Team size and cost for Phases 1–3 | A production plan built from the spikes' findings |
| Legal | Any risk in demolition themes, real-looking landmarks or neighbour businesses? | A short legal review before choosing site themes |

## 12. Decisions we need to make now

1. **Repeatability is a hard requirement.** Approve the physics-clock and randomness fix this week, and adopt S0 as a gate on all content.
2. **What Phase 0 is for.** Commit Phase 0 to proving planning depth in 2D before any 3D production. Set the S1 pass rule now.
3. **Run the 2.5D versus 3D spike.** Decide to run it in parallel with Phase 0, with a decision date at the end of it.
4. **One constraint.** Choose tool counts *or* budget for planning, and decide whether par is shown from the start (or A/B it, per D5).
5. **Tool verbs.** Approve a verb per tool, decide which tools the slice includes, and confirm the player aims the Kicker.
6. **Timing.** Decide that charge timing is editable. The design already hints at it.
7. **Realism stance.** Adopt invented, consistent rules that agree with intuitive physics (section 7, Q2).
8. **Colour roles.** Freeze one meaning per colour, with redundant cues, before more art is produced.
9. **Ethics line.** No loot boxes, energy timers or streak penalties. Write it down before an economy is designed.
10. **Research budget.** Recruit 34–40 players for S1 and S4 in Phase 0, including left-handed and colour-blind participants.

## Appendix: how we ran the prototype

- **Harness.** We made an instrumented copy of `index.html`. The game logic is unchanged; the copy only adds logging of each charge, each neighbour hit and each final result, plus a read-only window on internal state, and loads matter.js 0.19.0 from npm instead of cdnjs.
- **Control.** An init script replaced `Math.random` with a seeded generator, and replaced the browser's frame clock with one we stepped at a chosen frame rate. Each run started from a fresh page.
- **Actions.** Charges were placed by sending taps to each column's on-screen position through the game's own tap handler. Every placement was checked against the intended column. Detonate was pressed through its hold handler. Drawing and sound were switched off. Neither changes the simulation, but both use random numbers (screen shake, sound variation), so with them off a given seed gives a different individual run than it would on screen. The odds are unchanged, because the game itself uses unseeded random numbers.
- **Determinism check.** Identical seed and frame rate gave identical results.
- **Runs.** 13,065 runs in total:
  - a census of every 1- and 2-charge plan on all three sites, plus random samples of 3-charge plans on Parkside Tower and Twin Core;
  - on Twin Core, every 3-charge plan that uses only the two lowest floors, and every order and tool mix of the four ground-floor columns;
  - re-runs with 10 other seeds of 3-star and 2-star plans on Signal House and Parkside Tower, and of every Twin Core plan within par that earned two stars;
  - 30 and 120 fps re-runs;
  - maximum-charge runs to measure the flash rate.
- **Colour.** Contrast ratios use the WCAG formula on the exact CSS colours. Colour differences use CAM02-UCS. Colour-vision simulations use the Machado-style model in the colorspacious library at full severity.
- **Sizes.** On-screen sizes come from Chromium layout at 360×640, 375×667, 390×844 and 430×932.
- **Limits.** One browser engine; scripted plans, not human ones; no real phones. The scripts and raw results are in `breakpoint-prototype/council-review/` on this branch.
