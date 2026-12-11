/** Bundle entry for running plan jobs inside another engine (Chromium page or Bun). */
import {runJob} from '../../test/lib/run-job.ts';
import {mathChecksums} from '../../test/lib/mathsum.ts';

(globalThis as unknown as {BP: unknown}).BP = {runJob, mathChecksums};
