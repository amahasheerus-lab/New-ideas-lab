## 4. Each expert's findings

Each expert worked from the same materials and our measurements, independently, before the council compared notes (section 6).

### 4.1 Cognitive neuroscientist: is it satisfying at the level of the brain?

**Summary.** BREAKPOINT is, underneath, a prediction test: imagine the fall, commit, watch the world answer. That is a strong recipe for reward, because the brain's learning signal is the gap between what it expected and what happened. The recipe needs three things the current build only half supplies: a clear prediction to test, an outcome caused by the plan rather than by chance, and an error the player can see. The spectacle half (hold, boom, slow motion, crunch) is already well tuned for arousal. Its timing is fixed to the first charge, so the slow motion is often over before the moment that decides the outcome.

**Concepts applied.** Reward prediction error; anticipatory signalling under uncertainty; incentive salience ("wanting" versus "liking"); sense of agency and intentional binding; attentional capture and competition between salient events; multisensory integration; the peak-end rule; curiosity as an information gap.

**Findings**

1. **The plan-to-outcome signal is diluted by chance.** Dopamine neurons in the midbrain fire when an outcome is better than expected and dip when it is worse. Animal work from the 1990s on showed this, and it is the best-established account of how reward teaches. A planning game exploits it only if the error is *about the plan*. In the prototype each blast throws four fragments with random speeds (L285–286), split pieces get random speeds and spin (L332–333), and the physics advances a fixed amount per drawn frame rather than per second (L520–521). **Measured:** ⟦REL3⟧ When the same action sometimes wins and sometimes loses for reasons the player cannot see, the error signal becomes noise: it still arouses, but it stops teaching.
2. **There is no moment of prediction.** The prototype never asks the player what they expect: no arc, no landing ring (brief, design-versus-prototype table). Without an explicit expectation the outcome can only be "nice" or "bad", not "I was right". The design's dotted arc and landing ring (Design 2) fix this, but an exact arc removes the surprise the reward depends on. In monkey studies, some dopamine neurons ramp up during the wait before an uncertain reward, most strongly when the odds are near even. That is an analogy for games, not proof (see 4.6), but it argues for showing a *range* of likely outcomes rather than a single exact path.
3. **The anticipation arc is short and only visual.** The hold lasts 0.6 s with a filling white ring (L57, L514); the first charge fires on the same frame the ring completes (L514, L522). No rising sound or haptic accompanies the hold. Anticipation is a large part of reward, so this is the cheapest place to add intensity: a rising tone and haptic ticks while holding, a short silent beat once armed, audible clicks that match the sequence timeline.
4. **Slow motion is spent on the cut, not the decision.** Slow motion starts at the first charge and lasts 1.7 s of real time at 0.33× speed, then ramps back over 0.6 s (L299, L517). That covers roughly the first half-second of simulated time. **Measured:** ⟦HITTIME⟧ So the moments that decide the stars, like the tip toward or away from the neighbour and the first big impact, mostly play at full speed. Slow motion helps memory and the sense of "I did that": people remember frightening events as lasting longer, and a study of legal video found that viewers judge actions shown in slow motion as more deliberate. It should be triggered by events (tilt past a threshold, a near miss to a neighbour, the first big impact), not by the clock.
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
2. **The neighbour rule punishes harder than anything rewards.** Any neighbour hit caps the result at one star, whatever the accuracy (L393). **Measured:** ⟦BAKERY⟧ When penalties feel uncontrollable, people stop trying to avoid them. That is the core finding of learned-helplessness research. **Assumption:** a mild version of the same effect is what players report as "this game is unfair"; S1 can listen for it.
3. **Praise is not contingent on skill.** "CLEAN SHEAR" appears for any charge on the ground floor (L300). "CHAIN ×n" appears whenever two or more charges fire, and counts charges (L301), so it celebrates using *more* charges while par rewards using fewer. Praise that is not earned carries no information about the plan. **Assumption:** players soon learn to ignore it, and feedback that contradicts the goal does more harm than none.
4. **The score teaches the wrong lesson.** Score = zone share × 10,000 + 2,500 if no neighbour was hit + money left + a live tally (L394). The live tally adds 250 per charge fired (L302) and points for every large piece that lands, including pieces *outside* the zone (L531). Money left is added one dollar to one point, while "COLLATERAL $12,000" is shown but never deducted (L394, L402). A player cannot reason about this score, so it cannot shape behaviour.
5. **Retrying costs effort.** Retry reloads the site and clears every charge (L557, L225), so each attempt means re-placing the whole plan. In behavioural terms that is a response cost on exactly the behaviour you want, which is small changes and another try. Physics puzzle games live on that loop.
6. **The mastery display is thin.** Only the best stars and best score per site are kept (L395–396). There is no record of plans, no "1 charge fewer than last time", no replay of your best. Mastery-oriented players need to see improvement, not just a high-water mark.
7. **Near misses are honest only when outcomes are controllable.** In a skill game, "74% in the zone, one star" (Shot 4) is useful information. In a chance game, near misses keep people playing in the way slot machines do. Gambling research finds near misses recruit reward-related brain areas and increase the urge to continue. **Measured:** ⟦NEARMISS⟧ Until outcomes are repeatable, part of "one more try" here is a re-roll. That is the line between engagement and compulsion, and it runs through the physics code.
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

**Summary.** The hook is strong: precision demolition, where the skill is restraint rather than mayhem. The levels as built do not yet ask for planning. Our census of the plan space shows Site 01 can be cleared with three stars by chance about once in four tries. On Site 02 the damage rule, not reading the building, decides most good results: it caps ⟦F2N⟧ of the plans that land the debris well at one star. ⟦SITE3SUMMARY⟧ The levers that would create depth are missing or automated: timing, aim, load paths and structural features.

**Concepts applied.** Core and meta loops; meaningful choice; solution space and "aha" design; tool verbs; teaching through level design (introduce, develop, twist, conclude); scoring as a language; replayability through optimisation; difficulty curves; comparable-game analysis.

**Findings**

1. **The plan space is shallow on the evidence of the census.** ⟦CENSUS⟧
2. **The levels do not enforce their lessons.** Site 01's lesson is "cut low on one side and it leans that way" (brief). Yet ⟦LESSON1⟧ The tip text that states the lesson disappears at the first tap (L230, L266).
3. **The richest lever, timing, is fixed.** Charges fire in placement order 0.25 s apart (L522), and the only way to reorder is to delete and re-place. Real demolition crews steer a fall with the delays between charges. The design's timeline shows the third charge at 0.60 s rather than 0.50 s (Design 2), which hints at editable timing, but no control for it is drawn.
4. **The Kicker thinks for the player.** It pushes "toward the zone" automatically (L283, L292). The player never chooses a direction, so the tool removes a decision instead of adding one. On Twin Core the zone is centred on the building, so the code's direction is zero and the Kicker defaults to pushing right, toward the kiosk (L283: `Math.sign(0)`; L292: `dir || 1`). ⟦KICKER⟧ Let the player aim it.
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
7. **The camera offset breaks taps for a moment after Retry or Next.** Taps are mapped to the world without the camera's vertical offset (L253), but the drawing uses it (L450). When the results sheet closes, the scene eases back down over about half a second (L449). **Measured:** ⟦CAMY⟧
8. **Thumb reach.** Detonate and the tools sit at the bottom, where a right thumb rests (Shot 2: Detonate centre about 86–90% down the screen). The side rail with stress, undo, reset and sound spans 150–356 px from the top, the upper half of the screen, on every phone size we measured. Undo is a frequent action and should come down to the tray. Left-handed players have to reach across for Detonate, so offer a mirrored layout.
9. **Onboarding is a wall of text with a squashed button.** The first screen is a three-step text card (Shot 1). **Measured:** its START DEMOLITION button renders 24 px tall instead of the intended 54 px. The cause is that `.btn.p{flex:1}` (L78), meant for the results row, collapses the button's height inside the column-shaped card. The only in-game prompt ("Tap a column to rig a charge", L230) vanishes at the first tap (L266).
10. **Cognitive load is near the limit before the design's additions.** The play screen (Shot 2) carries two goal chips, the budget, four side buttons, the sequence bar, two tools, Detonate and 24 coloured columns. The design adds a third tool, camera turning, a load tag, an arc and a ring. Working memory holds about four chunks at once, so introduce these across sites, one at a time.
11. **Accessibility.**
    - Charges cannot be placed by keyboard or screen reader (brief).
    - The canvas has one static label (L100).
    - Reduced-motion settings only remove the results-sheet slide (L95). Flash, shake and slow motion stay.
    - **Measured:** ⟦FLASH⟧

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
