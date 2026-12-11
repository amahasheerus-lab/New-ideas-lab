import {parentPort} from 'node:worker_threads';
import {runJob} from './run-job.ts';
import type {PlanJob} from './pool.ts';

parentPort!.on('message', (jobs: PlanJob[]) => {
  parentPort!.postMessage(jobs.map(runJob));
});
