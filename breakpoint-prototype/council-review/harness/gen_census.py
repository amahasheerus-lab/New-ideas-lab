import json, random, itertools
rng = random.Random(20261210)
LV = [dict(floors=5, cols=3), dict(floors=8, cols=3), dict(floors=7, cols=4)]
TOOLS = ['charge', 'kick']
jobs = []
def add(level, plan, tag):
    jobs.append(dict(id=f"census-L{level}-{tag}-{len(jobs)}", level=level, plan=[list(p) for p in plan], seed=1, fps=60))
def columns(l): return [(f, c) for f in range(LV[l]['floors']) for c in range(LV[l]['cols'])]
def all_plans(l, size):
    for cols in itertools.permutations(columns(l), size):
        for tools in itertools.product(TOOLS, repeat=size):
            yield [(f, c, t) for (f, c), t in zip(cols, tools)]
def sample_plans(l, size, n):
    seen = set(); cs = columns(l); out = []
    while len(out) < n:
        cols = rng.sample(cs, size); tools = [rng.choice(TOOLS) for _ in range(size)]
        key = tuple((f, c, t) for (f, c), t in zip(cols, tools))
        if key in seen: continue
        seen.add(key); out.append(list(key))
    return out
# Signal House: every plan of 1 or 2 charges (par is 2, so this covers every possible 3-star plan)
for size in (1, 2):
    for p in all_plans(0, size): add(0, p, f"s{size}")
# Parkside Tower: every plan of 1 or 2 charges, and 1000 random plans of 3 (par is 3)
for size in (1, 2):
    for p in all_plans(1, size): add(1, p, f"s{size}")
for p in sample_plans(1, 3, 1000): add(1, p, "s3")
# Twin Core: every 1-charge plan, 1000 random 2-charge plans, 1000 random 3-charge plans (par is 3)
for p in all_plans(2, 1): add(2, p, "s1")
for p in sample_plans(2, 2, 1000): add(2, p, "s2")
for p in sample_plans(2, 3, 1000): add(2, p, "s3")
json.dump(jobs, open('census.json', 'w'))
from collections import Counter
print(len(jobs), Counter((j['level'], len(j['plan'])) for j in jobs))
