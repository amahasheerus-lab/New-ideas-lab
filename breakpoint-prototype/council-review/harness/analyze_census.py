import json, sys, statistics as st
from collections import Counter, defaultdict
rows = [json.loads(l) for l in open(sys.argv[1])]
NAMES = ['Signal House', 'Parkside Tower', 'Twin Core']
COLS = [3, 3, 4]
def fmt(plan, level):
    side = lambda c: ['L', 'M', 'R'][c] if COLS[level] == 3 else ['L', 'l', 'r', 'R'][c]
    return ' > '.join(f"{'K' if t == 'kick' else 'C'}{f}{side(c)}" for f, c, t in plan)
errs = [r for r in rows if r.get('error') or not r.get('result')]
print(f"rows {len(rows)}, errors/no result {len(errs)}")
for lv in range(3):
    R = [r for r in rows if r['level'] == lv and r.get('result')]
    if not R: continue
    print(f"\n=== Site 0{lv + 1} {NAMES[lv]}: {len(R)} plans ===")
    for size in sorted(set(len(r['plan']) for r in R)):
        S = [r for r in R if len(r['plan']) == size]
        sc = Counter(r['result']['stars'] for r in S)
        standing = sum(1 for r in S if not r['result']['ok']); missed = sum(1 for r in S if r['result']['ok'] and r['result']['zone'] < 0.6)
        hit = sum(1 for r in S if r['result']['neighborHit'])
        print(f"  {size} charge(s): n={len(S)}  stars 0/1/2/3 = {sc[0]}/{sc[1]}/{sc[2]}/{sc[3]}  "
              f"(3-star {100 * sc[3] / len(S):.1f}%, >=1 star {100 * (len(S) - sc[0]) / len(S):.1f}%)  still standing {100 * standing / len(S):.0f}%  "
              f"missed zone {100 * missed / len(S):.0f}%  neighbour hit {100 * hit / len(S):.0f}%")
    three = [r for r in R if r['result']['stars'] == 3]
    print(f"  3-star plans: {len(three)}")
    fam = Counter()
    for r in three:
        ground = tuple(sorted(c for f, c, t in r['plan'] if f == 0)); upper = tuple(sorted((f, c) for f, c, t in r['plan'] if f > 0))
        tools = ''.join(sorted('K' if t == 'kick' else 'C' for f, c, t in r['plan']))
        fam[(ground, len(upper), tools)] += 1
    for (g, nu, tools), n in fam.most_common(12):
        print(f"     ground-floor columns cut {g} + {nu} upper cut(s), tools {tools}: {n}")
    best = sorted(three, key=lambda r: -r['result']['score'])[:5]
    for r in best: print(f"     e.g. {fmt(r['plan'], lv):28s} zone {r['result']['zone']:.2f} score {r['result']['score']}")
    if lv == 0:
        ones = [r for r in R if len(r['plan']) == 1]
        print("  every 1-charge plan that earned any star:", [(fmt(r['plan'], lv), r['result']['stars'], round(r['result']['zone'], 2)) for r in ones if r['result']['stars']])
    w = [r['watchMs'] for r in R if r.get('watchMs')]
    print(f"  watch time, hold complete -> result (page clock, 60 fps): median {st.median(w) / 1000:.1f}s, 10th-90th pct {sorted(w)[len(w) // 10] / 1000:.1f}-{sorted(w)[9 * len(w) // 10] / 1000:.1f}s (+0.5s before the results sheet)")
    if lv > 0:
        good = [r for r in R if r['result']['ok'] and r['result']['zone'] >= 0.8]
        gh = [r for r in good if r['result']['neighborHit']]
        print(f"  plans with >=80% in zone: {len(good)}; of these a neighbour counted as hit: {len(gh)} ({100 * len(gh) / max(1, len(good)):.0f}%)")
        kinds = Counter((r['hit'] or {}).get('kind') for r in gh)
        nb = Counter((r['hit'] or {}).get('nb') for r in gh)
        t = [r['hit']['simT'] for r in gh if r.get('hit')]
        ms = [r['hit']['ms'] for r in gh if r.get('hit')]
        if gh:
            print(f"     piece that triggered it: {dict(kinds)}; neighbour: {dict(nb)}")
            print(f"     sim time of the hit: median {st.median(t):.2f}s (10th-90th {sorted(t)[len(t) // 10]:.2f}-{sorted(t)[9 * len(t) // 10]:.2f}); impact speed (game units) median {st.median(ms):.2f}, threshold for big pieces 0.08")
            small = sum(1 for r in gh if r['hit'] and r['hit']['area'] <= 60)
            print(f"     hits by small blast/debris pieces (area<=60): {small}; by pieces >60 at speed < 0.35: {sum(1 for r in gh if r['hit'] and r['hit']['area'] > 60 and r['hit']['ms'] < 0.35)}")
    if lv == 2:
        for tool in ('charge', 'kick'):
            S = [r for r in R if all(t == tool for f, c, t in r['plan'])]
            k = Counter((r['hit'] or {}).get('nb') for r in S if r['result']['neighborHit'])
            print(f"  Twin Core, plans using only {tool}: n={len(S)}; neighbour hits {dict(k)}; 3-star {sum(1 for r in S if r['result']['stars'] == 3)}")
