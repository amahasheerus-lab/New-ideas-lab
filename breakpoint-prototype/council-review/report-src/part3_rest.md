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

**1. Does planning give enough to think about, or is the collapse doing the work?** In the current build, the collapse does most of the work. The stress view carries no information within a floor (L238). The Kicker aims itself (L283, L292). Timing is fixed (L522). Our census shows ⟦Q1⟧. Planning can carry weight if you add the levers in 4.4 and make outcomes repeatable. Study S1 tells you whether it does for real players.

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

Our harness shows the solver step is practical: ⟦RUNS⟧ runs took ⟦RUNTIME⟧ on four processor cores of one machine.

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
- **Runs.** ⟦RUNS⟧ runs in total:
  - a census of every 1- and 2-charge plan on all three sites, plus random samples of 3-charge plans on Parkside Tower and Twin Core;
  - on Twin Core, every 3-charge plan that uses only the two lowest floors, and every order and tool mix of the four ground-floor columns;
  - re-runs with 10 other seeds of 3-star and 2-star plans on Signal House and Parkside Tower, and of every Twin Core plan within par that earned two stars;
  - 30 and 120 fps re-runs;
  - maximum-charge runs to measure the flash rate.
- **Colour.** Contrast ratios use the WCAG formula on the exact CSS colours. Colour differences use CAM02-UCS. Colour-vision simulations use the Machado-style model in the colorspacious library at full severity.
- **Sizes.** On-screen sizes come from Chromium layout at 360×640, 375×667, 390×844 and 430×932.
- **Limits.** One browser engine; scripted plans, not human ones; no real phones. The scripts and raw results are in `breakpoint-prototype/council-review/` on this branch.
