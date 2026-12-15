// Post-suite D1 assertions for Lab 2.
//
// Runs only after both isolated Workers have stopped. Reads the JSONL outcomes
// written by the tests, queries the temporary local D1 with `wrangler d1
// execute`, and verifies that every committed receipt has exactly one order,
// one item and one outbox event, while every rejected key has no order.
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map(arg => {
  const index = arg.indexOf('=');
  return index === -1 ? [arg.replace(/^--/, ''), 'true'] : [arg.slice(2, index), arg.slice(index + 1)];
}));

const state = args.state;
const resultsFile = args.results;
const config = args.config ?? 'wrangler.true.json';
const evidenceFile = args.evidence;
if (!state || !resultsFile || !evidenceFile) {
  console.error('Usage: node scripts/assert-lab2-db.mjs --state=<dir> --results=<jsonl> --evidence=<file>');
  process.exit(2);
}

const wranglerBin = resolve(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const lines = readFileSync(resultsFile, 'utf8').split(/\r?\n/).filter(Boolean);
const records = lines.map(line => JSON.parse(line));
const failures = [];
const output = [];
let concurrencySummary = null;

function log(line) {
  output.push(line);
  console.log(line);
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

function parseJson(text) {
  const clean = text.replace(/\u001b\[[0-9;]*m/g, '');
  const start = clean.indexOf('[');
  const end = clean.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error(`No JSON array in wrangler output:\n${clean}`);
  return JSON.parse(clean.slice(start, end + 1));
}

function sql(statement) {
  const result = spawnSync(process.execPath, [
    wranglerBin, 'd1', 'execute', 'DB', '--local', '--config', config,
    '--persist-to', state, `--command=${statement}`
  ], {encoding: 'utf8', env: {...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false'}});
  if (result.status !== 0) {
    throw new Error(`wrangler exited ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
  const parsed = parseJson(`${result.stdout}\n${result.stderr}`);
  if (!parsed[0]?.success) throw new Error(`SQL failed: ${statement}`);
  return parsed[0].results ?? [];
}

try {
  log(`== Records: ${records.length} ==`);

  const orders = sql(`
    SELECT
      o.request_key AS requestKey,
      o.id AS orderId,
      i.book_id AS bookId,
      i.quantity AS qty,
      i.unit_price_cents AS unitPriceCents,
      (SELECT COUNT(*) FROM order_events e WHERE e.order_id = o.id AND e.event_type = 'order.created') AS events
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    ORDER BY o.id;
  `);
  const byKey = new Map(orders.map(order => [order.requestKey, order]));

  const totals = sql(`
    SELECT
      (SELECT COUNT(*) FROM orders) AS orders,
      (SELECT COUNT(*) FROM order_items) AS items,
      (SELECT COUNT(*) FROM order_events WHERE event_type = 'order.created') AS events;
  `)[0];
  check('one item and one outbox event per order', {
    orders: totals.orders,
    items: totals.items,
    events: totals.events
  }, {orders: totals.orders, items: totals.orders, events: totals.orders});

  const committed = new Map();
  const rejected = new Map();
  for (const record of records) {
    if (record.status === 201 || record.status === 200) {
      committed.set(record.requestKey, record);
    } else if (!committed.has(record.requestKey)) {
      rejected.set(record.requestKey, record);
    }
  }

  check('committed keys equal stored orders', byKey.size, committed.size);

  for (const [requestKey, record] of committed) {
    const stored = byKey.get(requestKey);
    if (!stored) {
      check(`order exists for ${requestKey}`, null, 'row');
      continue;
    }
    check(`order ${requestKey} book/qty`, {bookId: stored.bookId, qty: stored.qty}, {bookId: record.bookId, qty: record.qty});
    check(`order ${requestKey} outbox`, stored.events, 1);
    if (typeof record.orderId === 'number') {
      check(`order ${requestKey} id`, stored.orderId, record.orderId);
    }
  }

  for (const [requestKey, record] of rejected) {
    check(`rejected ${requestKey} has no order`, byKey.has(requestKey), false);
    if (record.code) {
      log(`INFO ${requestKey}: ${record.status} ${record.code}`);
    }
  }

  const concurrencyStock = sql('SELECT id, stock FROM books WHERE id BETWEEN 150 AND 169 ORDER BY id;');
  check('20 concurrency books exist', concurrencyStock.length, 20);
  check('concurrency books are sold out', concurrencyStock.filter(row => row.stock !== 0).map(row => row.id), []);

  const concurrencyRecords = records.filter(record => record.suite === 'concurrency');
  concurrencySummary = {
    trials: 20,
    committed: concurrencyRecords.filter(record => record.status === 201).length,
    rejected: concurrencyRecords.filter(record => record.status === 409).length,
    replays: concurrencyRecords.filter(record => record.status === 200).length,
    soldOutBooks: concurrencyStock.filter(row => row.stock === 0).length,
    negativeStockBooks: concurrencyStock.filter(row => row.stock < 0).length
  };
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  mkdirSync(dirname(evidenceFile), {recursive: true});
  writeFileSync(evidenceFile, `${output.join('\n')}\n`, 'utf8');
  if (concurrencySummary) {
    writeFileSync(
      join(dirname(evidenceFile), 'lab2-concurrency.json'),
      `${JSON.stringify({...concurrencySummary, result: failures.length === 0 ? 'PASS' : 'FAIL'}, null, 2)}\n`,
      'utf8'
    );
    writeFileSync(
      join(dirname(evidenceFile), 'lab2-concurrency.txt'),
      [
        'Lab 2 concurrency evidence (AC-ORDER-03)',
        `trials: ${concurrencySummary.trials}`,
        `committed (201, distinct winning keys): ${concurrencySummary.committed}`,
        `rejected (409 INSUFFICIENT_STOCK, distinct losing keys): ${concurrencySummary.rejected}`,
        `replays of the winning key (200, same order): ${concurrencySummary.replays}`,
        `books with stock 0: ${concurrencySummary.soldOutBooks}`,
        `books with negative stock: ${concurrencySummary.negativeStockBooks}`,
        `result: ${failures.length === 0 ? 'PASS' : 'FAIL'}`
      ].join('\n') + '\n',
      'utf8'
    );
  }
}

if (failures.length > 0) process.exitCode = 1;
