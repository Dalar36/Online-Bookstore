// Lab 3 — direct HTTP checks against isolated local Workers.
//
// Starts a writes-disabled Worker for the write guard, then the fake-adapter
// Lab 3 Worker for status, semantic, RAG, rate-limit and extension responses.
// AI/Vectorize/Queue are deterministic fakes and are labelled as such. Nothing
// touches a remote resource.
import {spawn, spawnSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join, resolve, dirname} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.lab3-api-'));
const state = join(temp, 'state');
const wranglerBin = resolve('node_modules/wrangler/bin/wrangler.js');
const evidenceFile = join(root, 'evidence', 'api', 'lab3-api-check.txt');
const output = [];
const failures = [];
let worker;

const log = line => {
  output.push(line);
  console.log(line);
};

const check = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) log(`PASS ${name}: ${a}`);
  else {
    log(`FAIL ${name}: expected ${e}, got ${a}`);
    failures.push(name);
  }
};

function run(args) {
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: temp,
    env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'},
    encoding: 'utf8',
    timeout: 120000
  });
  if (result.status !== 0) {
    throw new Error(`wrangler ${args.join(' ')} exited ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

async function freePort() {
  const server = createServer();
  await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
  const port = server.address().port;
  await new Promise(res => server.close(res));
  return port;
}

async function startWorker(config, port) {
  const child = spawn(process.execPath, [
    wranglerBin, 'dev', '--local', '--config', config,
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
  throw new Error(`Worker ${config} did not start\n${text}`);
}

async function stopWorker(current) {
  if (!current || current.child.exitCode !== null) return;
  current.child.kill();
  await Promise.race([new Promise(res => current.child.once('exit', res)), sleep(3000)]);
}

async function call(base, path, init) {
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  let json = null;
  try { json = text.length > 0 ? JSON.parse(text) : null; } catch { /* raw only */ }
  log(`${init?.method ?? 'GET'} ${path} -> ${response.status}`);
  log(text.length > 700 ? `${text.slice(0, 700)}…` : text);
  return {status: response.status, text, json};
}

const postJson = (base, path, body) => call(base, path, {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify(body)
});

const expectStatus = (name, response, status, code = null) => {
  check(name, {status: response.status, code: response.json?.error?.code ?? null}, {status, code});
};

try {
  await mkdir(join(root, 'evidence', 'api'), {recursive: true});
  log('Lab 3 API check — local isolated Workers, fake AI/Vectorize/Queue adapters');
  for (const name of ['src', 'public', 'migrations', 'tests']) {
    await cp(join(root, name), join(temp, name), {recursive: true});
  }
  await symlink(join(root, 'node_modules'), join(temp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');

  const assets = {directory: './public', binding: 'ASSETS', run_worker_first: ['/api/*', '/api']};
  const d1 = [{
    binding: 'DB',
    database_name: 'bookstore-lab3-api',
    database_id: '00000000-0000-0000-0000-000000000004',
    migrations_dir: 'migrations'
  }];
  const base = {name: 'bookstore-lab3-api', compatibility_date: '2025-11-15', assets, d1_databases: d1};
  await writeFile(join(temp, 'wrangler.false.json'), JSON.stringify({
    ...base, main: 'src/index.ts',
    vars: {WRITES_ENABLED: 'false', AI_INDEXING_ENABLED: 'false', MIN_SEMANTIC_SCORE: '0.6'}
  }));
  await writeFile(join(temp, 'wrangler.lab3.json'), JSON.stringify({
    ...base,
    name: 'bookstore-lab3-api-fake',
    main: 'tests/workers/lab3-worker.ts',
    vars: {WRITES_ENABLED: 'true', AI_INDEXING_ENABLED: 'true', MIN_SEMANTIC_SCORE: '0.6'}
  }));

  log('== Prepare isolated D1 ==');
  run(['d1', 'migrations', 'apply', 'DB', '--local', '--config', 'wrangler.lab3.json', '--persist-to', state]);
  for (const fixture of [
    'sql/seed.sql',
    'sql/seed-lab3.sql',
    'tests/fixtures/lab3-status.sql',
    'tests/fixtures/lab3-extension.sql'
  ]) {
    run(['d1', 'execute', 'DB', '--local', '--config', 'wrangler.lab3.json', '--persist-to', state,
      `--command=${await readFile(join(root, fixture), 'utf8')}`]);
  }

  log('== Writes-disabled Worker ==');
  const disabled = await startWorker('wrangler.false.json', await freePort());
  worker = disabled;
  expectStatus('write guard blocks purchase', await postJson(disabled.base, '/api/orders',
    {customerId: 1, bookId: 1, qty: 1, requestKey: 'lab3-guard-order'}), 403, 'WRITES_DISABLED');
  expectStatus('write guard blocks course link', await postJson(disabled.base, '/api/courses/1/books',
    {bookId: 2}), 403, 'WRITES_DISABLED');
  expectStatus('write guard blocks reindex', await postJson(disabled.base, '/api/dev/reindex', {}), 403, 'WRITES_DISABLED');
  check('read-only course books still work', (await call(disabled.base, '/api/courses/1/books')).status, 200);
  await stopWorker(worker);
  worker = undefined;

  log('== Fake-adapter Worker ==');
  const lab3 = await startWorker('wrangler.lab3.json', await freePort());
  worker = lab3;
  const {base: url} = lab3;

  log('-- status --');
  expectStatus('status pending', await call(url, '/api/orders/900/status', {headers: {'X-Request-Key': 'lab3-status-pending'}}), 200);
  check('status pending body', (await call(url, '/api/orders/900/status', {headers: {'X-Request-Key': 'lab3-status-pending'}})).json,
    {status: 'pending'});
  check('status processed body', (await call(url, '/api/orders/901/status', {headers: {'X-Request-Key': 'lab3-status-processed'}})).json,
    {status: 'processed'});
  const wrong = await call(url, '/api/orders/900/status', {headers: {'X-Request-Key': 'wrong'}});
  const missing = await call(url, '/api/orders/900/status');
  const unknown = await call(url, '/api/orders/99999/status', {headers: {'X-Request-Key': 'lab3-status-pending'}});
  const malformed = await call(url, '/api/orders/abc/status', {headers: {'X-Request-Key': 'lab3-status-pending'}});
  for (const response of [wrong, missing, unknown, malformed]) expectStatus('status rejected', response, 404, 'ORDER_NOT_FOUND');
  check('status 404 bodies are identical', new Set([wrong, missing, unknown, malformed].map(r => r.text)).size, 1);

  log('-- semantic --');
  expectStatus('semantic empty query', await call(url, '/api/books/semantic?q='), 400, 'INVALID_INPUT');
  await postJson(url, '/api/test/reset', {});
  await postJson(url, '/api/test/config', {
    matches: [{id: '2', score: 0.91}, {id: '999', score: 0.88}, {id: '1', score: 0.85}, {id: 'invalid', score: 0.8}]
  });
  const semantic = await call(url, '/api/books/semantic?q=relational%20database');
  check('semantic ranked ids', semantic.json?.books?.map(book => book.id), [2, 1]);
  check('semantic drops missing vector 999', semantic.json?.books?.some(book => book.id === 999), false);
  await postJson(url, '/api/test/config', {embedError: true});
  expectStatus('semantic dependency failure', await call(url, '/api/books/semantic?q=database'), 503, 'DEPENDENCY_UNAVAILABLE');

  log('-- recommendations --');
  await postJson(url, '/api/test/reset', {});
  await postJson(url, '/api/test/config', {matches: []});
  const noMatch = await postJson(url, '/api/recommendations', {question: 'nothing here'});
  expectStatus('recommendation no-match is 200', noMatch, 200);
  check('recommendation no-match body', noMatch.json, {answer: 'No relevant verified books found.', books: []});
  await postJson(url, '/api/test/config', {
    matches: [{id: '2', score: 0.9}],
    genResponse: JSON.stringify({
      answer: 'Verified suggestion.',
      recommendations: [{bookId: 2, reason: 'Fits the question.'}, {bookId: 999, reason: 'Unknown.'}]
    })
  });
  const rag = await postJson(url, '/api/recommendations', {question: 'database design'});
  check('recommendation keeps only verified ids', rag.json?.books?.map(book => book.id), [2]);
  await postJson(url, '/api/test/config', {genError: true});
  expectStatus('recommendation dependency failure', await postJson(url, '/api/recommendations', {question: 'database'}),
    503, 'DEPENDENCY_UNAVAILABLE');

  log('-- rate limit --');
  await postJson(url, '/api/test/reset', {});
  await postJson(url, '/api/test/config', {matches: [{id: '1', score: 0.9}], limiterLimit: 1});
  expectStatus('first AI request allowed', await call(url, '/api/books/semantic?q=database'), 200);
  expectStatus('second AI request limited', await postJson(url, '/api/recommendations', {question: 'database'}),
    429, 'RATE_LIMITED');
  check('no generation call after 429', (await call(url, '/api/test/state')).json?.genCalls, 0);

  log('-- extension --');
  check('course list includes DB301', (await call(url, '/api/courses')).json?.courses?.some(course => course.code === 'DB301'), true);
  check('required books default', (await call(url, '/api/courses/1/books')).json?.books?.map(book => book.id), [1, 2]);
  check('all books with all=true', (await call(url, '/api/courses/1/books?all=true')).json?.books?.map(book => book.id), [1, 2, 6]);
  check('book 6 is out of stock', (await call(url, '/api/courses/1/books?all=true')).json?.books?.find(book => book.id === 6)?.stock, 0);
  check('empty course returns []', (await call(url, '/api/courses/4/books')).json, {books: []});
  expectStatus('unknown course', await call(url, '/api/courses/99999/books'), 404, 'COURSE_NOT_FOUND');
  expectStatus('invalid all parameter', await call(url, '/api/courses/1/books?all=yes'), 400, 'INVALID_INPUT');
  expectStatus('duplicate link', await postJson(url, '/api/courses/1/books', {bookId: 1}), 409, 'DUPLICATE_LINK');
  expectStatus('new link', await postJson(url, '/api/courses/4/books', {bookId: 6, required: false}), 201);

  log('-- dev reindex (fake adapters) --');
  const reindex = await postJson(url, '/api/dev/reindex', {});
  expectStatus('reindex succeeds in the test Worker', reindex, 200);
  check('reindex reports every seeded book', reindex.json?.indexed, 6);
  check('reindex upserts numeric ids', (await call(url, '/api/test/state')).json?.upserts?.map(record => record.id),
    ['1', '2', '3', '4', '5', '6']);
  await stopWorker(worker);
  worker = undefined;
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
} finally {
  if (worker) await stopWorker(worker);
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  await mkdir(dirname(evidenceFile), {recursive: true});
  await writeFile(evidenceFile, `${output.join('\n')}\n`, 'utf8');
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failures.length > 0) process.exitCode = 1;
