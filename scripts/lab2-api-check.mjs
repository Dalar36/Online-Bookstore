// Lab 2 — direct HTTP checks against an isolated local Worker.
//
// Starts a writes-enabled Worker and a writes-disabled Worker on temporary
// ports, drives them with the real curl.exe, and verifies the resulting D1
// rows. Nothing touches the development database or a remote resource.
import {spawn, spawnSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join, resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.api-check-'));
const state = join(temp, 'state');
const wranglerBin = resolve('node_modules/wrangler/bin/wrangler.js');
const evidenceFile = join(root, 'evidence', 'api', 'lab2-orders.txt');
const output = [];
const failures = [];

const log = line => {
  output.push(line);
  console.log(line);
};

function parseJson(text) {
  const clean = text.replace(/\u001b\[[0-9;]*m/g, '');
  const start = clean.indexOf('[');
  const end = clean.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error(`No JSON array in:\n${clean}`);
  return JSON.parse(clean.slice(start, end + 1));
}

function run(args, cwd = temp) {
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd,
    env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'},
    encoding: 'utf8',
    timeout: 120000
  });
  if (result.status !== 0) {
    throw new Error(`wrangler ${args.join(' ')} exited ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

async function sql(statement, config = 'wrangler.true.json') {
  const result = run(['d1', 'execute', 'DB', '--local', '--config', config, '--persist-to', state, `--command=${statement}`]);
  const parsed = parseJson(`${result.stdout}\n${result.stderr}`);
  if (!parsed[0]?.success) throw new Error(`SQL failed: ${statement}`);
  return parsed[0].results ?? [];
}

function curl(args) {
  const result = spawnSync('curl.exe', ['-sS', '-i', ...args], {encoding: 'utf8', timeout: 30000});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`curl exited ${result.status}: ${result.stderr}`);
  const raw = result.stdout;
  const match = raw.match(/^HTTP\/1\.[01] (\d{3})/m);
  const status = match ? Number(match[1]) : 0;
  const separator = raw.indexOf('\r\n\r\n');
  const body = separator === -1 ? raw : raw.slice(separator + 4);
  let json = null;
  try { json = body.length > 0 ? JSON.parse(body) : null; } catch { /* keep null */ }
  return {status, body, json, raw};
}

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    log(`PASS ${name}: ${a}`);
  } else {
    log(`FAIL ${name}: expected ${e}, got ${a}`);
    failures.push(name);
  }
}

function checkResponse(name, response, status, code) {
  const actual = {status: response.status, code: response.json?.error?.code ?? null};
  check(name, actual, {status, code});
  if (code !== null) {
    check(`${name} envelope`, typeof response.json?.error?.message === 'string', true);
  }
}

async function freePort() {
  const server = createServer();
  await new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolvePromise);
  });
  const port = server.address().port;
  await new Promise(resolvePromise => server.close(resolvePromise));
  return port;
}

async function startWorker(config, port) {
  const child = spawn(process.execPath, [
    wranglerBin, 'dev', '--local', '--config', config,
    '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state
  ], {
    cwd: temp,
    env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logText = '';
  child.stdout.on('data', chunk => { logText += chunk; });
  child.stderr.on('data', chunk => { logText += chunk; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${base}/api/health`, {signal: AbortSignal.timeout(1000)});
      if (response.ok) return {child, base};
    } catch { /* not ready */ }
    await sleep(500);
  }
  child.kill();
  throw new Error(`Worker ${config} did not start\n${logText}`);
}

async function stopWorker(worker) {
  if (!worker || worker.child.exitCode !== null) return;
  worker.child.kill();
  await Promise.race([
    new Promise(resolvePromise => worker.child.once('exit', resolvePromise)),
    sleep(3000)
  ]);
}

function jsonBody(value) {
  return JSON.stringify(value);
}

try {
  await mkdir(join(root, 'evidence', 'api'), {recursive: true});
  for (const name of ['src', 'public', 'migrations']) {
    await cp(join(root, name), join(temp, name), {recursive: true});
  }
  await symlink(join(root, 'node_modules'), join(temp, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');

  const baseConfig = {
    name: 'bookstore-api-check',
    main: 'src/index.ts',
    compatibility_date: '2025-11-15',
    assets: {directory: './public', binding: 'ASSETS', run_worker_first: ['/api/*', '/api']},
    d1_databases: [{
      binding: 'DB',
      database_name: 'bookstore-api-check',
      database_id: '00000000-0000-0000-0000-000000000003',
      migrations_dir: 'migrations'
    }]
  };
  await writeFile(join(temp, 'wrangler.true.json'), JSON.stringify({...baseConfig, vars: {WRITES_ENABLED: 'true'}}));
  await writeFile(join(temp, 'wrangler.false.json'), JSON.stringify({...baseConfig, vars: {WRITES_ENABLED: 'false'}}));

  log('== Prepare isolated D1 ==');
  run(['d1', 'migrations', 'apply', 'DB', '--local', '--config', 'wrangler.true.json', '--persist-to', state]);
  run(['d1', 'execute', 'DB', '--local', '--config', 'wrangler.true.json', '--persist-to', state, `--command=${await readFile(join(root, 'sql', 'seed.sql'), 'utf8')}`]);
  check('seeded stock for book 1', await sql('SELECT stock FROM books WHERE id = 1;'), [{stock: 5}]);

  log('== Writes disabled (AC-ORDER-08) ==');
  const disabledPort = await freePort();
  let worker = await startWorker('wrangler.false.json', disabledPort);
  let response = curl([
    '-X', 'POST', `${worker.base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 1, qty: 1, requestKey: 'lab2-curl-guard'})
  ]);
  checkResponse('writes disabled', response, 403, 'WRITES_DISABLED');
  await stopWorker(worker);

  log('== Writes enabled ==');
  const enabledPort = await freePort();
  worker = await startWorker('wrangler.true.json', enabledPort);
  const base = worker.base;

  response = curl([`${base}/api/books/search?q=database`]);
  check('like default status', response.status, 200);
  check('like default ids', response.json?.books?.map(book => book.id) ?? null, [1, 2]);

  response = curl([`${base}/api/books/search?q=database&mode=fts`]);
  check('fts status', response.status, 200);
  check('fts ids (set)', response.json?.books?.map(book => book.id).sort((a, b) => a - b) ?? null, [1, 2]);

  response = curl([`${base}/api/books/search?q=database&mode=bogus`]);
  checkResponse('unknown mode', response, 400, 'INVALID_INPUT');

  response = curl([`${base}/api/books/search?q=%21%21%21&mode=fts`]);
  check('punctuation-only fts', {status: response.status, books: response.json?.books ?? null}, {status: 200, books: []});

  const first = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 1, qty: 1, requestKey: 'lab2-curl-001'})
  ]);
  checkResponse('first purchase', first, 201, null);
  check('first receipt', {
    bookId: first.json?.bookId,
    qty: first.json?.qty,
    unitPriceCents: first.json?.unitPriceCents,
    totalCents: first.json?.totalCents
  }, {bookId: 1, qty: 1, unitPriceCents: 3900, totalCents: 3900});

  const replay = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 1, qty: 1, requestKey: 'lab2-curl-001'})
  ]);
  check('replay status', replay.status, 200);
  check('replay same order', replay.json?.orderId ?? null, first.json?.orderId ?? null);

  const conflict = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 1, qty: 2, requestKey: 'lab2-curl-001'})
  ]);
  checkResponse('changed payload conflict', conflict, 409, 'IDEMPOTENCY_CONFLICT');

  const soldOut = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 6, qty: 1, requestKey: 'lab2-curl-002'})
  ]);
  checkResponse('sold out', soldOut, 409, 'INSUFFICIENT_STOCK');

  const invalidQty = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 1, qty: 0, requestKey: 'lab2-curl-003'})
  ]);
  checkResponse('invalid quantity', invalidQty, 400, 'INVALID_INPUT');

  const invalidCustomer = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 99999, bookId: 1, qty: 1, requestKey: 'lab2-curl-004'})
  ]);
  checkResponse('unknown customer', invalidCustomer, 404, 'CUSTOMER_NOT_FOUND');

  const invalidBook = curl([
    '-X', 'POST', `${base}/api/orders`,
    '-H', 'Content-Type: application/json',
    '-d', jsonBody({customerId: 1, bookId: 99999, qty: 1, requestKey: 'lab2-curl-005'})
  ]);
  checkResponse('unknown book', invalidBook, 404, 'BOOK_NOT_FOUND');

  response = curl([`${base}/api/books/1`]);
  check('stock after purchase', response.json?.stock ?? null, 4);

  await stopWorker(worker);

  log('== D1 assertions after the Worker stopped ==');
  check('stock rows', await sql('SELECT id, stock FROM books WHERE id IN (1, 6) ORDER BY id;'), [
    {id: 1, stock: 4},
    {id: 6, stock: 0}
  ]);
  check('purchase rows', await sql(`
    SELECT o.request_key, o.id AS orderId, i.book_id AS bookId, i.quantity AS qty,
           i.unit_price_cents AS unitPriceCents, e.event_type AS eventType
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    LEFT JOIN order_events e ON e.order_id = o.id
    WHERE o.request_key LIKE 'lab2-curl-%'
    ORDER BY o.id;
  `), [{
    request_key: 'lab2-curl-001',
    orderId: 1,
    bookId: 1,
    qty: 1,
    unitPriceCents: 3900,
    eventType: 'order.created'
  }]);
  check('writes-disabled key has no order', await sql("SELECT COUNT(*) AS n FROM orders WHERE request_key = 'lab2-curl-guard';"), [{n: 0}]);
  check('rejected keys have no orders', await sql("SELECT COUNT(*) AS n FROM orders WHERE request_key IN ('lab2-curl-002','lab2-curl-003','lab2-curl-004','lab2-curl-005');"), [{n: 0}]);
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  await writeFile(evidenceFile, output.join('\n') + '\n', 'utf8');
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failures.length > 0) process.exitCode = 1;
