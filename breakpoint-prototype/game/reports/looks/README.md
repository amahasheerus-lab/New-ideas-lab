# Look review: five alternative looks in the real renderer, measured

> **2026-12-15: superseded for the playtest.** The owner chose the look by making their own design, "Let the sun in", which is now the game (`game/index.html`; see `DECISIONS.md`). This review stays as the evidence it was, measured on the earlier page (now `game/classic.html`). Its recommendation that blueprint stays for the playtest no longer applies.

Evidence for the council of art directors on one question: **would a more natural look make the game better?** Same sites, same physics, same plan, drawn six ways. Presentation only: `src/sim`, the levels, scoring, `golden/` and the prototype `index.html` are unchanged (empty `git diff` against 6e20563, where this work started).

| Look | What it is | How load is shown (load view on) |
|---|---|---|
| `blueprint` (default) | The current look: dark navy sky, dot grid, flat cream blocks, neon load colours, orange striped drop zone | Column painted cyan → orange → red |
| `daylight` | Natural daylight: sky gradient, sun, soft clouds, a distant skyline, pavement and a grass verge, kerb and road, concrete with a fine texture, brick infill, windows that reflect the sky, sun shadows on the ground, trees with foliage, grey concrete dust | **Engineer overlay:** concrete column with a bar in the load colour down its middle, outlined in near-black; with the view off the building is plain material |
| `golden` | Natural, cinematic: low warm sun, long shadows, a rim of light on the sun-facing edges, haze over a silhouetted city with lit windows, warm sunlit dust | Engineer overlay, as daylight |
| `diorama` | Stylised toy model: pastel colours, rounded plastic blocks with a sheen, a wooden plinth with felt grass on a table, lollipop trees, tilt-shift blur at the top and bottom | Column painted in a softened version of the blueprint ramp |
| `cartoon` | Stylised slapstick: bold dark outlines on everything solid, saturated flat colours, an outlined sun and clouds, comic starbursts behind the blast words | Column painted cyan → orange → red |
| `lit3d` (stretch) | The same 2D bodies as extruded 3D boxes with a directional light and planar ground shadows, in hand-written WebGL under the 2D canvas | Column painted, then lit |

Reinforced columns are darker in every look and carry a shape cue in the natural and stylised ones (steel bands, studs, rivets). The page's controls (top bar, chips, side buttons, sequence, tray, results sheet) are the same in every look; only the site title's colour and shadow follow the look.

**Pictures:** `contact-sheet.png` (every look side by side, five scenes) and `<look>-<scene>.png` at 393 × 647 pt, deviceScaleFactor 2: `plan-plinth` (Plinth Block: reinforced columns, a Charge, a Kicker and a Charge, load view on), `plan-parkside` (Parkside Tower and the bakery), `collapse` (the busiest collapse, 150 frames after the hold ends), `result`, `collateral` (a Kicker throws Parkside onto the bakery: the neighbour's damage one second after the hit). `review-*.png`: the review build's look picker. In the planning shots the site's hint is hidden so the ground can be judged (the game hides it when the charges fire).

## Play it

`npm run build:review` writes `game/dist-review/` (relative paths; open it from any static host). It is the ordinary game with no test hook and no playtest layer, fonts bundled from `@fontsource`, no outside request, plus a row of buttons under the star chips, one per look. A button redraws the game in that look at once and keeps the round and the plan, so **Retry replays the same collapse, with the same dust, in the new look**. The choice is kept in the URL (`?look=golden`). `?look=<name>` also works in the ordinary build.

`node scripts/looks.ts review` checks it at 393 × 647 pt (result in this run): six 102 × 30 px buttons in two rows of three fit beside the side rail (on Parkside Tower they cover part of the top floor); two charges rigged by tapping, detonated, look switched to cartoon on the results sheet, Retry restores both charges; test hook `undefined`; 0 outside requests; 0 page errors; all seven font faces loaded.

### On-device frame recorder (review build)

So the council can weigh real phones rather than this container, the review build records every collapse it plays, from the detonation to the results sheet (`src/app/frames.ts`): the look, the site, the number of charges, the frame count, the frame gaps (p50, p95, max, the share over 20 ms and over 33 ms), the work inside the animation frame (p95), the device pixel ratio, the viewport, the renderer's pixel-ratio cap and whether sound was on. No user-agent string and no identifier. A line under the look buttons shows the last one ("last collapse: 31 ms p95 · 9% slow"); the first visit shows "This page measures how smoothly each look runs on your phone." Inside the platform, for the page's owner, each record is also saved as one document in `frames/` of the page's database (needs the `db` capability, rule `{path: "", read: "owner", write: "owner"}`); in a plain browser the records stay in memory and nothing is sent. `test/frames.test.ts` covers the statistics, the database path with a stub host (owner, non-owner, a passing and a lasting failure), and the real review build in Chromium, plain and with a stub host.

## Measurements

### Frame cost of the busiest collapse

`scripts/measure-feel.ts frames` (Parkside Tower, five Charges; 393 × 647 pt at DPR 3, CPU slowed 4 times, five collapses pooled, from the hold on DETONATE to the results sheet), all looks on the same build (the merged head). Files: `feel-frames-look-*.json`.

| Look | Work p50 (ms) | **Work p95 (ms)** | Gap p50 (ms) | **Gap p95 (ms)** | **Gaps over 20 ms** | Frames in 5 collapses |
|---|---|---|---|---|---|---|
| blueprint | 6.0 | 22.5 | 16.7 | 50.0 | 45.9% | 1207 |
| daylight | 9.9 | 29.9 | 33.4 | 66.7 | 82.2% | 863 |
| golden | 8.7 | 28.0 | 33.4 | 66.7 | 81.7% | 877 |
| diorama | 7.3 | 27.0 | 33.3 | 66.6 | 59.4% | 1084 |
| cartoon | 9.0 | 29.5 | 33.4 | 66.7 | 83.5% | 840 |
| lit3d | 13.5 | 33.8 | 66.7 | 100.0 | 100% | 668 |

- *Work* is the time inside each animation-frame callback (JavaScript: simulation, effects and issuing the draw calls). *Gap* is the time between frames as the page saw it, which also carries the rasterising of what was drawn. The natural looks cost little more JavaScript (work p50 +3 to +4 ms) but much more fill: about half as many frames reached the screen.
- **Run-to-run spread is large in this container.** An earlier run, before merging the collateral and sound work and with golden's grade still drawn every frame, gave gaps over 20 ms of blueprint 38.1%, daylight 72.4%, golden 99.7%, diorama 38.5%, cartoon 59.4%. Blueprint moved by 8 points and diorama by 21 between the two runs. Read the ranking (blueprint ≈ diorama < daylight ≈ golden ≈ cartoon < lit3d), not the exact percentages.
- **lit3d's WebGL is rendered in software here** (`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`, recorded in its report). Its numbers say nothing about a phone's GPU, where a few hundred boxes are trivial; they do show that the 2D canvas over a WebGL canvas doubles the composited layers. A device measurement is needed before any conclusion on 3D cost.
- Where the time goes (`scripts/looks-profile.ts`, one mid-collapse frame redrawn 200 times with the canvas forced to finish, unthrottled, median): blueprint 3.2 ms, daylight 4.4, golden 4.7, diorama 4.0, cartoon 4.6, lit3d 3.3 (its 2D part only; the WebGL frame is not forced). The per-painter "without x" figures in `profile.json` are within the noise (±2 ms) and are not used here. One clear result came out of it: golden's screen-wide colour grade, drawn every frame, cost about 3 ms of a 7.7 ms frame, so it is now baked into the cached backdrop.

### Contrast of the planning cues (WCAG ratio, cue against what it sits on)

`scripts/looks-perceive.ts`: pixels sampled from the rendered frame (Plinth Block, the plan above, load view on unless stated; 393 × 647 pt, DPR 2), not from the colour tokens, except where the row says "token". The calmest and most loaded uncharged columns have loads 0.17 and 0.67 on this site. File: `perception.json` (with the colours of every sample).

| Cue | blueprint | daylight | golden | diorama | cartoon | lit3d |
|---|---|---|---|---|---|---|
| Calm column against what is beside it ¹ | 1.54 | 1.13 | 1.43 | 1.20 | 1.17 | 1.37 |
| Loaded column against what is beside it ¹ | 1.09 | 1.25 | 1.14 | 1.01 | 1.21 | 2.17 |
| Calm against loaded column | 1.41 | 1.41 | 1.41 | 1.21 | 1.41 | 1.38 |
| Reinforced column against what is beside it | 2.56 | 2.87 | 2.68 | 1.28 | 1.94 | 1.86 |
| Reinforced against ordinary column, load view on | 1.63 | 1.91 | 2.41 | 1.43 | 2.02 | 1.78 |
| Reinforced against ordinary column, load view off | 2.26 | 2.54 | 2.89 | 1.39 | 3.86 | 2.73 |
| Drop zone tint against the ground outside it | 2.49 | 2.58 | 1.83 | 2.23 | 3.27 | 2.22 |
| Drop zone stripe against its gap (token) | 5.73 | 6.17 | 6.80 | 2.26 | 2.60 | 6.17 |
| Drop zone stripe against the kerb outside the zone | 3.10 | 1.60 | 1.10 | 1.91 | 1.18 | 1.10 |
| Charge marker (Charge, left column) against what is beside it | 1.84 | 2.22 | 2.31 | 2.12 | 1.23 | 1.62 |
| Kicker marker against what is beside it | 9.88 | 1.02 | 2.13 | 1.06 | 1.14 | 1.01 |
| Charge marker (Charge, right column) against what is beside it | 4.91 | 1.86 | 1.00 | 1.95 | 2.01 | 2.17 |
| Charge number on a Charge (token) | 5.73 | 5.46 | 5.46 | 3.70 | 5.31 | 5.46 |
| Charge number on a Kicker (token) | 11.53 | 10.98 | 10.98 | 6.73 | 12.15 | 10.98 |
| Star chip text on the chip | 15.97 | 12.74 | 15.10 | 11.45 | 12.41 | 12.89 |
| Star chip against the scene | 1.22 | 5.62 | 1.97 | 8.72 | 6.49 | 5.42 |
| Site title against the scene behind it ² | 15.33 | 2.62 | 8.27 | 8.42 | 2.21 | 2.56 |

¹ Painted looks: the column against the wall beside it. Overlay looks (daylight, golden): the load bar against the column's own concrete beside the bar (the bar also has a near-black outline, not counted).
² Fill colour only. The natural looks and cartoon give the title a dark shadow or outline, which the ratio does not count.

What the table says, without judging taste:
- **No look makes load readable by luminance.** Calm against loaded is 1.2–1.4:1 everywhere: load is carried by hue alone in every look, as the council found (4.3, finding 4). The natural looks' overlay does not change that; it changes what surrounds the hue.
- **Markers and the drop zone lose contrast against light skies and warm light.** Near 1:1 means the colour matches its surroundings in brightness, and only the marker's dark outline separates them: the Kicker in daylight, diorama and lit3d (yellow against a light sky), a Charge in golden (orange against the orange sky), the drop zone's stripe against the kerb in golden, cartoon and lit3d. Blueprint's dark sky is what gives its markers 4.9–9.9:1 where they stand against the sky.
- **Diorama is the weakest for planning:** reinforced columns at 1.28–1.43:1 and the zone stripe at 2.26:1 against its gap, because pastels share their brightness.
- **The page's chips read better on the light looks** (5.4–8.7:1 against the scene, against 1.2:1 in blueprint, where they are dark on dark).

### Colour vision: calm against loaded (CIEDE2000)

The look's load colours at 0 (calm) and 1 (critical), and the calmest and most loaded column as drawn on screen (loads 0.17 and 0.67), simulated for protanopia, deuteranopia and tritanopia (Machado, Oliveira and Fernandes 2009, severity 1, linear RGB). ΔE00 between calm and loaded (assumption for reading it: a ΔE00 of about 1 is commonly taken as just noticeable for patches side by side).

| Look | Ramp ends | Normal | Protanopia | Deuteranopia | Tritanopia | On screen | Normal | Protanopia | Deuteranopia | Tritanopia |
|---|---|---|---|---|---|---|---|---|---|---|
| blueprint, daylight, golden, cartoon (same ramp) | #4FE3F0 → #FF2E63 | 80.4 | 36.8 | 39.0 | 73.8 | #84C8BA → #FF7247 | 49.7 | 24.6 | 27.2 | 59.3 |
| diorama (softened) | #5CCFD9 → #E8466E | 69.0 | 29.5 | 32.2 | 71.1 | #8DBFB1 → #F9845B | 43.2 | 19.2 | 22.6 | 51.0 |
| lit3d (lit) | #4FE3F0 → #FF2E63 | 80.4 | 36.8 | 39.0 | 73.8 | #6EA69A → #D45F3B | 45.6 | 23.3 | 24.9 | 54.8 |

- The ends of the ramp stay far apart under every simulation (ΔE00 ≥ 19 on screen). Red-green deficiency halves the difference; tritanopia barely touches it. The council's problem (4.3, finding 4) is between *neighbouring* loads, not between the ends; this check does not cover that, and no look changes the ramp's hues except diorama's, which is a little worse.
- The overlay looks draw exactly the blueprint colours in the bar, so their numbers equal blueprint's.

### Bundle size

Built with Vite 8.4.2, gzip -9.

| Build | JS + CSS + HTML, raw | gzip | Everything, fonts included, raw | gzip |
|---|---|---|---|---|
| Playtest, before looks (5abe218) | 209,999 B | 70,440 B | 496,263 B | 356,580 B |
| **Playtest, now** | 215,627 B | 72,389 B | 501,891 B | 358,529 B |
| **Review build** (`dist-review/`) | 208,759 B | 70,723 B | 495,023 B | 356,863 B |
| of which the lit3d WebGL chunk (loaded only when lit3d is chosen) | 6,519 B | 2,991 B | | |

The playtest build never shows another look: the looks are left out of it (tree-shaken), and it grows by 5.6 KB raw (1.9 KB gzip) for the renderer's look plumbing. The review build bundles woff2 and woff fonts like the playtest build and has no playtest layer, so it is smaller than the playtest build while carrying all six looks.

### Blueprint unchanged

`node scripts/looks.ts shots` takes the scenes on a virtual clock (time moves only when the script says, no audio context), then `diff` compares pixels.
- Before the merge with the collateral and sound work: the four scenes then taken (two planning screens, mid-collapse, result) were **byte-identical** to the build of 6e20563, after each look commit.
- After the merge: all five scenes **byte-identical** to 5abe218 (that work's last commit without the look system), and both planning scenes byte-identical to 6e20563. The collapse frames differ from 6e20563 only by what 5abe218 changed.

## What did not work, and limits

- **The shots need the audio context off.** The sound engine draws from the cosmetic generator at times set by the real audio clock, so with sound on, the same seed gives different dust from run to run. The look shots are silent for that reason. (A finding for the replay feature: the cosmetic stream is not repeatable while sound plays.)
- **three.js was not used:** adding a package was refused by this session's permission settings. lit3d is about 300 lines of WebGL 1 with planar shadows only (no shadow maps, so boxes do not shadow each other, and the bakery is a box with an awning).
- **Frame numbers are from a shared container,** with large run-to-run spread (see above) and software WebGL. A phone measurement is the real test.
- **The colour-vision simulation is a model** (Machado 2009, full severity), and "what is beside" a cue is one sampled point per cue on one site and one plan.
- The engineer overlay was judged only by measurement; nobody has played it.
