# BREAKPOINT — Council review brief

BREAKPOINT is a mobile game about demolition and structural collapse. The player studies a building and places charges on its columns. They then set off the charges and watch the structure fall. The goal is to drop the rubble inside a target zone without damaging the buildings next door.

This folder holds two things for review:

1. **The UX and visual design**: four phone screens that set the look, layout and flow the game is aiming for.
2. **The first playable prototype**, built to test one question: **does setting off a planned collapse feel satisfying enough to build a game around?**

The design and the prototype differ in places. Both differences and gaps are listed below.

## What to look at

| What | Link |
|---|---|
| Playable prototype (source, one HTML file) | [index.html](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html) |
| Play it in a browser | Download `index.html` (the **Raw** button on GitHub, then save the page) and open it in a browser. It needs internet access to load the physics library and fonts. Best viewed in a phone-sized window, or with the browser's phone view turned on. |
| Gameplay screenshots | [docs/screens/](https://github.com/amahasheerus-lab/New-ideas-lab/tree/claude/gifted-noether-my8d9l/breakpoint-prototype/docs/screens) |
| UX and visual design (4 phone screens) | [docs/design/](https://github.com/amahasheerus-lab/New-ideas-lab/tree/claude/gifted-noether-my8d9l/breakpoint-prototype/docs/design) |
| Branch | [`claude/gifted-noether-my8d9l`](https://github.com/amahasheerus-lab/New-ideas-lab/tree/claude/gifted-noether-my8d9l) |

The gameplay screenshots came from an automated playtest. The design screens are images exported from the design file. Both use the real fonts: Big Shoulders Display, IBM Plex Mono and Inter.

## UX and visual design

The design is the target experience. It is drawn in an isometric 3D view, while the prototype is a side-on 2D version of it.

| | |
|---|---|
| ![District map](docs/design/01-district-map.png) | ![Plan the blast](docs/design/02-plan-the-blast.png) |
| ![Collapse](docs/design/03-collapse.png) | ![Site cleared](docs/design/04-site-cleared.png) |

**The four screens, in the order a player meets them**
1. **District map.** Each level is a floating block of city on a dotted route. Finished sites show rubble and a flag, the next site has an orange ring, and locked sites are drawn as cyan blueprint outlines. A card at the bottom shows the next job: floors, structure type, budget, and the neighbours to spare.
2. **Plan the blast** (the main play screen). The building fills most of the screen and the controls sit at the edges.
   - Top bar: pause, site name, budget. Two goal chips sit under it.
   - Right side: buttons for the stress view, turning the camera, and undo.
   - Stress overlay: columns are tinted cyan to orange, cracks are marked, and a tag shows the load on the weakest point.
   - Numbered charges sit on the columns. A dotted arc and a landing ring show where the building is expected to fall.
   - Bottom: a timeline of when each charge fires, three tool cards (Charge, Cutter, Wrecking ball), and a striped hold-to-detonate button.
3. **Collapse.** The HUD is cut to a score, a slow-motion tag, score pop-ups, a bar for how much debris is in the zone, and a skip button.
4. **Site cleared.** The rubble stays in view above a results panel that shows the time, three stars, accuracy, damage to neighbours, budget left and score, with Replay and Next site buttons.

**UX principles the design follows**
- The building and site come first, and controls stay at the screen edges.
- One colour per meaning: orange for anything the player does or aims at, cyan for structure and information, teal for things to protect, yellow for rewards.
- Holding to detonate stops an accidental tap from ruining a carefully planned round.
- A level shows its state in how it looks: blueprint (locked), standing building (ready), rubble (done).
- Designed for one hand on a phone held upright. Touch targets are at least 44 px and text contrast is 4.5:1 or better.

**Design vs prototype**

| Element | Design | Prototype |
|---|---|---|
| View | Isometric 3D diorama | Side-on 2D with a slight 3D edge |
| Tools | Charge, Cutter, Wrecking ball | Charge, Kicker |
| Fall prediction arc and landing ring | Yes | No |
| Load tag and crack markers | Yes | Columns tinted by load only |
| Turning the camera | Yes | No |
| District map and progression | Yes | Plain site list in the pause menu |
| Collapse HUD | Debris-in-zone bar, skip | Score and slow-motion tag |
| Results | Replay and Next site | Retry and Next site |

| | |
|---|---|
| ![Intro](docs/screens/01-intro.png) | ![Planning with stress view](docs/screens/02-plan-stress-view.png) |
| ![Collapse in slow motion](docs/screens/03-collapse-slowmo.png) | ![Results](docs/screens/04-results.png) |

## The game as it stands

**Core loop (about 30 seconds a round)**
1. **Read the structure.** The stress view colours each column by how much weight it carries: cyan for little, orange to red for a lot.
2. **Rig it.** Tap columns to place charges. Each charge costs money from a fixed budget, and charges fire in the order they were placed, 0.25 s apart.
3. **Detonate.** Hold a button for 0.6 s, which makes firing a deliberate act.
4. **Watch.** The first blast drops into slow motion. Floors that hit hard split into pieces, windows shatter, and dust, sparks, screen shake, a boom and phone vibration follow.
5. **Score.** Stars are based on how much rubble landed in the zone, whether the neighbours were spared, and whether the player used no more charges than the target for the site.

**Content:** three sites, each teaching one idea.

| Site | Floors × bays | Lesson |
|---|---|---|
| 01 Signal House | 5 × 2 | Cutting low on one side makes the building lean that way |
| 02 Parkside Tower | 8 × 2 | A bakery stands right next door, so the tower has to fall away from it |
| 03 Twin Core | 7 × 3 | Neighbours on both sides, so the building has to come straight down |

**Tools:** the Charge ($500) cuts one column. The Kicker ($900) cuts a column and also pushes the building toward the zone.

**Look:** "Diorama Demolition". Each site is a floating block of city at night, drawn like a toy model, in warm concrete with hazard orange for the player's actions and cyan for structure.

## How it is built

- One self-contained HTML file of about 570 lines, using [matter.js 0.19](https://brm.io/matter-js/) for 2D physics, a Canvas 2D renderer that gives every piece a slight 3D edge, and plain HTML for the on-screen controls.
- The building is a stack of separate columns and floor slabs. Nothing glues them together, so the structure holds only because pieces rest on each other with high friction. It stays frozen until detonation.
- Where to look in the code:
  - Level data: [`LEVELS`, line 171](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L171)
  - Building construction: [`load`, line 204](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L204)
  - Stress colouring rule: [`stressOf`, line 237](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L237)
  - Blast: [`fire`, line 280](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L280)
  - Impacts and pieces breaking apart: [`onHit`, line 305](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L305) and [`split`, line 324](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L324)
  - Scoring and stars: [`finish`, line 382](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L382)
  - Rendering: [`draw`, line 442](https://github.com/amahasheerus-lab/New-ideas-lab/blob/claude/gifted-noether-my8d9l/breakpoint-prototype/index.html#L442)

## Known limits

- **The stress view is a rough guess, not real structural analysis.** A column's colour depends only on how many floors sit above it, plus a fixed amount when a column beside it has a charge.
- **The physics is simplified.** The game is 2D only, a building is just stacked blocks, and nothing models material strength or joints. A badly planned building can sag a little after the blast.
- **The bakery is easy to damage.** In automated playtests on Parkside Tower, the bakery was often marked as hit even when the tower fell toward the zone. The rules for what counts as damage need tuning.
- **The prototype has been played only by a script.** It has had no human playtests, no sessions on a real phone and no performance profiling. The number of pieces is capped at 240.
- **Small scope.** There are 3 sites, 2 tools, no progression beyond stars, no ways to earn money, and no saving beyond one browser.
- Placing charges needs a touch screen or a mouse. Only Detonate works from the keyboard.

## Open questions for the council

0. Does the UX design solve the right problems? Look at the readability of the stress view, how clear the play screen is, onboarding, and how controls feel for one thumb. Which parts of it should the next build take on first?

1. Does the planning half (reading the structure and rigging it) give enough to think about, or is the collapse doing all the work?
2. How true to real engineering should it be? A real structural model, an invented but consistent rule set, or pure spectacle?
3. Should it stay 2D with a 3D edge, or move to 2.5D or full 3D, and what would each cost?
4. Which version of the game has the best chance: a premium puzzle game, a free game with ads, a casual "satisfying" game, or a creative sandbox?
5. What content can grow without hand-building every level: generated buildings, more materials (steel, brick, timber), weather, chain reactions, a level editor, shareable replays?
6. What has to be proven next, and what is the smallest test that would prove it?
