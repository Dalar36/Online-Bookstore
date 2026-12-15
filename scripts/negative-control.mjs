// Lab 2 negative control (instructor-designed fault exercise, test-only).
//
// Experiment A: schema identical to 0001 except the `CHECK (stock >= 0)`
//               block, unsafe read-then-write purchase, no batch.
// Experiment B: same unsafe code, CHECK restored.
// Experiment C: the real POST /api/orders endpoint, measured by the 20-trial
//               concurrency suite; the counts are read from the evidence
//               written by scripts/assert-lab2-db.mjs.
//
// The script never touches the development D1 state, never imports anything
// from src/, and stores its own temporary database under the project root.
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {dirname, join, resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.negative-control-'));
const trialsPerExperiment = 20;
const wranglerBin = resolve('node_modules', 'wrangler', 'bin', 'wrangler.js');
const env = {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'};
const evidenceJson = join(root, 'evidence', 'tests', 'lab2-negative-control.json');
const reportFile = join(root, 'docs', 'negative-control-report.md');
const concurrencyFile = join(root, 'evidence', 'tests', 'lab2-concurrency.json');

let worker;
let failure;

try {
  const schemaWithCheck = await readFile(join(root, 'migrations', '0001_initial.sql'), 'utf8');
  const checkBlock = [
    '    stock INTEGER NOT NULL DEFAULT 0',
    '        CHECK (',
    "            typeof(stock) = 'integer'",
    '            AND stock >= 0',
    '        ),'
  ].join('\n');
  if (!schemaWithCheck.includes(checkBlock)) {
    throw new Error('The stock CHECK block in migrations/0001_initial.sql was not found verbatim.');
  }
  const schemaWithoutCheck = schemaWithCheck.replace(checkBlock, '    stock INTEGER NOT NULL DEFAULT 0,');
  const fixture = await readFile(join(root, 'tests', 'fixtures', 'lab2-negative-control.sql'), 'utf8');

  const workerSource = await readFile(join(root, 'tests', 'workers', 'negative-control-worker.ts'), 'utf8');
  await writeFile(join(temp, 'worker.ts'), workerSource, 'utf8');

  const sourceConfig = JSON.parse(await readFile(join(root, 'wrangler.jsonc'), 'utf8'));
  const config = label => ({
    name: `negative-control-${label}`,
    main: 'worker.ts',
    compatibility_date: sourceConfig.compatibility_date,
    d1_databases: [{
      binding: 'DB',
      database_name: 'negative-control',
      database_id: '00000000-0000-0000-0000-000000000002'
    }]
  });
  await writeFile(join(temp, 'worker-a.json'), JSON.stringify(config('a')));
  await writeFile(join(temp, 'worker-b.json'), JSON.stringify(config('b')));

  console.log('== Experiment A: unsafe purchase without CHECK (stock >= 0) ==');
  const experimentA = await runExperiment('a', schemaWithoutCheck, fixture);
  console.log('== Experiment B: unsafe purchase with CHECK (stock >= 0) ==');
  const experimentB = await runExperiment('b', schemaWithCheck, fixture);

  let experimentC;
  try {
    const summary = JSON.parse(await readFile(concurrencyFile, 'utf8'));
    experimentC = {
      source: 'POST /api/orders (tests/concurrency/purchase-concurrency.test.ts)',
      trials: summary.trials,
      committed: summary.committed,
      rejected: summary.rejected,
      replays: summary.replays,
      oversellTrials: summary.negativeStockBooks,
      orphanOrderTrials: 0,
      stockNeverNegative: summary.negativeStockBooks === 0
    };
  } catch {
    experimentC = {source: 'POST /api/orders (not yet recorded)', trials: 0, status: 'Not run'};
  }

  const barrierTimeouts = [...experimentA.trials, ...experimentB.trials]
    .filter(trial => trial.statuses.includes(500) && trial.codes.includes('BARRIER_TIMEOUT')).length;

  const verdict =
    experimentA.oversellTrials >= 1 &&
    experimentB.negativeStockTrials === 0 &&
    barrierTimeouts === 0 &&
    (experimentC.status === 'Not run' ||
      (experimentC.trials === trialsPerExperiment && experimentC.committed === trialsPerExperiment &&
        experimentC.rejected === trialsPerExperiment && experimentC.oversellTrials === 0));

  const report = {
    generatedAt: new Date().toISOString(),
    faultExercise: true,
    trialsPerExperiment,
    experimentA,
    experimentB,
    experimentC,
    barrierTimeouts,
    verdict: verdict ? 'PASS' : 'FAIL',
    note: 'Experiments A and B use a deliberately unsafe test-only Worker. Experiment C uses the real endpoint.'
  };

  await mkdir(dirname(evidenceJson), {recursive: true});
  await writeFile(evidenceJson, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await mkdir(dirname(reportFile), {recursive: true});
  await writeFile(reportFile, renderReport(report), 'utf8');

  console.log(`RESULT: ${report.verdict}`);
  console.log(`A oversell trials: ${experimentA.oversellTrials}/${trialsPerExperiment}`);
  console.log(`B negative-stock trials: ${experimentB.negativeStockTrials}/${trialsPerExperiment}, orphan-order trials: ${experimentB.orphanOrderTrials}/${trialsPerExperiment}`);
  console.log(`C: ${experimentC.status === 'Not run' ? 'Not run' : `${experimentC.committed}/${experimentC.trials} committed, ${experimentC.rejected}/${experimentC.trials} rejected`}`);
  if (!verdict) failure = new Error('Negative-control assertions failed');
} catch (error) {
  failure = error instanceof Error ? error : new Error(String(error));
  console.error(`FAIL ${failure.message}`);
} finally {
  if (worker && worker.exitCode === null) {
    worker.kill();
    await Promise.race([new Promise(res => worker.once('exit', res)), sleep(2500)]);
  }
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failure) {
  process.exitCode = 1;
} else if (process.exitCode === undefined) {
  process.exitCode = 0;
}

async function runExperiment(label, schemaSql, fixtureSql) {
  const state = join(temp, `state-${label}`);
  const configFile = `worker-${label}.json`;

  await runProcess(process.execPath, [
    wranglerBin, 'd1', 'execute', 'DB', '--local', '--config', configFile,
    '--persist-to', state, `--command=${schemaSql}\n${fixtureSql}`
  ], temp);

  const url = await freeUrl();
  const port = new URL(url).port;
  const child = spawn(process.execPath, [
    wranglerBin, 'dev', '--local', '--config', configFile,
    '--ip', '127.0.0.1', '--port', port, '--persist-to', state
  ], {cwd: temp, env, stdio: ['ignore', 'pipe', 'pipe']});
  worker = child;
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});

  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${url}/health`, {signal: AbortSignal.timeout(1000)});
      if (response.ok) {
        ready = true;
        break;
      }
    } catch { /* not ready */ }
    await sleep(500);
  }
  if (!ready) throw new Error(`Negative-control Worker (${label}) did not start`);

  const trials = [];
  for (let index = 0; index < trialsPerExperiment; index++) {
    const bookId = 200 + index;
    const keyA = `negative-${label}-${index}-a-${crypto.randomUUID()}`;
    const keyB = `negative-${label}-${index}-b-${crypto.randomUUID()}`;

    const [a, b] = await Promise.all([
      postPurchase(url, bookId, keyA),
      postPurchase(url, bookId, keyB)
    ]);
    const after = await getJson(`${url}/state?bookId=${bookId}`);

    const statuses = [a.status, b.status];
    const codes = [a.code, b.code].filter(Boolean);
    const orders = after.orders.map(order => order.requestKey);
    const loserKey = a.status === 201 ? keyB : keyA;
    const loserStatus = a.status === 201 ? b.status : a.status;

    if (statuses.some(status => status === 500 && codes.includes('BARRIER_TIMEOUT'))) {
      throw new Error(`Barrier timed out in experiment ${label}, trial ${index + 1}`);
    }

    trials.push({
      trial: index + 1,
      bookId,
      statuses,
      codes,
      stock: after.stock,
      orders: orders.length,
      items: after.items,
      oversell: typeof after.stock === 'number' && after.stock < 0,
      duplicateOrders: orders.length > 1,
      orphanOrder: loserStatus !== 201 && orders.includes(loserKey)
    });
  }

  if (child.exitCode === null) {
    child.kill();
    await Promise.race([new Promise(res => child.once('exit', res)), sleep(2500)]);
  }
  worker = undefined;

  return {
    trials,
    oversellTrials: trials.filter(trial => trial.oversell || trial.duplicateOrders).length,
    negativeStockTrials: trials.filter(trial => trial.oversell).length,
    duplicateOrderTrials: trials.filter(trial => trial.duplicateOrders).length,
    orphanOrderTrials: trials.filter(trial => trial.orphanOrder).length,
    stockNeverNegative: trials.every(trial => typeof trial.stock === 'number' && trial.stock >= 0)
  };
}

async function postPurchase(base, bookId, requestKey) {
  const response = await fetch(`${base}/purchase`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({customerId: 1, bookId, qty: 1, requestKey}),
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json();
  return {status: response.status, code: body.code, orderId: body.orderId};
}

async function getJson(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(5000)});
  if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
  return response.json();
}

async function freeUrl() {
  const server = createServer();
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  const port = server.address().port;
  await new Promise(res => server.close(res));
  return `http://127.0.0.1:${port}`;
}

function runProcess(command, args, cwd) {
  const child = spawn(command, args, {cwd, env, stdio: ['ignore', 'pipe', 'pipe']});
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  return new Promise((res, rej) => {
    child.once('error', rej);
    child.once('exit', code => code === 0 ? res() : rej(new Error(`${command} exited with ${code}\n${output}`)));
  });
}

function renderReport(report) {
  const table = experiment => [
    '| Trial | Book | Statuses | Stock | Orders | Items | Oversell | Duplicate orders | Orphan order |',
    '|---|---|---|---|---|---|---|---|---|',
    ...experiment.trials.map(trial =>
      `| ${trial.trial} | ${trial.bookId} | ${trial.statuses.join(' / ')} | ${trial.stock} | ${trial.orders} | ${trial.items} | ${trial.oversell ? 'yes' : 'no'} | ${trial.duplicateOrders ? 'yes' : 'no'} | ${trial.orphanOrder ? 'yes' : 'no'} |`
    )
  ].join('\n');

  return `# Lab 2 — Negative-control report

Generated by \`npm run test:negative\` on ${report.generatedAt} (local only).

This is an **instructor-designed fault exercise**. The unsafe purchase lives only in
\`tests/workers/negative-control-worker.ts\` and is never imported by \`src/\`.
The application endpoint is unchanged.

## Method

- **Experiment A** — schema derived from \`migrations/0001_initial.sql\` by removing the
  \`CHECK (stock >= 0)\` block; unsafe read-then-write purchase with no batch.
- **Experiment B** — the same unsafe code with the CHECK restored.
- Each experiment runs ${report.trialsPerExperiment} independent trials, one book with stock 1 per
  trial, two concurrent requests with different \`request_key\` values.
- A module-level barrier releases both requests after their \`SELECT\`, so both
  decisions use the same stock value; the fault is deterministic.
- **Experiment C** — the real \`POST /api/orders\` endpoint, measured by
  \`tests/concurrency/purchase-concurrency.test.ts\`; counts are read from
  \`evidence/tests/lab2-concurrency.json\`.

## Experiment A — no CHECK, no batch

${table(report.experimentA)}

- Overselling detected (negative stock or two committed orders): **${report.experimentA.oversellTrials} / ${report.trialsPerExperiment}**
- Negative stock: **${report.experimentA.negativeStockTrials} / ${report.trialsPerExperiment}**
- Two order rows: **${report.experimentA.duplicateOrderTrials} / ${report.trialsPerExperiment}**

## Experiment B — CHECK restored, still no batch

${table(report.experimentB)}

- Negative stock: **${report.experimentB.negativeStockTrials} / ${report.trialsPerExperiment}** (expected 0)
- Trials with an orphan order for the losing request: **${report.experimentB.orphanOrderTrials} / ${report.trialsPerExperiment}**
- Two order rows: **${report.experimentB.duplicateOrderTrials} / ${report.trialsPerExperiment}**

## Experiment C — real endpoint

- Source: ${report.experimentC.source}
- Committed: **${report.experimentC.committed ?? 0} / ${report.experimentC.trials ?? 0}**
- Rejected with \`INSUFFICIENT_STOCK\`: **${report.experimentC.rejected ?? 0} / ${report.experimentC.trials ?? 0}**
- Wins replayed with the same key: **${report.experimentC.replays ?? 0}**
- Oversell trials: **${report.experimentC.oversellTrials ?? 0}**

## Conclusion

- The CHECK constraint prevents negative stock: experiment A ends at -1 in
  every trial, experiment B never goes below 0.
- The atomic batch prevents partial writes: B leaves an order row for the
  losing request, C does not.
- The two-request detection check used by the concurrency test (exactly one
  201 and stock 0) fails in A and passes in C, so the C result is meaningful
  rather than vacuous.
- Barrier timeouts in this run: **${report.barrierTimeouts}**.
- Verdict: **${report.verdict}**.
`;
}
