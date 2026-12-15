// Lab 2 — FTS5 migration, trigger and backfill verification.
//
// This script uses a temporary local D1 database. It applies 0001, seeds the
// approved data, then applies 0002 so the backfill path is exercised, and
// finally checks INSERT / UPDATE / DELETE synchronization and rebuildability.
// It never touches the development database and never uses --remote.
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile, copyFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';

const root = process.cwd();
const temp = await mkdtemp(join(root, '.fts-'));
const state = join(temp, 'state');
const migrations = join(temp, 'migrations');
const evidenceDir = join(root, 'evidence', 'tests');
const evidenceFile = join(evidenceDir, 'lab2-fts.txt');
const wranglerBin = resolve('node_modules/wrangler/bin/wrangler.js');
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
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Wrangler did not return a JSON array:\n${clean}`);
  }
  return JSON.parse(clean.slice(start, end + 1));
}

function wrangler(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [wranglerBin, ...args], {
      cwd: temp,
      env: {...process.env, WRANGLER_SEND_METRICS: 'false'},
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', code => {
      if (code !== 0) {
        reject(new Error(`wrangler ${args.join(' ')} exited ${code}\n${stdout}\n${stderr}`));
        return;
      }
      resolvePromise({stdout, stderr});
    });
  });
}

async function sql(statement) {
  const {stdout, stderr} = await wrangler([
    'd1', 'execute', 'DB', '--local', '--persist-to', state, `--command=${statement}`
  ]);
  const parsed = parseJson(`${stdout}\n${stderr}`);
  if (!parsed[0]?.success) throw new Error(`SQL failed: ${statement}\n${stdout}\n${stderr}`);
  return parsed[0].results ?? [];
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

try {
  await mkdir(migrations, {recursive: true});
  await mkdir(evidenceDir, {recursive: true});
  await copyFile(join(root, 'migrations', '0001_initial.sql'), join(migrations, '0001_initial.sql'));
  await writeFile(join(temp, 'wrangler.json'), JSON.stringify({
    name: 'bookstore-fts-test',
    compatibility_date: '2025-11-15',
    d1_databases: [{
      binding: 'DB',
      database_name: 'bookstore-fts-test',
      database_id: '00000000-0000-0000-0000-000000000002',
      migrations_dir: 'migrations'
    }]
  }));

  log('== Apply 0001 to a fresh isolated D1 ==');
  const firstApply = await wrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state]);
  log(firstApply.stdout.trim().split('\n').slice(-6).join('\n'));

  log('== Seed before 0002 (exercises backfill) ==');
  await sql(await readFile(join(root, 'sql', 'seed.sql'), 'utf8'));
  check('seed book count', (await sql('SELECT COUNT(*) AS n FROM books;'))[0].n, 6);

  log('== Apply 0002 (backfill) ==');
  await copyFile(join(root, 'migrations', '0002_fts.sql'), join(migrations, '0002_fts.sql'));
  const secondApply = await wrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state]);
  log(secondApply.stdout.trim().split('\n').slice(-8).join('\n'));

  log('== Schema ==');
  const virtualTable = await sql("SELECT sql FROM sqlite_schema WHERE name = 'books_fts';");
  check('books_fts is virtual', /CREATE VIRTUAL TABLE books_fts USING fts5/.test(virtualTable[0]?.sql ?? ''), true);
  const triggers = await sql("SELECT name FROM sqlite_schema WHERE type = 'trigger' AND name LIKE 'books_fts_%' ORDER BY name;");
  check('three sync triggers', triggers.map(row => row.name), ['books_fts_ad', 'books_fts_ai', 'books_fts_au']);

  log('== Backfill ==');
  check(
    'backfill database',
    (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'database' ORDER BY rowid;")).map(row => row.rowid),
    [1, 2]
  );
  check(
    'author token alex',
    (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'alex' ORDER BY rowid;")).map(row => row.rowid),
    [1, 6]
  );

  log('== INSERT synchronization ==');
  await sql("INSERT INTO books (id, category_id, title, author, description, price_cents, stock) VALUES (200, 1, 'Quantum Database', 'Test Author', '', 1000, 1);");
  check(
    'insert quantum',
    (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'quantum' ORDER BY rowid;")).map(row => row.rowid),
    [200]
  );

  log('== UPDATE synchronization ==');
  await sql("UPDATE books SET title = 'Distributed Database' WHERE id = 200;");
  check('old token removed', (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'quantum';")).map(row => row.rowid), []);
  check(
    'new token present',
    (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'distributed';")).map(row => row.rowid),
    [200]
  );

  log('== Stock-only update keeps the index and reads current stock ==');
  await sql('UPDATE books SET stock = 9 WHERE id = 200;');
  check(
    'stock from books',
    await sql("SELECT b.stock FROM books_fts JOIN books b ON b.id = books_fts.rowid WHERE books_fts MATCH 'distributed';"),
    [{stock: 9}]
  );

  log('== DELETE synchronization ==');
  await sql('DELETE FROM books WHERE id = 200;');
  check('deleted book removed', (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'distributed';")).map(row => row.rowid), []);

  log('== Rebuild is idempotent ==');
  await sql("INSERT INTO books_fts(books_fts) VALUES ('rebuild');");
  check(
    'index matches books',
    await sql('SELECT (SELECT COUNT(*) FROM books) AS books, (SELECT COUNT(*) FROM books_fts) AS fts;'),
    [{books: 6, fts: 6}]
  );

  log('== No stemming ==');
  check('databases does not match database', (await sql("SELECT rowid FROM books_fts WHERE books_fts MATCH 'databases';")).map(row => row.rowid), []);
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
  await writeFile(evidenceFile, output.join('\n') + '\n', 'utf8');
  await rm(temp, {recursive: true, force: true, maxRetries: 3, retryDelay: 200});
}

if (failures.length > 0) process.exitCode = 1;
