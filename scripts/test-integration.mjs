// Local-only isolated runtime for Lab 1 and Lab 2.
//
// Phase A starts the Worker with WRITES_ENABLED=false and runs the read-only
// suites plus the write-guard suite. Phase B starts a second Worker with
// WRITES_ENABLED=true on the same isolated D1 state and runs the purchase,
// FTS and concurrency suites. Both Workers are stopped before the CLI asserts
// the final database state, so no CLI process reads a live database.
import {spawn} from 'node:child_process';
import {mkdtemp, rm, cp, symlink, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {resolve, join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.integration-'));
const state = join(temp, 'state');
const resultsFile = join(temp, 'lab2-results.jsonl');
const wranglerBin = resolve('node_modules/wrangler/bin/wrangler.js');
const vitestBin = resolve('node_modules/vitest/vitest.mjs');
const env = {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'};
let worker;
let failed = false;

try {
  for (const name of ['src', 'public', 'migrations', 'tests']) {
    await cp(join(root, name), join(temp, name), {recursive: true});
  }
  await symlink(join(root, 'node_modules'), join(temp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  await writeFile(resultsFile, '', 'utf8');

  // A fixed, local-only config: never inherit remote resources or .dev.vars.
  const source = JSON.parse(await readFile(join(root, 'wrangler.jsonc'), 'utf8'));
  const base = {
    name: 'bookstore-integration',
    main: 'src/index.ts',
    compatibility_date: source.compatibility_date,
    assets: source.assets,
    d1_databases: [{
      binding: 'DB',
      database_name: 'bookstore-test',
      database_id: '00000000-0000-0000-0000-000000000001',
      migrations_dir: 'migrations'
    }]
  };
  const configFalse = {...base, vars: {WRITES_ENABLED: 'false'}};
  const configTrue = {...base, vars: {WRITES_ENABLED: 'true'}};
  // Lab 3 fake-adapter Worker: never deployed, never remote. AI, Vectorize,
  // Queue and the rate limiter are replaced in tests/workers/lab3-worker.ts.
  const configLab3 = {
    ...base,
    name: 'bookstore-integration-lab3',
    main: 'tests/workers/lab3-worker.ts',
    vars: {
      WRITES_ENABLED: 'true',
      AI_INDEXING_ENABLED: 'true',
      MIN_SEMANTIC_SCORE: '0.5'
    }
  };
  await writeFile(join(temp, 'wrangler.false.json'), JSON.stringify(configFalse));
  await writeFile(join(temp, 'wrangler.true.json'), JSON.stringify(configTrue));
  await writeFile(join(temp, 'wrangler.lab3.json'), JSON.stringify(configLab3));

  // Prepare the isolated database before any Worker starts serving tests.
  await wrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--config', 'wrangler.false.json', '--persist-to', state], temp);
  // `--file` is broken on newer Node runtimes with Wrangler 4.50.0
  // (ERR_INVALID_STATE), so the same SQL text is passed with `--command=`.
  for (const fixture of [
    'sql/seed.sql',
    'tests/fixtures/lab1-limit.sql',
    'tests/fixtures/lab2-purchase.sql',
    'sql/seed-lab3.sql',
    'tests/fixtures/lab3-extension.sql'
  ]) {
    await wrangler([
      'd1', 'execute', 'DB', '--local', '--config', 'wrangler.false.json', '--persist-to', state,
      `--command=${await readFile(join(root, fixture), 'utf8')}`
    ], temp);
  }

  console.log('== Phase A: WRITES_ENABLED=false ==');
  const phaseA = await startWorker('wrangler.false.json');
  worker = phaseA.child;
  failed = (await runVitest(phaseA.base, [
    'tests/integration/starter.test.ts',
    'tests/integration/write-guard.test.ts',
    'tests/integration/catalog.test.ts'
  ])) !== 0 || failed;
  await stopWorker(worker);
  worker = undefined;

  console.log('== Phase B: WRITES_ENABLED=true ==');
  const phaseB = await startWorker('wrangler.true.json');
  worker = phaseB.child;
  failed = (await runVitest(phaseB.base, [
    'tests/integration/orders.test.ts',
    'tests/integration/search-fts.test.ts',
    'tests/concurrency/purchase-concurrency.test.ts'
  ])) !== 0 || failed;
  await stopWorker(worker);
  worker = undefined;

  // Lab 2 assertions run before Lab 3 fixtures add orders, so their committed
  // request-key accounting remains exact.
  console.log('== D1 assertions after the Lab 1/2 Workers stopped ==');
  const assertCode = await runNode([
    resolve(root, 'scripts', 'assert-lab2-db.mjs'),
    `--state=${state}`,
    `--results=${resultsFile}`,
    `--config=wrangler.true.json`,
    `--evidence=${join(root, 'evidence', 'tests', 'lab2-db-assertions.txt')}`
  ], temp);
  failed = assertCode !== 0 || failed;

  // Status fixtures add orders 900/901, so they are applied only after the
  // Lab 2 request-key accounting has been asserted.
  await wrangler([
    'd1', 'execute', 'DB', '--local', '--config', 'wrangler.lab3.json', '--persist-to', state,
    `--command=${await readFile(join(root, 'tests/fixtures/lab3-status.sql'), 'utf8')}`
  ], temp);

  console.log('== Phase C: WRITES_ENABLED=true, fake AI/Vectorize/Queue ==');
  const phaseC = await startWorker('wrangler.lab3.json');
  worker = phaseC.child;
  failed = (await runVitest(phaseC.base, [
    'tests/integration/events.test.ts',
    'tests/integration/status.test.ts',
    'tests/integration/extension.test.ts',
    'tests/integration/semantic.test.ts',
    'tests/integration/rag.test.ts'
  ])) !== 0 || failed;
  await stopWorker(worker);
  worker = undefined;

  console.log('== D1 assertions after all Workers stopped ==');
  const lab3AssertCode = await runNode([
    resolve(root, 'scripts', 'assert-lab3-db.mjs'),
    `--state=${state}`,
    `--config=wrangler.lab3.json`,
    `--evidence=${join(root, 'evidence', 'tests', 'lab3-db-assertions.txt')}`
  ], temp);
  failed = lab3AssertCode !== 0 || failed;
} finally {
  if (worker && worker.exitCode === null) {
    worker.kill();
    await Promise.race([new Promise(res => worker.once('exit', res)), sleep(2500)]);
  }
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failed) process.exitCode = 1;

async function startWorker(config) {
  const url = await freeUrl();
  const port = new URL(url).port;
  const child = spawn(process.execPath, [
    wranglerBin, 'dev', '--local', '--config', config,
    '--ip', '127.0.0.1', '--port', port, '--persist-to', state
  ], {cwd: temp, env, stdio: 'inherit'});
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(`${url}/api/health`, {signal: AbortSignal.timeout(1000)})).ok) {
        return {child, base: url};
      }
    } catch { /* not ready */ }
    await sleep(500);
  }
  throw new Error(`Local Worker (${config}) did not start or D1 health failed`);
}

async function stopWorker(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([new Promise(res => child.once('exit', res)), sleep(3000)]);
}

function runVitest(base, files) {
  const child = spawn(process.execPath, [
    vitestBin, 'run', '--config', 'vitest.integration.config.ts', ...files
  ], {
    cwd: root,
    env: {...env, TEST_BASE_URL: base, TEST_RESULTS_FILE: resultsFile},
    stdio: 'inherit'
  });
  return new Promise((res, rej) => {
    child.once('error', rej);
    child.once('exit', code => res(code ?? 1));
  });
}

function runNode(args, cwd) {
  const child = spawn(process.execPath, args, {cwd, env, stdio: 'inherit'});
  return new Promise((res, rej) => {
    child.once('error', rej);
    child.once('exit', code => res(code ?? 1));
  });
}

async function freeUrl() {
  const server = createServer();
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  const port = server.address().port;
  await new Promise(res => server.close(res));
  return `http://127.0.0.1:${port}`;
}

function wrangler(args, cwd) {
  const child = spawn(process.execPath, [wranglerBin, ...args], {cwd, env, stdio: 'inherit'});
  return new Promise((res, rej) => {
    child.once('error', rej);
    child.once('exit', code => code === 0 ? res() : rej(new Error(`wrangler ${args[0]} ${args[1]} exited with ${code}`)));
  });
}
