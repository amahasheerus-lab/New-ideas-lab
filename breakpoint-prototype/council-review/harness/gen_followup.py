import json, random
rng = random.Random(7)
rows = [json.loads(l) for l in open('census.jsonl')]
jobs = []
def add(kind, level, plan, seed, fps):
    jobs.append(dict(id=f"{kind}-L{level}-{len(jobs)}", kind=kind, level=level, plan=plan, seed=seed, fps=fps))
for lv in range(3):
    R = [r for r in rows if r['level'] == lv and r.get('result')]
    three = [r['plan'] for r in R if r['result']['stars'] == 3]
    two = [r['plan'] for r in R if r['result']['stars'] == 2]
    three_s = rng.sample(three, min(40, len(three)))
    two_s = rng.sample(two, min(20, len(two)))
    # Reliability: does a plan that earned 3 stars once earn 3 stars again with other random numbers?
    for p in three_s:
        for seed in range(2, 12): add('rel3', lv, p, seed, 60)
    # Near misses: how often does a 2-star plan earn 3 stars on another run?
    for p in two_s:
        for seed in range(2, 12): add('rel2', lv, p, seed, 60)
    # Frame rate: same plans, same seeds, at 30 and 120 frames a second (60 is covered above)
    for p in three_s[:15]:
        for seed in range(1, 11):
            for fps in (30, 120): add('fps', lv, p, seed, fps)
# Flash rate with the most charges each budget allows (charges only, ground floor first)
add('flash', 0, [[0, 0, 'charge'], [0, 1, 'charge'], [0, 2, 'charge'], [1, 2, 'charge']], 1, 60)
add('flash', 1, [[0, 2, 'charge'], [0, 1, 'charge'], [0, 0, 'charge'], [1, 2, 'charge'], [1, 1, 'charge'], [1, 0, 'charge']], 1, 60)
add('flash', 2, [[0, 0, 'charge'], [0, 1, 'charge'], [0, 2, 'charge'], [0, 3, 'charge'], [1, 0, 'charge'], [1, 1, 'charge'], [1, 2, 'charge'], [1, 3, 'charge']], 1, 60)
json.dump(jobs, open('followup.json', 'w'))
from collections import Counter
print(len(jobs), Counter((j['kind'], j['level']) for j in jobs))
