"""Twin Core follow-up to the census: every 2-charge plan the census did not run, every 3-charge plan
that uses only the two lowest floors, and every order and tool mix of the four ground-floor columns."""
import json, itertools
TOOLS = ['charge', 'kick']
FLOORS, COLS = 7, 4
done = {json.dumps(j['plan']) for j in json.load(open('census.json')) if j['level'] == 2}
jobs = []
def add(tag, cols, tools):
    plan = [[f, c, t] for (f, c), t in zip(cols, tools)]
    if json.dumps(plan) in done: return
    jobs.append(dict(id=f"tc-{tag}-{len(jobs)}", level=2, plan=plan, seed=1, fps=60))
def every(tag, columns, size):
    for cols in itertools.permutations(columns, size):
        for tools in itertools.product(TOOLS, repeat=size): add(tag, cols, tools)
every('s2', [(f, c) for f in range(FLOORS) for c in range(COLS)], 2)
every('s3low', [(f, c) for f in range(2) for c in range(COLS)], 3)
every('s4ground', [(0, c) for c in range(COLS)], 4)
json.dump(jobs, open('twincore.json', 'w'))
print(len(jobs), 'jobs')
