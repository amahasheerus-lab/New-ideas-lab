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
- ⟦RUNS⟧ automated runs of the prototype: a census of possible plans on all three sites, re-runs with new random numbers and at other frame rates, and flash timing;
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
2. **The thinking half is not a game yet.** ⟦REASON2⟧
3. **The same plan does not give the same result.** ⟦REASON3⟧ A planning game depends on "my plan caused this".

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
- **A short, cheap loop.** **Measured:** ⟦WATCHFULL⟧ Retry is one tap.
- **Built to be tested.** One file, easy to instrument. Our ⟦RUNS⟧ runs took ⟦RUNTIME⟧ on four processor cores, so automated balancing of every site is practical.
- **Sensible teaching intent.** One idea per site (brief) with a tip for each (L172–174).
- **Stakes you can care about.** A small bakery with an awning and a heart badge (Design 2) gives the player something to protect. **Assumption:** that this raises emotional stakes; S1 and S7 can check.

## 3. What is missing or risky, most severe first

| # | Severity | Issue | Evidence |
|---|---|---|---|
| 1 | Critical | **Planning depth is not shown.** The stress colour encodes floor height only, the Kicker aims itself, timing is fixed, and the current sites can be cleared by chance or barely at all. *(Brief known limit: the stress view is a rough guess.)* | L238, L283, L292, L522. **Measured:** ⟦R1⟧ |
| 2 | Critical | **The same plan gives different results.** Blasts and splits draw random numbers; the physics advances per drawn frame, so phones with faster or slower screens play out differently. | L285–286, L332–333, L520–521. **Measured:** ⟦R2⟧ |
| 3 | Critical | **No human evidence yet.** No playtests, no sessions on a real phone, no performance profiling. *(Brief known limit.)* | Brief |
| 4 | High | **The neighbour-damage rule caps good drops.** The bakery stands 21.5 world units from an 8-storey tower 288 units tall, and large pieces count as a hit at a speed of 0.08 against 0.35 for small ones. *(Brief known limit.)* | L173, L213, L311. **Measured:** ⟦R4⟧ |
| 5 | High | **The isometric 3D design multiplies the selection and readability problems,** with hidden columns and ambiguous fall direction, at an unknown performance cost. The 2D prototype already caps pieces at 240. | Design 2, L325 |
| 6 | High | **Core touch targets are below the design's own 44 px rule.** | **Measured:** column hit area about 33 px tall at 390 × 844, 27 px at 360 × 640; START DEMOLITION renders 24 px tall (L78 `flex:1` in a column layout) |
| 7 | High | **Retry erases the plan,** so every attempt starts from zero. | L557 → L225 |
| 8 | High | **Colour meanings are overloaded,** and the stress view fades for colour-blind players. | Section 4.3; **Measured (simulation)** |
| 9 | High | **The score can't be explained.** Two "SCORE" numbers on one screen, money added to points, $12,000 collateral shown but never deducted, and "CHAIN" praises extra charges. | Shot 4; L394, L402, L301 |
| 10 | Medium | **Many plans produce no collapse at all.** Without the collapse there is no payoff, and the failure is dull rather than instructive. *(Brief known limit: the physics is simplified.)* | **Measured:** ⟦R10⟧ |
| 11 | Medium | **"Pause" does not pause.** It opens the site list while the simulation keeps running. | L103, L562–565, L512–547 |
| 12 | Medium | **Reset sits next to Undo with a near-identical icon,** no confirmation, and works mid-collapse. | Shot 1–2, L110–111, L555 |
| 13 | Medium | **In the design, Skip sits where Detonate was,** and "BAKERY SAFE" shows before the pieces settle. | Design 2 vs Design 3 |
| 14 | Medium | **Full-screen flashes can exceed three per second.** | L296, L507. **Measured:** ⟦R14⟧ |
| 15 | Medium | **Taps land on the wrong floor for about half a second after Retry or Next.** | L253 vs L449–450. **Measured:** see 4.5, finding 7 |
| 16 | Medium | **No progression, economy or saving beyond one browser.** The design's star gate forces a replay. *(Brief known limit.)* | Brief; Design 1 (14★ + 3 < 18★) |
| 17 | Medium | **Accessibility gaps.** Only Detonate works from the keyboard, and it skips the hold; the canvas has a static label; reduced motion only affects one slide. *(Brief known limit.)* | L275, L100, L95 |
| 18 | Low | **Design and prototype disagree on details.** Parkside has 11 floors against 8; the plan is limited by both budget and counts; "3 of 6 charges used"; a 0.60 s third charge. | Design 1, 2, 4; L173 |
| 19 | Low | **Canvas text is tiny:** "DROP ZONE" about 6 px, charge numbers about 7 px. | **Measured** at 390 × 844 |

