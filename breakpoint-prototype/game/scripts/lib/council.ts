/** Reads the council's recorded runs (council-review/data/*.jsonl.gz). */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';
import {GAME_DIR} from './chromium.ts';
import type {PlanStep} from '../../src/compat/prototype.ts';

export const DATA_DIR = path.resolve(GAME_DIR, '../council-review/data');
export const SOURCES = ['census', 'followup', 'twincore', 'tc2rel'] as const;

export interface CouncilRow {
  id: string;
  kind?: string;
  level: number;
  plan: PlanStep[];
  seed: number;
  fps: number;
  result: Record<string, unknown> | null;
  fires: Record<string, unknown>[];
  hit: Record<string, unknown> | null;
  holdMs: number | null;
  watchMs: number | null;
  error?: string;
  source: string;
}

export function readCouncilRows(): CouncilRow[] {
  const rows: CouncilRow[] = [];
  for (const source of SOURCES) {
    const text = gunzipSync(readFileSync(path.join(DATA_DIR, `${source}.jsonl.gz`))).toString('utf8');
    for (const line of text.split('\n')) if (line.trim()) rows.push({...JSON.parse(line), source});
  }
  return rows;
}
