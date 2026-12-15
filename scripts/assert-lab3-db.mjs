// Post-suite D1 assertions for Lab 3.
//
// Runs only after every isolated Worker has stopped. It reads the same
// temporary local D1 with `wrangler d1 execute` and verifies event/inbox
// consistency, the sales projection, status fixtures and extension links.
import {spawnSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map(arg => {
  const index = arg.indexOf('=');
  return index === -1 ? [arg.replace(/^--/, ''), 'true'] : [arg.slice(2, index), arg.slice(index + 1)];
}));

const state = args.state;
const config = args.config ?? 'wrangler.lab3.json';
const evidenceFile = args.evidence;
if (!state || !evidenceFile) {
  console.error('Usage: node scripts/assert-lab3-db.mjs --state=<dir> --config=<file> --evidence=<file>');
  process.exit(2);
}

const wranglerBin = resolve(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const failures = [];
const output = [];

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
  const inbox = sql(`
    SELECT
      (SELECT COUNT(*) FROM processed_events p
        WHERE NOT EXISTS (SELECT 1 FROM order_events e WHERE e.id = p.event_id)) AS orphanInbox,
      (SELECT COUNT(*) FROM order_events e
        WHERE e.processed_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM processed_events p WHERE p.event_id = e.id)) AS missingInbox,
      (SELECT COUNT(*) FROM (
        SELECT event_id FROM processed_events GROUP BY event_id HAVING COUNT(*) > 1
      )) AS duplicateInbox;
  `)[0];
  check('inbox is consistent with processed events', inbox,
    {orphanInbox: 0, missingInbox: 0, duplicateInbox: 0});

  const completed = sql(`
    SELECT COUNT(*) AS events
    FROM order_events
    WHERE processed_at IS NOT NULL;
  `)[0];
  const inboxRows = sql('SELECT COUNT(*) AS rows FROM processed_events;')[0];
  check('one inbox row per processed event', inboxRows.rows, completed.events);

  const aggregate = sql(`
    SELECT
      DATE(o.created_at) AS day,
      oi.book_id AS bookId,
      SUM(oi.quantity) AS qty
    FROM order_events e
    JOIN orders o ON o.id = e.order_id
    JOIN order_items oi ON oi.order_id = o.id
    WHERE e.processed_at IS NOT NULL
    GROUP BY DATE(o.created_at), oi.book_id
    ORDER BY day, bookId;
  `);
  const projection = sql(`
    SELECT day, book_id AS bookId, qty_sold AS qty
    FROM sales_daily
    ORDER BY day, bookId;
  `);
  check('sales_daily equals the processed order_items sum', projection, aggregate);

  const negativeSales = sql(`
    SELECT day, bookId, qty FROM (
      SELECT day, book_id AS bookId, qty_sold AS qty FROM sales_daily WHERE qty_sold < 0
    );
  `);
  check('sales_daily has no negative quantity', negativeSales, []);

  const statusFixtures = sql(`
    SELECT o.id, o.request_key AS requestKey,
      CASE WHEN e.processed_at IS NULL THEN 'pending' ELSE 'processed' END AS status
    FROM orders o
    JOIN order_events e ON e.order_id = o.id AND e.event_type = 'order.created'
    WHERE o.id IN (900, 901)
    ORDER BY o.id;
  `);
  check('status fixtures', statusFixtures, [
    {id: 900, requestKey: 'lab3-status-pending', status: 'pending'},
    {id: 901, requestKey: 'lab3-status-processed', status: 'processed'}
  ]);

  const bookTwoCourses = sql(`
    SELECT course_id AS courseId
    FROM course_books
    WHERE book_id = 2
    ORDER BY course_id;
  `).map(row => row.courseId);
  check('book 2 belongs to two courses', bookTwoCourses, [1, 2]);

  const db301 = sql(`
    SELECT book_id AS bookId, required
    FROM course_books
    WHERE course_id = 1
    ORDER BY book_id;
  `);
  check('DB301 links and required flags', db301, [
    {bookId: 1, required: 1},
    {bookId: 2, required: 1},
    {bookId: 6, required: 0}
  ]);

  const duplicateLinks = sql(`
    SELECT course_id AS courseId, book_id AS bookId, COUNT(*) AS rows
    FROM course_books
    GROUP BY course_id, book_id
    HAVING COUNT(*) > 1;
  `);
  check('course_books composite key remains unique', duplicateLinks, []);

  const orphanLinks = sql(`
    SELECT COUNT(*) AS rows
    FROM course_books cb
    WHERE NOT EXISTS (SELECT 1 FROM courses c WHERE c.id = cb.course_id)
       OR NOT EXISTS (SELECT 1 FROM books b WHERE b.id = cb.book_id);
  `)[0];
  check('course_books foreign keys resolve', orphanLinks.rows, 0);
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  mkdirSync(dirname(evidenceFile), {recursive: true});
  writeFileSync(evidenceFile, `${output.join('\n')}\n`, 'utf8');
}

if (failures.length > 0) process.exitCode = 1;
