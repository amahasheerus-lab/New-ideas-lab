/** Runs plan jobs under Bun (JavaScriptCore): bun scripts/lib/bun-runner.ts <jobs.json> prints outcomes as JSON. */
import {readFileSync} from 'node:fs';
import {runJob} from '../../test/lib/run-job.ts';
import {mathChecksums} from '../../test/lib/mathsum.ts';
import type {PlanJob} from '../../test/lib/pool.ts';

const jobs: PlanJob[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const g = globalThis as {Bun?: {version: string}; process: NodeJS.Process};
console.log(JSON.stringify({engine: `Bun ${g.Bun?.version} (JavaScriptCore ${process.versions.webkit ?? '?'})`, checksums: mathChecksums(), outcomes: jobs.map(runJob)}));
