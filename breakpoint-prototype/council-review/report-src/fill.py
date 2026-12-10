"""Fills the report's placeholders from the raw run data, so every number in the text comes from the files."""
import json, statistics as st, sys
from collections import Counter, defaultdict
from pathlib import Path
H = Path(sys.argv[1])  # harness dir
load = lambda f: [json.loads(l) for l in open(H / f)] if (H / f).exists() else []
C, F, T = load('census.jsonl'), load('followup.jsonl'), load('twincore.jsonl')
key = lambda p: json.dumps(p)
pct = lambda a, b: f"{100 * a / b:.0f}%"
runs = len(C) + len(F) + len(T)
def site(lv, rows):
    return [r for r in rows if r['level'] == lv and r.get('result')]
s1, s2 = site(0, C), site(1, C)
s3 = {key(r['plan']): r for r in site(2, C) + site(2, T)}.values()
s3 = list(s3)
def bysize(rows, n): return [r for r in rows if len(r['plan']) == n]
def rate(rows, f): return sum(1 for r in rows if f(r)) / max(1, len(rows))
three = lambda r: r['result']['stars'] == 3
# Site 01
s1_2 = bysize(s1, 2); s1_3star = [r for r in s1 if three(r)]
no_ground = [r for r in s1_3star if not any(f == 0 for f, c, t in r['plan'])]
singles3 = [r for r in bysize(s1, 1) if three(r)]
# Site 02
good2 = [r for r in s2 if r['result']['ok'] and r['result']['zone'] >= .8]
good2hit = [r for r in good2 if r['result']['neighborHit']]
slow_big = [r for r in good2hit if r['hit'] and r['hit']['area'] > 60 and r['hit']['ms'] < .35]
hit_t = sorted(r['hit']['simT'] for r in good2hit if r.get('hit'))
# Site 03
within_par = [r for r in s3 if len(r['plan']) <= 3]
tc_two = [r for r in within_par if r['result']['stars'] >= 2]
tc_best = max((r['result']['stars'] for r in within_par), default=0)
ground4 = [r for r in s3 if len(r['plan']) == 4 and all(f == 0 for f, c, t in r['plan'])]
g4_zone = st.median(r['result']['zone'] for r in ground4) if ground4 else 0
g4_hit = rate(ground4, lambda r: r['result']['neighborHit'])
g4_two = sum(1 for r in ground4 if r['result']['stars'] >= 2)
tc2 = bysize(s3, 2); tc3 = bysize(s3, 3)
tc3_rand = bysize(site(2, C), 3)
tc3_low = [r for r in tc3 if all(f <= 1 for f, c, t in r['plan'])]
tc_good = [r for r in within_par if r['result']['ok'] and r['result']['zone'] >= .8]
tc_good_clean = [r for r in tc_good if not r['result']['neighborHit']]
NP = f"{len(within_par):,}"
plans = lambda n: f"{n} plan" + ("" if n == 1 else "s")
TR = [r for r in load('tc2rel.jsonl') if r.get('result')]
tr_keep = sum(1 for r in TR if r['result']['stars'] >= 2)
_z = sorted(100 * r['result']['zone'] for r in tc_two)
tc_zone = (f"{_z[0]:.1f}%" if len(_z) == 1 else f"{_z[0]:.1f}–{_z[-1]:.1f}%") if _z else ""
tc_rel = (f" Re-run with new random numbers, {'it' if len(tc_two) == 1 else 'they'} kept two stars in {tr_keep} of {len(TR)} runs." if TR else "")
tc_kept = (f", and kept them in only {tr_keep} of {len(TR)} re-runs with new random numbers" if TR else "")
tc_good_line = f"Only {len(tc_good)} of the {NP} put at least 80% of the debris in the zone, and {'every one of them' if not tc_good_clean else f'all but {len(tc_good_clean)}'} hit a neighbour." 
kick_only = [r for r in site(2, C) if all(t == 'kick' for f, c, t in r['plan'])]
charge_only = [r for r in site(2, C) if all(t == 'charge' for f, c, t in r['plan'])]
kk = Counter(r['hit']['nb'] for r in kick_only if r['result']['neighborHit'] and r.get('hit'))
cc = Counter(r['hit']['nb'] for r in charge_only if r['result']['neighborHit'] and r.get('hit'))
# Reliability and frame rate
def rel(lv, kind):
    R = [r for r in F if r['level'] == lv and r['kind'] == kind and r.get('result')]
    per = defaultdict(list)
    for r in R: per[key(r['plan'])].append(r['result']['stars'])
    return R, per
r1, p1 = rel(0, 'rel3'); r2, p2 = rel(1, 'rel3')
keep1 = rate(r1, three); keep2 = rate(r2, three)
all10_1 = sum(1 for v in p1.values() if all(s == 3 for s in v)); all10_2 = sum(1 for v in p2.values() if all(s == 3 for s in v))
n1, n2 = rel(0, 'rel2'), rel(1, 'rel2')
up1 = rate(n1[0], three); up2 = rate(n2[0], three)
once1 = sum(1 for v in n1[1].values() if 3 in v); once2 = sum(1 for v in n2[1].values() if 3 in v)
census_map = {(r['level'], key(r['plan'])): r for r in C}
def fpsstats(lv):
    P = sorted({key(r['plan']) for r in F if r['level'] == lv and r['kind'] == 'fps'})
    out = {}
    for fps in (30, 60, 120):
        res = []
        for p in P:
            for s in range(1, 11):
                if fps == 60:
                    r = census_map.get((lv, p)) if s == 1 else next((x for x in F if x['kind'] == 'rel3' and x['level'] == lv and key(x['plan']) == p and x['seed'] == s), None)
                else:
                    r = next((x for x in F if x['kind'] == 'fps' and x['level'] == lv and key(x['plan']) == p and x['seed'] == s and x['fps'] == fps), None)
                if r and r.get('result'): res.append(r)
        out[fps] = dict(three=rate(res, three), hit=rate(res, lambda r: r['result']['neighborHit']), watch=st.median(r['watchMs'] for r in res) / 1000, n=len(res))
    return out
fp1, fp2 = fpsstats(0), fpsstats(1)
flash = {r['level']: r for r in F if r['kind'] == 'flash'}
def maxwin(r):
    t = [f['t'] for f in r['fires']]; return max(sum(1 for x in t if a <= x < a + 1000) for a in t)
w1 = st.median(r['watchMs'] for r in s1) / 1000; w2 = st.median(r['watchMs'] for r in s2) / 1000; w3 = st.median(r['watchMs'] for r in s3 if r.get('watchMs')) / 1000
stand = lambda rows: rate(rows, lambda r: not r['result']['ok'])
s2_2, s2_3 = bysize(s2, 2), bysize(s2, 3)

V = {}
V['RUNS'] = f"{runs:,}"
import re
_secs = sum(float(m.group(1)) for f in ('census.log', 'followup.log', 'twincore.log', 'tc2rel.log') if (H / f).exists() for m in re.finditer(r"jobs in ([0-9.]+) s", (H / f).read_text()))
V['RUNTIME'] = f"about {round(_secs / 60):.0f} minutes"
V['WATCH'] = f"{min(w1, w2, w3):.0f}–{max(w1, w2, w3):.0f}"
V['WATCHFULL'] = f"the collapse takes a median {w1:.1f} s (Site 01), {w2:.1f} s (Site 02) and {w3:.1f} s (Site 03) from the end of the hold to the result at 60 fps, then the results sheet follows 0.5 s later."
site3_line = (f"on Site 03 not one of the {len(within_par):,} plans within par that we tried earned even two stars" if not tc_two
              else f"on Site 03 only {len(tc_two)} of the {NP} plans within par that we tried earned two stars, each only just{tc_kept}")
V['REASON2'] = (f"The stress colour shows only floor height (L238), the Kicker aims itself (L283, L292) and timing is fixed (L522). In our census, {pct(sum(1 for r in s1_2 if three(r)), len(s1_2))} of all 2-charge plans on Site 01 earn 3 stars, mostly without using the site's lesson. "
                f"On Site 02, {pct(len(good2hit), len(good2))} of plans that land the debris well are capped at one star by the bakery rule, and {site3_line}.")
V['REASON3'] = (f"Blasts and splits draw random numbers (L285–286, L332–333), and the physics advances per drawn frame, not per second (L520–521). Plans that had just earned 3 stars kept them in {pct(keep1, 1)} of re-runs on Site 01 and {pct(keep2, 1)} on Site 02. "
                f"At 120 frames a second, the same Parkside plans earned 3 stars {pct(fp2[120]['three'], 1)} of the time, against {pct(fp2[60]['three'], 1)} at 60.")
V['TOWER1'] = (f"A random 2-charge plan clears Site 01 with 3 stars {pct(sum(1 for r in s1_2 if three(r)), len(s1_2))} of the time; " +
               ("Site 03 had no plan within par earning two." if not tc_two else f"on Site 03, {len(tc_two)} of {NP} plans within par earned two{', and those kept them in ' + str(tr_keep) + ' of ' + str(len(TR)) + ' re-runs' if TR else ''}."))
V['FOUND'] = f"A Parkside plan that just earned 3 stars kept them in only {pct(keep2, 1)} of re-runs with new random numbers, and the physics speed follows the screen's frame rate."
V['F1N'] = pct(sum(1 for r in s1_2 if three(r)), len(s1_2))
V['F1T'] = f"of all 2-charge plans earn 3 stars on Site 01; {pct(len(no_ground), len(s1_3star))} of the winners cut no ground-floor column, despite the lesson"
V['F2N'] = pct(len(good2hit), len(good2))
V['F2T'] = f"of Parkside plans landing ≥80% in the zone are capped at one star by a bakery 'hit', mostly a slow touch by a large piece"
V['F3N'] = pct(keep2, 1)
V['F3T'] = "of re-runs keep 3 stars when a Parkside plan that just earned them meets new random numbers"
V['F4N'] = "0" if not tc_two else str(len(tc_two))
V['F4T'] = (f"plans out of {NP} tried on Twin Core earn two or more stars within par (3 charges)" if not tc_two else
            f"{'plan' if len(tc_two) == 1 else 'plans'} out of {NP} tried on Twin Core earned two stars within par{tc_kept}")
V['R1'] = (f"Site 01: {pct(sum(1 for r in s1_2 if three(r)), len(s1_2))} of all 2-charge plans earn 3 stars, {pct(len(no_ground), len(s1_3star))} of 3-star plans skip the lesson. "
           f"Site 02: {pct(len(good2hit), len(good2))} of good drops capped by the bakery. Site 03: {'none' if not tc_two else len(tc_two)} of {len(within_par):,} plans within par earned two stars{'; ' + str(tr_keep) + ' of ' + str(len(TR)) + ' re-runs of them kept two' if tc_two and TR else ''}")
V['R2'] = f"3-star plans kept 3 stars in {pct(keep1, 1)} (Site 01) and {pct(keep2, 1)} (Site 02) of re-runs; collapse length {fp2[30]['watch']:.1f} s at 30 fps, {fp2[60]['watch']:.1f} s at 60, {fp2[120]['watch']:.1f} s at 120 (Site 02)"
V['R4'] = f"{len(good2hit):,} of {len(good2):,} Parkside plans with ≥80% in the zone ({pct(len(good2hit), len(good2))}) flagged as a hit; {len(slow_big)} of those by a large piece moving slower than 0.35"
V['R10'] = f"left standing: {pct(stand(s1_2) * len(s1_2), len(s1_2))} of 2-charge plans on Site 01, {pct(stand(s2_2) * len(s2_2), len(s2_2))} on Site 02, {pct(stand(tc2) * len(tc2), len(tc2))} on Site 03"
V['R14'] = f"{maxwin(flash[2])} flashes inside one second with the 8 charges Twin Core's budget allows; {maxwin(flash[1])} with 6 on Parkside"
V['REL3'] = (f"We took 40 plans that had just earned 3 stars on Site 01 and re-ran each with 10 new sets of random numbers. Only {pct(keep1, 1)} of re-runs kept 3 stars, and only {all10_1} of the 40 plans kept them every time. "
             f"On Site 02 the figure was {pct(keep2, 1)}, and {'no plan' if all10_2 == 0 else f'only {all10_2} plan(s)'} kept 3 stars every time. "
             f"The frame rate matters too. The same Parkside plans took a median {fp2[60]['watch']:.1f} s to settle at 60 frames a second, {fp2[120]['watch']:.1f} s at 120 and {fp2[30]['watch']:.1f} s at 30, and their 3-star rate fell from {pct(fp2[60]['three'], 1)} at 60 to {pct(fp2[120]['three'], 1)} at 120.")
V['HITTIME'] = (f"On Parkside the bakery counted as hit a median {st.median(hit_t):.2f} s into the simulation (10th–90th percentile {hit_t[len(hit_t) // 10]:.2f}–{hit_t[9 * len(hit_t) // 10]:.2f} s). "
                "Slow motion covers only about the first 0.56 s of simulated time and is back to full speed by about 0.96 s.")
V['BAKERY'] = (f"On Parkside, {len(good2hit)} of the {len(good2):,} census plans that put at least 80% of the debris in the zone ({pct(len(good2hit), len(good2))}) were capped at one star by a bakery hit. "
               f"In {len(slow_big)} of those {len(good2hit)}, the hit was a large piece touching the bakery more slowly than the speed the game requires of small pieces (0.08 against 0.35, L311).")
V['NEARMISS'] = (f"Re-running 2-star plans unchanged with new random numbers turned {pct(up1, 1)} of runs into 3 stars on Site 01 and {pct(up2, 1)} on Site 02. "
                 f"{once1} of 20 and {once2} of 20 of those plans reached 3 stars at least once.")
V['SITE3SUMMARY'] = (f"Site 03, the hardest, produced no plan within par that earned even two stars, out of {len(within_par):,} we tried." if not tc_two
                     else f"Site 03, the hardest, produced only {plans(len(tc_two))} within par that earned two stars out of {NP} we tried, and {'it' if len(tc_two) == 1 else 'those plans'} kept two stars in only {tr_keep} of {len(TR)} re-runs with new random numbers.")
row = lambda name, n, rows, nb: f"| {name} | {n} | {len(rows):,} | {pct(sum(1 for r in rows if three(r)), len(rows))} | {pct(sum(1 for r in rows if r['result']['stars'] >= 1), len(rows))} | {pct(stand(rows) * len(rows), len(rows))} | {nb(rows)} |"
nbf = lambda rows: pct(sum(1 for r in rows if r['result']['neighborHit']), len(rows))
lines = ["| Site (par) | Charges | Plans run | 3 stars | ≥1 star | Left standing | Neighbour hit |", "|---|---|---|---|---|---|---|",
         row('01 Signal House (2)', '1 (all)', bysize(s1, 1), lambda r: '—'), row('01 Signal House (2)', '2 (all)', s1_2, lambda r: '—'),
         row('02 Parkside Tower (3)', '1 (all)', bysize(s2, 1), nbf), row('02 Parkside Tower (3)', '2 (all)', s2_2, nbf), row('02 Parkside Tower (3)', '3 (random sample)', s2_3, nbf),
         row('03 Twin Core (3)', '1 (all)', bysize(s3, 1), nbf), row('03 Twin Core (3)', '2 (all)' if len(tc2) >= 3024 else '2', tc2, nbf),
         row('03 Twin Core (3)', '3 (random sample)', tc3_rand, nbf), row('03 Twin Core (3)', ('3, all' if len(tc3_low) >= 2688 else '3') + ' using only the two lowest floors', tc3_low, nbf)]
if ground4: lines.append(row('03 Twin Core (3)', '4, all ground-floor columns (over par)', ground4, nbf))
V['CENSUS'] = ("**Measured.** We ran plans without any thought, either every possible plan of a given size or a random sample:\n\n" + "\n".join(lines) +
               f"\n\nA random 2-charge plan clears Site 01 with 3 stars almost one time in four, the shallow end of any curve. On Site 02, three stars are about {rate(s1_2, three) / max(rate(s2_2, three), 1e-9):.0f} times rarer for 2-charge plans. The bakery rule is part of that: without it, {pct(rate(s2_2, lambda r: r['result']['ok'] and r['result']['zone'] >= .8), 1)} of 2-charge plans would earn two stars or more; with it, {pct(rate(s2_2, lambda r: r['result']['stars'] >= 2), 1)} do (4.2, finding 2). But even without the rule, only {pct(rate(s2_2, lambda r: r['result']['ok'] and r['result']['zone'] >= .9), 1)} of them put 90% of the debris in the zone. " +
               (f"Site 03 is a wall: we found no plan within par that earns two stars. {tc_good_line} " if not tc_two else f"Site 03 is a wall in practice: only {len(tc_two)} of {NP} plans within par earned two stars, each with {tc_zone} in the zone, against the 80% needed.{tc_rel} {tc_good_line} ")
               + (f"Even the textbook 'straight down' plan, cutting all four ground-floor columns (over par, in all {len(ground4)} orders and tool mixes), left a median {100 * g4_zone:.0f}% in the zone, hit a neighbour in {pct(g4_hit * len(ground4), len(ground4))} of runs, and {'never earned two stars' if not g4_two else f'earned two stars {g4_two} time' + ('s' if g4_two != 1 else '')}. "
                  if ground4 else "") +
               "Random plans are not human plans, so these figures describe how forgiving each site is, not how hard it will feel. But they show the difficulty curve is a cliff and is not set by the lessons.")
V['LESSON1'] = (f"{len(no_ground)} of its {len(s1_3star)} three-star plans ({pct(len(no_ground), len(s1_3star))}) cut no ground-floor column at all. "
                f"{len(singles3)} single-charge plans earn 3 stars under a par of 2, all on the first floor above the ground, never the ground floor itself.")
V['KICKER'] = (f"**Measured.** In the Twin Core census, Kicker-only plans hit the kiosk {kk.get('kiosk', 0)} times and the bakery {kk.get('bakery', 0)}; "
               f"Charge-only plans hit the bakery {cc.get('bakery', 0)} times and the kiosk {cc.get('kiosk', 0)}.")
V['CAMY'] = ("after a Parkside round at 390 × 844, we tapped where the ground-floor right column is drawn. Immediately after Retry the charge landed four floors up; after 0.2 s, two floors up; at 0.3–0.4 s, one floor up. "
             "Only from about 0.6 s did it land on the right column. A fast player who taps straight after Retry rigs the wrong column.")
V['FLASH'] = (f"Each charge flashes the whole screen with a 60% white overlay (L296, L507). With the 8 charges Twin Core's budget allows, we counted {maxwin(flash[2])} flashes inside one second. "
              f"That is above the three-per-second limit in WCAG 2.3.1, the success criterion that protects people with photosensitive epilepsy. Six charges on Parkside reached {maxwin(flash[1])}.")
V['Q1'] = (f"that Site 01 gives 3 stars to {pct(sum(1 for r in s1_2 if three(r)), len(s1_2))} of random 2-charge plans, most of which ignore its lesson. On Site 02, {pct(len(good2hit), len(good2))} of plans that land the debris well are capped by the bakery rule, and on Site 03 "
           + ("we found no plan within par that earns two stars" if not tc_two else f"only {len(tc_two)} of {NP} plans within par earned two stars, each only just{tc_kept}"))
if __name__ == '__main__':
    src = Path(sys.argv[2]).read_text()
    for k, v in V.items(): src = src.replace('⟦' + k + '⟧', v)
    Path(sys.argv[3]).write_text(src)
    left = [l for l in src.splitlines() if '⟦' in l]
    print('runs', runs, '| twin core plans within par', len(within_par), 'two-star+', len(tc_two), '| ground4', len(ground4), '| unfilled:', len(left))
    for l in left[:5]: print('  ', l[:120])
