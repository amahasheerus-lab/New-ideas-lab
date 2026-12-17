# BREAKPOINT council review: report and evidence

- **[FINAL_REVIEW.md](FINAL_REVIEW.md)** (17 December 2026) is the final review of the owner's design build by the council and a red team: verdict, red flags and what clears each, the Stage A gate (proposed, then adopted by the owner on 17 December) and kill criteria, and a conditional plan for four seasons. **final-review/** holds its evidence brief, the two reviewers' texts as written, the screenshots and the measurement scripts. The same review is a private page on the owner's Claude account, **BREAKPOINT final review**: https://claude.ai/artifact/4rxap75N4US2rW3QWTm8FH (slug `1f451d6c-207d-4d5f-b00f-23438803bc98`), made from `final-review/index.html`.
- **[COUNCIL_REVIEW.md](COUNCIL_REVIEW.md)** is the report: verdict, expert findings, UX review, research plan, development plan.
- **evidence/** holds the colour-vision simulations the report shows.
- **harness/** holds the scripts behind every number marked **Measured**.
- **data/** holds the raw results, one JSON line per run, gzipped.
- **report-src/** holds the report's source parts. `fill.py` writes every measured number into the text from the data files, and `build_page.py` makes the HTML page.

No game code was changed. The harness runs an instrumented copy of `../index.html`.

## Re-running the measurements

You need Node 18+, Playwright with Chromium, and Python 3 with `numpy`, `colorspacious`, `Pillow` and `markdown-it-py`.

```sh
cd harness
npm install matter-js@0.19.0          # the same release index.html loads from cdnjs
node build.mjs ../../index.html . node_modules/matter-js/build/matter.min.js   # writes game.html and game_cam.html

python3 gen_census.py                 # census.json: plans on all three sites
node run.mjs census.json census.jsonl 4
python3 gen_followup.py               # followup.json: re-runs with new seeds, other frame rates, flash timing
node run.mjs followup.json followup.jsonl 4
python3 gen_twincore.py               # twincore.json: the rest of Twin Core's plan space
node run.mjs twincore.json twincore.jsonl 4
python3 gen_tc2rel.py .               # tc2rel.json: re-runs of Twin Core's two-star plans
node run.mjs tc2rel.json tc2rel.jsonl 4

python3 analyze_census.py census.jsonl
python3 analyze_followup.py
node measure.mjs                      # on-screen sizes at four phone sizes
node cam_test.mjs                     # taps during the camera ease after Retry
python3 colour_check.py               # contrast ratios and colour differences
python3 cvd_images.py                 # colour-vision simulation figures
```

Each run reloads the page with a seeded `Math.random` and a stepped frame clock, so the same seed and frame rate give the same result. Drawing and sound are switched off during runs. Neither changes the simulation, but both use random numbers, so a given seed plays out differently than it would on screen. The odds are unchanged, because the game itself uses unseeded random numbers.

To rebuild the report from the data, put the unzipped `.jsonl` files and the run logs in one folder, then run:

```sh
cat part1_top.md part2_experts.md part3_rest.md > draft.md
python3 fill.py <data folder> draft.md COUNCIL_REVIEW.md
```

`build_page.py` turns the filled report into the HTML page.
