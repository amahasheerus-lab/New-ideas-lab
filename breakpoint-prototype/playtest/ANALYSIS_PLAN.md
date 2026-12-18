# Analysis plan: BREAKPOINT think-aloud playtest

**Status: agreed by Claude on 2026-12-12 under the owner's delegation; the owner may amend it before the first real session. Frozen from the first real session; later changes as already described.** A change after the first real session is allowed only if it is written into `DECISIONS.md` with the reason and marked as made after seeing data.

## What this test can and cannot say

- It is a small, formative test: about 8 to 12 players, each seeing both the full game and watch-only. It shows **what players do, what they say and what they choose**. That is the evidence we use to decide what to try next.
- It is **not** a statistical comparison. 8 to 12 players are too few to show that one version is better than another, and we will not report significance tests, p-values or confidence intervals. We report counts ("5 of 10 players ..."), the numbers behind each count, and quotes. Two or three players behaving differently is a finding to look at, not noise to average away.
- The ratings use items written for this prototype. They are not a validated scale. They are read as descriptions of these players, never compared with other studies.
- Numbers below that decide what counts as a "pattern" are **assumptions**, not measurements.

## The question

The planning half of the game is a puzzle about which column to rig, when to fire it and which way a Kicker pushes. The solver and the repeatability tests show the sites are fair and repeatable; they do not show that players find planning fun or learn from it. Two routes are open:

- **Redesign the planning half**: keep the idea (plan it, then watch it fall), but change how planning works, what it shows, and what it rewards.
- **The sandbox fallback** (the council's alternative): drop planning as the core and make the game about causing and watching destruction, with planning light or absent.

A third result is possible: players show that the current planning half works, and the full study (S1, about 34 players) should go ahead after more sites are built. A fourth: the evidence is mixed or thin and we need more sessions before choosing. The owner decides; this plan says what the data would point to.

## What we collect (from the log and the facilitator)

All measures come from the event log (`game/src/app/playtest/`; summarised per player by `game/scripts/playtest-summary.ts`) or from the facilitator's typed notes.

| Measure | From | Why |
|---|---|---|
| Attempts per site, retries, time on site, quits | `site_load`, `site_leave` | Does planning hold attention, and do players give up? |
| Whether a retry **changes the plan** (different columns, tool, timing or aim from the previous detonation on that site) or repeats it | `detonate` plans in order | Experimenting (planning) versus replaying for the spectacle (sandbox) |
| Stars on the first attempt, best stars, attempts to a first 3 stars, and whether the winning plan uses the site's lesson | `result`, `detonate` | Is there anything to learn, and do players learn it? |
| Use of timing and aim editors | `time_edit`, `aim_edit`, `edit_open` | Do the extra levers matter to players? |
| How charges are taken off: through the editor (tap a charge, then Remove) and with Undo, per player | `charge_remove`, `undo` | In the first pilot (T01) all 20 removals went through the editor and Undo was never used: is Undo found, and is the editor the way people undo? |
| Total time in the full game, watch-only and free choice, per player | `part_end`, `free_end` | The parts differ in length; read time as description |
| Mode chosen first in free choice, and the share of free time in each mode, swaps | `free_*` | What do players pick when nobody says |
| Ratings after each part | `rating` | How each part felt, per player, play against watch |
| Picks per placement: cancels, releases off the building, corrections (a charge removed or undone within 5 seconds of placing it: assumption), time from touch to release | `pick_*`, `undo`, `charge_remove` | S4, formative: does the one-thumb pick work |
| Early releases of the detonation hold; accidental detonations noted by the facilitator | `det_end`, `note` | S4's accidental-detonation check |
| What players say and show: codes from the notes | `note` | Why they behaved as they did |

**Note codes** (fixed now): `THEORY` (a stated reason why a building fell as it did), `RANDOM?` (they say it seems random or unfair), `LOST` (they do not know what to do), `DELIGHT`, `BORED`, `SAME` and `CHANGED` (retry repeats or changes the plan), `EDITOR`, `CHIPS`, `ACCIDENTAL DET`, `WRONG COLUMN`, `TALK` (answers in the final chat).

## What would point where

A **signal** is something a player does or says. A signal is a **pattern** when at least one third of the players show it (3 of 8, 4 of 12: an assumption) and a **dominant pattern** when at least half do. Read signals per player, not per event: one player retrying twenty times counts once.

### Points to redesigning the planning half

Players like the idea and want to carry on, but planning itself is the problem. Look for:

- They choose to **play** in free choice, or rate playing at least as high as watching, **and** they fail to find the sites' lessons: few reach three stars, or reach it without a stated theory.
- Many say it seems random, unfair or confusing (`RANDOM?`, `LOST`), or cannot tell why a building fell as it did (low "why it fell" rating).
- They **try different plans after a miss** (`CHANGED`) but their changes look unrelated to what happened: planning is attempted but gives no handle.
- Players use the extra levers (timing, aim) and say they do not know what they did.
- The touch pick causes wrong columns or accidental detonations (a separate fix to the pick, not a reason on its own to leave planning).

### Points to the sandbox fallback

Players enjoy the destruction and the result, and planning adds little for them. Look for:

- They choose to **watch** in free choice, or give watching equal or higher ratings than playing, **and** say so ("I just like watching it fall", "again!").
- In the full game they plan little: one charge near the ground, detonate, little change between attempts. They **retry the same plan** to see it fall again (`SAME`) more than they change it.
- Engagement is in the collapse: delight at results (`DELIGHT`) is tied to the fall, not to having got the plan right; and a failed plan does not make them change anything.
- They say planning is the boring part, or they want to skip to the blast.

### Points to carrying on as designed

- Dominant patterns of the opposite kind to the sandbox signals: they choose to play, rate playing above watching, change plans after a miss in ways that track what happened, state theories that are right for the site, and improve across retries or across sites.
- If this holds, S1 stays planned, but it still needs more than the four sites available (the item 8 count was short of the target).

### Mixed or too thin

- Some patterns of each kind and no dominant one, or the players split into groups who behave oppositely. Report the groups and what separates them (for example, whether first-time puzzle players behave differently), and propose a specific change and four to six more sessions before deciding. This is the likely outcome if players are lost for reasons of presentation rather than of design, so look at the `LOST` notes first.

## Reading the comparison fairly

- **Order.** Whichever part comes second repeats the same four sites. Counterbalanced order lets us read each group's first part as a clean look. Compare the **first parts** of the two groups first (those who played first against those who watched first). Use the within-player comparison (ratings, free choice) as supporting evidence only.
- **The plans in watch-only** were chosen by us: four plans per site, in a fixed order, a mix of three-star wins, near misses, buildings that stay standing and one neighbour hit. They are not what players would have chosen.
- **The length of the watch part.** It was lengthened after the pilots (from one plan per site to all four, 16 clips) because the pilots showed 40 to 45 seconds of watching against 1.5 to 5.5 minutes of play. Even now the parts are not equal in length, so time spent is read as a description, not a like-for-like measure.
- **A facilitator is present** and players think aloud, which can slow or change play.
- **Novelty and a short session.** A lesson learned in the first site may show in the later ones; four sites in about ten minutes is a first impression.
- **Pick variant.** The slide-or-direct difference is between players and each has 4 to 6 players. Report it as descriptive: how often each variant produced cancels, wrong columns and early releases. It is formative evidence for S4, not the S4 gate.
- **Ratings.** Plain-word items written for this prototype (version 1), not a validated scale.
- **Timing and aim.** Item 8 measured that no site's lesson needs timing or aim, because a collapse is too chaotic for either to carry one. A player who does not use the editors is therefore doing what a good player should, and it is not read as a sign of a weak planning half.

## Procedure

1. Run one or two pilot sessions and fix only things that stop a session (not the game). Pilot sessions, such as the first two on the published page (T01 and a second that stopped at free choice), are not counted, and their logs are kept apart from the real ones (they are log version 1).
2. Run the sessions. At the end of each, check the facilitator screen says All saved; if not, Copy data and keep it.
3. Claude reads the sessions from the page's database, joins them with `scripts/db-to-jsonl.ts` and runs `playtest-summary.ts`, adding any Copy files. It prints one block per player.
4. Code the notes with the codes above. The facilitator's paper notes, typed into the end screen's Session notes box, start with the local clock time (`10:42 THEORY: ...`); the summary reads each line's code and attributes a timed line to the part and site that were active at that minute (untimed lines belong to the whole session). Notes typed in the panel between parts carry their own time. One person codes everything; a second person checks three sessions (assumption: enough to catch a misreading of the codes) and differences are settled by discussion.
5. Fill in the table below with counts for each signal, with the player codes who showed it. List every player who contradicts a pattern.
6. Write up: the counts, the quotes behind them, the limits above, and which of the four outcomes the data points to. Say plainly if it does not point anywhere.
7. The owner decides.

### Table to fill in

| Signal | Players (codes) | Count of N |
|---|---|---|
| Chose play first in free choice | | |
| Chose watch first in free choice | | |
| More free time in play than watch | | |
| Rated play above watch ("enjoy" item) | | |
| Rated watch above play | | |
| Changed the plan after a miss (more often than repeating it) | | |
| Repeated the plan after a miss (more often than changing it) | | |
| Reached three stars on at least one site | | |
| Stated a correct theory for at least one site | | |
| Said it seemed random or unfair | | |
| Said they were lost | | |
| Used a timing or aim editor | | |
| One or more wrong columns | | |
| One or more accidental detonations | | |

## Changes after seeing data

**2026-12-14, after the first two real sessions (P02 and P03); the decision and its reasons are in `DECISIONS.md`.** Nothing above this section was changed.

- **P02 and P03 count, with partial data.** Their full-game parts are complete, and both played first, so they count in the first-part comparison and in every full-game signal. Their watch parts stopped after 1 of 16 clips because the part waited for a tap on NEXT PLAN, so they have no watch rating, no free choice and no notes in the log. In the table above, "Count of N" uses only the players who reached that measure, and N is given for each signal.
- **P04 was a check run** (the documented winning plans, first time) and is not counted.
- **From log version 3, watch-only moves on by itself** 5 s after each result (assumption), in the watch part and in free choice. Time in watch during free choice can therefore include time spent waiting rather than choosing; like all times here it is read as description, and the mode chosen first is the cleaner signal.
- **The version comes from the code** (table in `SESSION_SCRIPT.md`). P02 and P03 ran full game first with slide pick; the rest of the table is balanced so that 8 players give 2 of each version and 12 give 3.

**2026-12-14, later the same day, after the facilitator's notes on P02 and P03; see `DECISIONS.md`.** This replaces the first bullet above: **P02 and P03 are pilot sessions** and are not counted, because the next build changes what players see and hear (stronger destruction effects, a clearer how-to-play card, a plain-words watch-only introduction). P04 stays a check run. **Counting restarts at P05** on that build, with log version 4 and the balanced table in `SESSION_SCRIPT.md`. **One rating item is added** in both parts, "Watching the buildings fall was satisfying." (`RATINGS_VERSION` 2). It is read as description beside "enjoy" and is not a new signal. No signal, threshold or outcome above is changed.

**2026-12-15, after the owner's own sessions under code P05; see `DECISIONS.md`. The owner decided to remove watch-only.** Nothing above this section was changed; where it disagrees with this note, this note wins.

- **P05 is a check run** (the owner's two sessions) and is not counted. **Counting starts again at P06** on the next build, which also changes input and feedback: tap again to remove a charge, visible damage to neighbours, new glass sounds. That build uses log version 5.
- **A session is now** the full game, its rating, an optional **free play** period (carry on with any site, or stop; up to 4 minutes), then the end screen. There is no watch part, no watch rating and no choice between modes. Only the pick variant varies between players (the table in `SESSION_SCRIPT.md`: 4 of each at 8 players, 6 at 12).
- **Signals that no longer apply:** every comparison of play with watch. In "Points to redesigning the planning half", the first bullet now reads: *they carry on in free play, or rate "enjoy" and "more" at 4 or 5, **and** they fail to find the sites' lessons*. In "Points to the sandbox fallback", the first bullet now reads: *in free play they replay sites to see them fall rather than to improve the result (the same plan again, `SAME`), **and** say so*. The other bullets stand. In "Points to carrying on as designed", "they choose to play, rate playing above watching" becomes *they carry on in free play and try to improve their stars*. "Reading the comparison fairly" keeps only its points on the facilitator, novelty, the pick variant, ratings and timing and aim.
- **The table to fill in** loses its four watch rows and gains: *Carried on in free play (time, sites)*, *In free play, improved a site's stars*, *In free play, replayed a plan unchanged*.
- **What this costs.** Without watch-only there is no direct comparison. A pattern that points to the sandbox route is a reason to test a sandbox directly, not a result that decides the pivot by itself.

**2026-12-15, later the same day: the owner's design "Let the sun in" becomes the game, before P06; see `DECISIONS.md`.** Nothing above this note was changed; where it disagrees with this note, this note wins. No signal, threshold or outcome is changed.

- **Counting still starts at P06**, on build 3eca0ee, which uses log version 6. No counted session ran on log version 5.
- **One pick for everyone.** The design's pick replaces both variants: a tap rigs the column under the thumb (the whole storey is its target), a tap on a rigged column takes the charge back, and from the third site a drag of more than 20 px from a column makes a kick aimed that way (8 directions). `session_start.pickVariant` is `'design'`. The pick-variant point in "Reading the comparison fairly" no longer applies. The pick measures (cancels, releases off the building, corrections, wrong columns, early releases, accidental detonations) are reported for all players together, still as formative evidence for S4.
- **Levers.** There is no timing editor and no Undo. A kick is re-aimed by another drag from it (`aim_edit` with `via: 'drag'`). A charge replaced by a kick is a `pick_up` with outcome `'swapped'`, preceded by a `charge_remove` with `via: 'drag'`, which is neither a removal nor a correction. The rows on timing and aim editors now read *re-aimed a kick*; `time_edit`, `edit_open` and `undo` no longer occur.
- **The title is the how-to-play.** There is no how-to-play card: the title asks for the hold (until the ring is full, then let go). Its holds are logged (`det_down` and `det_end` with `screen: 'title'`, then `title_fire`) and are not detonations. On the first site the column to cut flashes.
- **Note codes.** `EDITOR` and `CHIPS` become `KICK` (makes or re-aims a kick) and `PANELS` (reads the side panels or the tip). The optional look question and its `LOOK` code are dropped: the owner has chosen the look.
- **Free play** opens the list of sites without loading one, so its counts are of sites the player chose.

**2026-12-17, after the final review; see `DECISIONS.md` and `council-review/FINAL_REVIEW.md`.** Nothing above this note was changed. No signal, threshold or outcome is changed.

- **P06 and P07 are check runs** and are not counted. P06 was the owner's own check, on a computer with a mouse. P07 stopped after two sites, each solved at the first touch, and has no notes; it was most likely a check.
- **Counting starts at P08.** The owner's own tries use T codes (T03 onwards) and are never counted.
- **Proposed by the final review, not adopted:** a restated Stage A gate and seven kill criteria, using this plan's own thresholds ("a third", "half"). The review also proposes a frozen build without the hints on sites 02–04 before P08. If the owner adopts these, they are written here before P08, so that the rule is fixed before the data.


**Later on 2026-12-17: the owner adopted the Stage A gate** (`PLAN.md`, Stages and gates). It is written here before P08, so the rule is fixed before the data. Nothing above this note was changed; from P08 on, where this note differs, it applies. The measures are Claude's, under the owner's delegation.

- **Who counts.** Every session from P08 on the frozen count build, with a first-time player. A session stopped by a fault in the game or the page is reported, not counted, and replaced. T codes never count. The gate is judged once 8 counted sessions are in; sessions already booked by then (up to 12 in all) are added first, and none are added after the judgement. N is the number of counted sessions.
- **(a1) Solving.** A player meets it if they earn three stars on at least one hint-free site (02, 03 or 04) at any point in the session, and a `THEORY` note for that site gives a correct reason. A reason is correct if it names the site's lesson: on 02, the base is reinforced, so the cut goes higher; on 03, the zone-side column is reinforced, so a kick, not a cut, tips it over; on 04, cut on the zone side, as on 01, which keeps the fall off the bakery. Claude codes each reason from the note's words, counts an unclear one as not correct, and lists every coding with its note so the owner can check it. Passes if at least half of N meet it.
- **(a2) Wanting more.** A player meets it if, in free play, they start at least one site and finish an attempt with more stars than their best on that site before free play. A player who already had three stars on every site cannot improve; they meet it if they start at least one site in free play, and they are reported as a separate group. Passes if at least half of N meet it. From a third up to half: one change, then four to six more sessions on the changed build, judged by the same rule (this plan's "mixed" rule). Under a third, (a) fails.
- **(a3) Confusion.** A player shows it if any of their notes is coded `RANDOM?` or `LOST`. (a) fails if half or more of N show it.
- **(b) Touch (S4).** An accidental detonation is one the facilitator notes as accidental (code `ACCIDENTAL DET`), or one the player says they did not mean; an early release of the hold that does not detonate is not one. A wrong column is a correction: a charge removed or undone within 5 seconds of placing it (this plan's existing assumption). The rate is corrections ÷ placements, pooled over the counted sessions, and needs at least 150 placements; with fewer, S4 stays open and is reported as such. Passes with no accidental detonation and a rate of at most 2%.
- **(c) Supply** is measured on the content spike, not in sessions. Each stage passes the unchanged solver bars (its par plan keeps its stars on at least 18 of 20 new seeds, chance below 12%, at least 90% of winning plans use its lesson) and S0. Across the 10, no answer is used more than twice, and at least one stage uses a new mechanic.
- **The table to fill in** gains the gate's rows: (a1); (a2), with the three-stars-everywhere group shown apart; (a3); accidental detonations; and corrections ÷ placements, with the number of placements.
- **Outcomes** are as `PLAN.md` states them. The review's kill criteria 1–5 are part of this gate; criteria 6 (device) and 7 (soft launch) remain proposals for later stages.

**2026-12-18: remote sessions on the Android test app** (`REMOTE_TESTING.md`). The owner decided that the counted sessions are played by freelancers on their own Android phones, with no facilitator. Claude wrote these readings before any remote session, so the rule is fixed before the data. The gate itself is unchanged. Where this note differs from the one above, it applies to remote sessions.
- **Who counts.** As above: codes from P08 on the frozen count build (log version 7), first-time players, and a session stopped by a fault is replaced. A remote session counts the same as a facilitated one. If both kinds are run, the summary reports them apart as well as together.
- **(a1) Solving.** The tester earns three stars on a hint-free site (02, 03 or 04), and their written answer for that site ("why did your plan work?") gives a correct reason. The correct reasons are those of the note above. Claude codes each answer against them and lists every answer with its code, so the owner can check the coding. An answer to the general question, which is asked when no hint-free site has three stars, is not a reason for a site.
- **(a2) Wanting more.** Unchanged: it is read from the log.
- **(a3) Confusion.** A tester shows it with Yes to "Did any result seem random to you…?" or to "Were you ever unsure what you were supposed to do?". "Not sure" and a skipped question do not count. If more than a quarter of the counted sessions skip all three questions with a choice, Claude reports it with the result.
- **(b) Touch (S4).** An accidental detonation is a Yes to "Did the charges ever go off before you meant them to?". Wrong columns are read from the log, as above.
- **Weaker evidence.** Written answers after free play are weaker evidence of reasoning than notes on what a player says while playing. Claude reports the result with that caveat. The summary script (`game/scripts/lib/playtest-summary.ts`) reads the answers into the same gate lines.

