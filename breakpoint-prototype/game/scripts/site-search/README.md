# Site search (item 8, exploratory)

Tools used to look for site geometries. Not part of `npm test`; run from `game/`.

- `footprint.ts '<site json>' 'plan,...' [seeds] [h]`: where a plan's debris lands over many
  noise seeds, the narrowest zone holding 93% of it in 92% of seeds, and how far large or fast
  pieces reach at neighbour height.
- `try.ts '<site json>' 'plan,...' [seeds]`: stars (ignoring par) of plans on a candidate site,
  at its own seed and on the acceptance seeds.
- `concept.ts <concept.json>`: for each geometry, runs random plans and candidate intended plans
  once, then scores every zone offline: zones where an intended plan keeps 3 stars in at least
  `minAccept` of 20 seeds, ranked by chance rate, with the lesson share of random winners.
  `side` (1 or -1) must match the side of the zones scored: the zone's side sets the direction
  blast fragments are thrown and the default Kicker aim, so it is not only a scoring rule.
- `sweep.ts <count> <seed>`: random geometries; looks for zones where no default plan within par
  wins but a plan with timing or aim set wins and keeps 3 stars in 18 of 20 seeds
  (`reports/item8-lever-search.json`). `HITRULE='{"bigArea":60,"bigSpeed":0.2,"smallSpeed":null}'`
  tries another neighbour-hit rule.

Site JSON is a partial `LevelDef`; missing fields get defaults (seed 1, no neighbours).
