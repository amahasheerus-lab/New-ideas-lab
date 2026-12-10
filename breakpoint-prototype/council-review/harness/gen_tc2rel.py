"""Re-runs every Twin Core plan within par that earned two or more stars, with ten new random seeds at 60 fps."""
import json, sys
from pathlib import Path
H = Path(sys.argv[1])
rows = [json.loads(l) for f in ('census.jsonl', 'twincore.jsonl') for l in open(H / f)]
best = {json.dumps(r['plan']): r['plan'] for r in rows
        if r['level'] == 2 and r.get('result') and len(r['plan']) <= 3 and r['result']['stars'] >= 2}
jobs = [{'id': f'tc2rel-{i}-{s}', 'level': 2, 'plan': p, 'seed': s, 'fps': 60}
        for i, p in enumerate(best.values()) for s in range(2, 12)]
json.dump(jobs, open(H / 'tc2rel.json', 'w'))
print(len(best), 'plans,', len(jobs), 'jobs')
