// Opt-in remote smoke test for Lab 3. NEVER run by an agent.
//
// The script refuses to run unless the student explicitly supplies a deployed
// base URL and confirmation. It is read-only: it never creates resources,
// indexes vectors, migrates D1, deploys, or writes remote rows.
//
// Real indexing of the -dev index remains a separate student-owned step, so a
// semantic failure here may mean "index not populated yet", not a code defect.
// Every result is the actual remote response; nothing is inferred.
const base = process.env.LAB3_REMOTE_BASE_URL;
const confirm = process.env.LAB3_REMOTE_CONFIRM;

if (!base || confirm !== 'student-approved') {
  console.error([
    'Remote smoke not run.',
    'Set LAB3_REMOTE_BASE_URL=<https://...> and LAB3_REMOTE_CONFIRM=student-approved.',
    'This script is read-only. Remote resource creation, deployment and -dev indexing',
    'are separate student actions and stay Not run until the student reports them.'
  ].join('\n'));
  process.exit(2);
}

const root = base.replace(/\/$/, '');
const output = [];
const failures = [];
const log = line => { output.push(line); console.log(line); };

async function call(path, init) {
  const response = await fetch(`${root}${path}`, init);
  const text = await response.text();
  let json = null;
  try { json = text.length > 0 ? JSON.parse(text) : null; } catch { /* raw */ }
  log(`${init?.method ?? 'GET'} ${path} -> ${response.status}`);
  log(text.length > 600 ? `${text.slice(0, 600)}…` : text);
  return {status: response.status, json, text};
}

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) log(`PASS ${name}: ${a}`);
  else { log(`FAIL ${name}: expected ${e}, got ${a}`); failures.push(name); }
}

try {
  log(`Remote Lab 3 smoke: ${root}`);
  const health = await call('/api/health');
  check('health', health.status, 200);

  check('semantic validation', (await call('/api/books/semantic?q=')).status, 400);

  const semantic = await call('/api/books/semantic?q=beginner%20relational%20database');
  check('semantic status', semantic.status, 200);
  const semanticBooks = semantic.json?.books ?? [];
  log(`INFO semantic returned ${semanticBooks.length} books (empty is a real result, not a pass)`);
  if (semanticBooks.length > 0) {
    const first = semanticBooks[0];
    const detail = await call(`/api/books/${first.id}`);
    check('semantic price comes from D1', {priceCents: first.priceCents, stock: first.stock},
      {priceCents: detail.json?.priceCents, stock: detail.json?.stock});
  }

  const rag = await call('/api/recommendations', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({question: 'Which book should I read first to learn SQL?'})
  });
  check('recommendation status', rag.status, 200);
  const ragBooks = rag.json?.books ?? [];
  for (const book of ragBooks) {
    const detail = await call(`/api/books/${book.id}`);
    check(`recommended book ${book.id} price/stock from D1`,
      {priceCents: book.priceCents, stock: book.stock},
      {priceCents: detail.json?.priceCents, stock: detail.json?.stock});
  }

  const statuses = [];
  for (let i = 0; i < 12; i++) {
    statuses.push((await call('/api/books/semantic?q=database')).status);
  }
  const limited = statuses.filter(status => status === 429).length;
  check('rate limit produces 429 before AI work', limited > 0, true);
  log(`INFO 12 request statuses: ${statuses.join(',')}`);
  log('NOTE deployed Cloudflare Access may return 403 instead of 429; record the actual control.');
  log('INDEXING: not performed by this script. The -dev index population remains Not run.');
} catch (error) {
  failures.push('script');
  log(`FAIL ${error instanceof Error ? error.message : String(error)}`);
} finally {
  log(failures.length === 0 ? 'RESULT: PASS' : `RESULT: FAIL (${failures.join(', ')})`);
}

if (failures.length > 0) process.exitCode = 1;
