/** Browser bundle entry for scripts/verify-prototype.ts: exposes the replay on globalThis. */
import {runPrototypeJob} from './prototype.ts';
import {runPlan} from '../sim/run.ts';

(globalThis as unknown as {BP: unknown}).BP = {runPrototypeJob, runPlan};
