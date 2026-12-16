// Lab 4 - search evaluation harness.
//
// Measures three retrieval paths over the same six fixed queries:
//   LIKE   - local isolated Worker, real D1 (title/author substring)
//   FTS5   - local isolated Worker, real D1 + books_fts (bm25 ranking)
//   vector - deployed Worker, real Workers AI embedding + Vectorize + D1 hydration
//
// Five trials per (query, method). The first trial of each pair is recorded as
// cold (first execution of that query in the session), the remaining as warm.
// Expected relevant IDs are fixed BEFORE the run and never derived from results.
// Raw measurement goes to evidence/search/search-eval.json; the readable log to
// evidence/search/search-eval.txt. Nothing remote is written: the vector path
// only calls the read-only /api/books/semantic route.
import {spawn, spawnSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join, resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.search-eval-'));
const state = join(temp, 'state');
const wranglerBin = resolve('node_modules/wrangler/bin/wrangler.js');
const outDir = join(root, 'evidence', 'search');
// The vector path needs a deployment we own. There is deliberately no default
// URL: a foreign deployment must never be used as our evidence. Set
// SEARCH_EVAL_REMOTE=https://<our-worker>.<subdomain>.workers.dev to enable it.
const remoteBase = (process.env.SEARCH_EVAL_REMOTE ?? '').trim() || null;
const TRIALS = 5;
const VECTOR_DELAY_MS = 7000;
const output = [];
const failures = [];
let worker;

// Fixed queries and relevance labels, defined before any measurement.
// Relevance is judged against the six seeded books:
//   1 Database Systems (Alex Kim), 2 Database Design (Sarah Lee),
//   3 React Basics, 4 TypeScript Essentials, 5 Introduction to AI,
//   6 Advanced SQL (Alex Kim).
const queries = [
  {id: 'Q1', q: 'database', expected: [1, 2], note: 'two database titles'},
  {id: 'Q2', q: 'alex kim', expected: [1, 6], note: 'author of two books'},
  {id: 'Q3', q: 'sql', expected: [6], note: 'one SQL title'},
  {id: 'Q4', q: 'normalization ERD', expected: [2], note: 'concept in book 2 description'},
  {id: 'Q5', q: 'beginner relational database', expected: [1, 2], note: 'intent, no literal title match'},
  {id: 'Q6', q: 'zzznomatch', expected: [], note: 'negative control'}
];

const log = line => {
  output.push(line);
  console.log(line);
};

function runWrangler(args) {
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: temp,
    env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'},
    encoding: 'utf8',
    timeout: 180000
  });
  if (result.status !== 0) {
    throw new Error(`wrangler ${args.join(' ')} exited ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

function parseJson(text) {
  const clean = text.replace(/\u001b\[[0-9;]*m/g, '');
  const start = clean.indexOf('[');
  const end = clean.lastIndexOf(']');
  if (start === -1 || end === -1 || end < start) throw new Error(`No JSON array:\n${clean}`);
  return JSON.parse(clean.slice(start, end + 1));
}

function sqlLocal(statement) {
  const {stdout, stderr} = runWrangler([
    'd1', 'execute', 'DB', '--local', '--config', 'wrangler.eval.json',
    '--persist-to', state, `--command=${statement}`
  ]);
  const parsed = parseJson(`${stdout}\n${stderr}`);
  if (!parsed[0]?.success) throw new Error(`SQL failed: ${statement}\n${stdout}\n${stderr}`);
  return parsed[0].results ?? [];
}

async function freePort() {
  const server = createServer();
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  const port = server.address().port;
  await new Promise(res => server.close(res));
  return port;
}

async function startWorker(port) {
  const child = spawn(process.execPath, [
    wranglerBin, 'dev', '--local', '--config', 'wrangler.eval.json',
    '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state
  ], {cwd: temp, env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'}, stdio: ['ignore', 'pipe', 'pipe']});
  let text = '';
  child.stdout.on('data', chunk => { text += chunk; });
  child.stderr.on('data', chunk => { text += chunk; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(`${base}/api/health`, {signal: AbortSignal.timeout(1000)})).ok) return {child, base};
    } catch { /* not ready */ }
    await sleep(500);
  }
  child.kill();
  throw new Error(`Worker did not start\n${text}`);
}

async function stopWorker(current) {
  if (!current || current.child.exitCode !== null) return;
  current.child.kill();
  await Promise.race([new Promise(res => current.child.once('exit', res)), sleep(3000)]);
}

// One timed request. Latency covers the full HTTP round trip and body read.
async function timed(url) {
  const started = performance.now();
  const response = await fetch(url, {headers: {'Cache-Control': 'no-cache'}});
  const text = await response.text();
  const ms = performance.now() - started;
  let json = null;
  try { json = text.length > 0 ? JSON.parse(text) : null; } catch { /* keep raw */ }
  return {status: response.status, ms, json, text};
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round(value) {
  return Math.round(value * 100) / 100;
}

// Precision@k uses k as the cut-off and the expected set as the denominator for
// recall; an empty expected set makes both undefined (negative control).
function score(actual, expected, k) {
  const top = actual.slice(0, k);
  const hits = top.filter(id => expected.includes(id)).length;
  const found = actual.filter(id => expected.includes(id)).length;
  return {
    hits,
    precision: expected.length === 0 ? null : round(hits / k),
    recall: expected.length === 0 ? null : round(found / expected.length),
    cutoff: k
  };
}

const results = [];

try {
  await mkdir(outDir, {recursive: true});
  log('Lab 4 search evaluation');
  log(`Local Worker for LIKE/FTS5; vector target: ${remoteBase ?? 'Not run - SEARCH_EVAL_REMOTE is not set'}`);
  log('');

  // ---- health of the deployed target (only when we have our own deployment) ----
  if (remoteBase) {
    const health = await timed(`${remoteBase}/api/health`);
    log(`remote health: HTTP ${health.status} ${health.text.slice(0, 120)}`);
    if (health.status !== 200) throw new Error('Deployed Worker is not healthy; abort before spending AI calls.');
  }

  // ---- isolated local Worker for LIKE / FTS5 ----
  for (const name of ['src', 'public', 'migrations']) {
    await cp(join(root, name), join(temp, name), {recursive: true});
  }
  await symlink(join(root, 'node_modules'), join(temp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');

  await writeFile(join(temp, 'wrangler.eval.json'), JSON.stringify({
    name: 'bookstore-search-eval',
    main: 'src/index.ts',
    compatibility_date: '2025-11-15',
    assets: {directory: './public', binding: 'ASSETS', run_worker_first: ['/api/*', '/api']},
    d1_databases: [{
      binding: 'DB',
      database_name: 'bookstore-search-eval',
      database_id: '00000000-0000-0000-0000-000000000005',
      migrations_dir: 'migrations'
    }],
    vars: {WRITES_ENABLED: 'false', AI_INDEXING_ENABLED: 'false', MIN_SEMANTIC_SCORE: '0.6'}
  }));

  log('== prepare isolated local D1 ==');
  runWrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--config', 'wrangler.eval.json', '--persist-to', state]);
  sqlLocal(await readFile(join(root, 'sql', 'seed.sql'), 'utf8'));
  const seeded = sqlLocal('SELECT COUNT(*) AS n FROM books');
  log(`seeded books: ${JSON.stringify(seeded)}`);

  log('== query plans ==');
  const likePlan = sqlLocal(
    "EXPLAIN QUERY PLAN SELECT id, title, author FROM books " +
    "WHERE LOWER(title) LIKE '%database%' ESCAPE '!' " +
    "   OR LOWER(author) LIKE '%database%' ESCAPE '!' ORDER BY id LIMIT 10"
  );
  const ftsPlan = sqlLocal(
    "EXPLAIN QUERY PLAN SELECT b.id FROM books_fts JOIN books b ON b.id = books_fts.rowid " +
    "WHERE books_fts MATCH '\"database\"' ORDER BY bm25(books_fts), b.id LIMIT 10"
  );
  log('LIKE plan:');
  for (const row of likePlan) log(`  ${row.detail ?? JSON.stringify(row)}`);
  log('FTS5 plan:');
  for (const row of ftsPlan) log(`  ${row.detail ?? JSON.stringify(row)}`);

  const local = await startWorker(await freePort());
  worker = local;
  log(`local Worker ready at ${local.base}`);

  for (const query of queries) {
    for (const method of ['like', 'fts']) {
      const trials = [];
      const actualIds = [];
      for (let trial = 1; trial <= TRIALS; trial++) {
        const url = `${local.base}/api/books/search?q=${encodeURIComponent(query.q)}&mode=${method}`;
        const response = await timed(url);
        if (response.status !== 200) {
          failures.push(`${query.id}/${method}`);
          log(`FAIL ${query.id} ${method} trial ${trial}: HTTP ${response.status} ${response.text.slice(0, 120)}`);
          trials.push({trial, status: response.status, ms: round(response.ms), ids: []});
          continue;
        }
        const ids = (response.json?.books ?? []).map(book => book.id);
        if (trial === 1) actualIds.push(...ids);
        trials.push({trial, status: response.status, ms: round(response.ms), ids});
      }
      results.push({
        query: query.id, text: query.q, expected: query.expected, note: query.note,
        method, source: 'local Worker + local D1', actual: actualIds,
        trials, p3: score(actualIds, query.expected, 3), p5: score(actualIds, query.expected, 5)
      });
    }
  }
  await stopWorker(worker);
  worker = undefined;

  // ---- vector path on our own deployed Worker (skipped when absent) ----
  if (!remoteBase) {
    log('== vector path: Not run - no deployment of our own (SEARCH_EVAL_REMOTE unset) ==');
    for (const query of queries) {
      results.push({
        query: query.id, text: query.q, expected: query.expected, note: query.note,
        method: 'vector', source: 'Not run - no deployment configured',
        actual: [], scores: [], trials: [], notRun: true,
        p3: {hits: 0, precision: null, recall: null, cutoff: 3},
        p5: {hits: 0, precision: null, recall: null, cutoff: 5}
      });
    }
  } else {
    log('== vector path: real embedding + Vectorize (paced for AI_LIMITER 10/60) ==');
    let firstVectorCall = true;
    for (const query of queries) {
      const trials = [];
      const actualIds = [];
      const scores = [];
      for (let trial = 1; trial <= TRIALS; trial++) {
        if (!firstVectorCall) await sleep(VECTOR_DELAY_MS);
        firstVectorCall = false;
        const url = `${remoteBase}/api/books/semantic?q=${encodeURIComponent(query.q)}`;
        let response = await timed(url);
        let retried = false;
        if (response.status === 429) {
          log(`${query.id} trial ${trial}: 429 from AI_LIMITER, waiting 65 s and retrying once`);
          retried = true;
          await sleep(65000);
          response = await timed(url);
        }
        if (response.status !== 200) {
          failures.push(`${query.id}/vector`);
          log(`FAIL ${query.id} vector trial ${trial}: HTTP ${response.status} ${response.text.slice(0, 160)}`);
          trials.push({trial, status: response.status, ms: round(response.ms), ids: [], retried});
          continue;
        }
        const books = response.json?.books ?? [];
        const ids = books.map(book => book.id);
        if (trial === 1) {
          actualIds.push(...ids);
          scores.push(...books.map(book => ({id: book.id, score: round(book.score * 10000) / 10000})));
        }
        trials.push({trial, status: response.status, ms: round(response.ms), ids, retried});
        log(`${query.id} trial ${trial}: ${ids.length} ids in ${round(response.ms)} ms${retried ? ' (after 429 retry)' : ''}`);
      }
      results.push({
        query: query.id, text: query.q, expected: query.expected, note: query.note,
        method: 'vector', source: 'deployed Worker + Workers AI + Vectorize',
        actual: actualIds, scores,
        trials, p3: score(actualIds, query.expected, 3), p5: score(actualIds, query.expected, 5)
      });
    }
  }

  // ---- markdown summary ----
  log('');
  log('## Summary (median of 5 trials, cold = trial 1, warm = median of trials 2-5)');
  log('| Query | Method | Actual IDs | Cold ms | Median ms | Warm median ms | P@3 | P@5 | Recall |');
  log('|---|---|---|---|---|---|---|---|---|');
  for (const row of results) {
    if (row.notRun) {
      log(`| ${row.query} \`${row.text}\` | ${row.method} | Not run | - | - | - | - | - | - |`);
      continue;
    }
    const all = row.trials.map(trial => trial.ms);
    const warm = row.trials.slice(1).map(trial => trial.ms);
    const p3 = row.p3.precision === null ? 'n/a' : row.p3.precision;
    const p5 = row.p5.precision === null ? 'n/a' : row.p5.precision;
    const recall = row.p5.recall === null ? 'n/a' : row.p5.recall;
    log(`| ${row.query} \`${row.text}\` | ${row.method} | ${row.actual.join(', ') || '(none)'} | ${all[0]} | ${round(median(all))} | ${round(median(warm))} | ${p3} | ${p5} | ${recall} |`);
  }
  const byMethod = {};
  for (const row of results) {
    const all = row.trials.map(trial => trial.ms);
    byMethod[row.method] ??= [];
    byMethod[row.method].push(...all);
  }
  log('');
  for (const [method, values] of Object.entries(byMethod)) {
    if (values.length === 0) {
      log(`${method}: Not run - no deployment of our own (SEARCH_EVAL_REMOTE unset)`);
      continue;
    }
    log(`${method}: n=${values.length}, median ${round(median(values))} ms, min ${round(Math.min(...values))}, max ${round(Math.max(...values))}`);
  }
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
} finally {
  if (worker) await stopWorker(worker);
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  await mkdir(outDir, {recursive: true});
  await writeFile(join(outDir, 'search-eval.txt'), `${output.join('\n')}\n`, 'utf8');
  await writeFile(join(outDir, 'search-eval.json'), JSON.stringify({
    generatedAt: new Date().toISOString(),
    remoteBase, trials: TRIALS, vectorDelayMs: VECTOR_DELAY_MS,
    queries, results, failures
  }, null, 2), 'utf8');
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failures.length > 0) process.exitCode = 1;
