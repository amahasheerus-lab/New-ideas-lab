import json, statistics as st
from collections import Counter, defaultdict
F = [json.loads(l) for l in open('followup.jsonl')]
C = [json.loads(l) for l in open('census.jsonl')]
key = lambda p: json.dumps(p)
census = {(r['level'], key(r['plan'])): r for r in C}
print('follow-up rows', len(F), 'errors', sum(1 for r in F if r.get('error') or not r.get('result')))
NAMES = ['Signal House', 'Parkside Tower', 'Twin Core']
for lv in range(3):
    R = [r for r in F if r['level'] == lv and r['kind'] == 'rel3' and r.get('result')]
    if not R: continue
    per = defaultdict(list)
    for r in R: per[key(r['plan'])].append(r['result']['stars'])
    rates = [sum(1 for s in v if s == 3) / len(v) for v in per.values()]
    allr = [s for v in per.values() for s in v]
    print(f"\n{NAMES[lv]}: {len(per)} plans that scored 3 stars with seed 1, re-run with 10 other seeds")
    print(f"  re-runs that kept 3 stars: {sum(1 for s in allr if s == 3)}/{len(allr)} = {100 * sum(1 for s in allr if s == 3) / len(allr):.0f}%  star mix {dict(sorted(Counter(allr).items()))}")
    print(f"  plans keeping 3 stars in all 10 re-runs: {sum(1 for x in rates if x == 1)}; in >=9 of 10: {sum(1 for x in rates if x >= .9)}; median plan keeps it in {100 * st.median(rates):.0f}% of re-runs; worst {100 * min(rates):.0f}%")
    R2 = [r for r in F if r['level'] == lv and r['kind'] == 'rel2' and r.get('result')]
    if R2:
        s2 = [r['result']['stars'] for r in R2]
        per2 = defaultdict(list)
        for r in R2: per2[key(r['plan'])].append(r['result']['stars'])
        print(f"  {len(per2)} plans that scored 2 stars with seed 1: on re-runs 3 stars {100 * sum(1 for s in s2 if s == 3) / len(s2):.0f}%, 2 stars {100 * sum(1 for s in s2 if s == 2) / len(s2):.0f}%, 1 {100 * sum(1 for s in s2 if s == 1) / len(s2):.0f}%, 0 {100 * sum(1 for s in s2 if s == 0) / len(s2):.0f}%; plans that reached 3 stars at least once: {sum(1 for v in per2.values() if 3 in v)}/{len(per2)}")
    # frame rate comparison on the same plans and seeds 1..10
    P = sorted({key(r['plan']) for r in F if r['level'] == lv and r['kind'] == 'fps'})
    def outcome(plan, seed, fps):
        if fps == 60:
            if seed == 1: return census.get((lv, plan))
            for r in R:
                if key(r['plan']) == plan and r['seed'] == seed: return r
            return None
        for r in F:
            if r['kind'] == 'fps' and r['level'] == lv and key(r['plan']) == plan and r['seed'] == seed and r['fps'] == fps: return r
    rows = []
    for fps in (30, 60, 120):
        res = [outcome(p, s, fps) for p in P for s in range(1, 11)]
        res = [r for r in res if r and r.get('result')]
        three = sum(1 for r in res if r['result']['stars'] == 3); hit = sum(1 for r in res if r['result']['neighborHit'])
        z = st.mean(r['result']['zone'] for r in res); w = st.median(r['watchMs'] for r in res if r.get('watchMs'))
        rows.append((fps, len(res), three, hit, z, w))
    for fps, n, three, hit, z, w in rows:
        print(f"  {fps:3d} fps, {len(P)} plans x 10 seeds (n={n}): 3 stars {100 * three / n:.0f}%, neighbour hit {100 * hit / n:.0f}%, mean in zone {100 * z:.0f}%, median watch {w / 1000:.1f}s")
    # same plan and seed, different frame rate: how often does the star count change?
    ch = tot = 0
    for p in P:
        for s in range(1, 11):
            a, b, c = outcome(p, s, 30), outcome(p, s, 60), outcome(p, s, 120)
            if a and b and c:
                tot += 1; ch += len({a['result']['stars'], b['result']['stars'], c['result']['stars']}) > 1
    print(f"  same plan and seed, star count differs between 30/60/120 fps in {ch}/{tot} cases")
print()
for r in F:
    if r['kind'] != 'flash': continue
    t = [f['t'] for f in r['fires']]
    gaps = [b - a for a, b in zip(t, t[1:])]
    win = max(sum(1 for x in t if a <= x < a + 1000) for a in t)
    print(f"flash test {NAMES[r['level']]} with {len(t)} charges: gaps between flashes (ms) {[round(g) for g in gaps]}; most flashes in any 1 s window: {win}; result {r['result']['stars']} stars")
