import {appendFileSync} from 'node:fs';

// One JSONL record per observable outcome. The isolated Worker phases stop
// before scripts/assert-lab2-db.mjs reads these records, so the script can
// verify D1 without concurrent CLI access.
export type Lab2Result = {
  suite: 'write-guard' | 'orders' | 'search-fts' | 'concurrency';
  requestKey: string;
  bookId: number;
  qty: number;
  status: number;
  code?: string | null;
  orderId?: number | null;
};

export function recordResult(result: Lab2Result): void {
  const file = process.env.TEST_RESULTS_FILE;
  if (!file) return;
  appendFileSync(file, `${JSON.stringify(result)}\n`, 'utf8');
}
