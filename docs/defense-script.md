# Defense pack — 5-minute demonstration and instructor questions

This is a script, not evidence. Every claim points at a file that exists in this
repository; anything not executed is marked **Not run**. Written 2026-12-15 for
student **2024077 (Zhamsaranov Aldar)**, GitHub
`https://github.com/Dalar36/Online-Bookstore`.

Read the "Say the gaps first" section before the meeting. The submission is honest
about the state: local verification is complete, the deployment and CI are the
student's next step.

---

## 1. What Lab 4 asks for, and where each item lives

Lab 4 is about proving the system works and is ready for release — the deliverable is
evidence, with the hard rule "do not mark an unverified project as a completed final
release".

| # | Category | Item | Artefact in this repo | Status |
|---|---|---|---|---|
| 1 | Spec and DB | Specs 001–004 vs implementation | `docs/spec-convergence.md` | done (our schema dump) |
| 2 | | Complete traceability | `docs/traceability.md`, 48 rows | done |
| 3 | | Transaction and concurrency regression | `evidence/tests/lab2-concurrency.txt`, `.json` | done |
| 4 | | Queue idempotency and recovery | `evidence/tests/lab3-db-assertions.txt`, `evidence/browser/lab3-browser-db.txt` | done (local simulator) |
| 5 | | Extension SQL, API, UI | `evidence/api/api-course-*.txt`, `evidence/browser/course-*.jpeg` | done |
| 6 | Front end | TypeScript typecheck | `evidence/setup/typecheck.txt`, 0 errors | done |
| 7 | | React build | `evidence/setup/build.txt`, 202.9 kb | done |
| 8 | | Unit and UI tests | 27/27 + 25/25 | done |
| 9 | | Local Worker integration | 22/22 + 45/45 + 38/38 | done |
| 10 | | Full browser acceptance | `docs/browser-test-report.md`, 11 files in `evidence/browser/` | done (local) |
| 11 | | Complete browser report | same | done |
| 12 | Search evaluation | At least five fixed queries | 6 queries, `docs/search-evaluation.md` | done |
| 13 | | Compare LIKE, FTS5, Vectorize | LIKE + FTS5 measured; vector **Not run** | partial by design |
| 14 | | Median latency and P@k | 9.32 / 8.88 ms; P@3, P@5 per query | done for two modes |
| 15 | | Explain SQL query plans | `EXPLAIN QUERY PLAN` in `evidence/search/search-eval.txt` | done |
| 16 | | Complete the evaluation document | `docs/search-evaluation.md` | done |
| 17 | GitHub | Final PR and a real CI result | **Not run** — no repository/push yet | open |
| 18 | Deployment | Remote Time Travel restore point | **Not run** | open |
| 19 | | Actual Cloudflare URL | **Not run** — `online-bookstore-2024077.<subdomain>.workers.dev` after deploy | open |
| 20 | | Remote read-only smoke | **Not run** | open |
| 21 | | 403 guard and 429 limit remotely | **Not run** (403 verified locally by the integration phase A) | open |
| 22 | | Complete `docs/deployment-report.md` | written, with the commands the student runs | done as a plan |
| 23 | Knowledge | AI error analysis and changes | `docs/ai-error-analysis.md` (7 real entries), `docs/changes.md` | done |
| 24 | | Spec convergence | `docs/spec-convergence.md` | done |
| 25 | | Wiki | `wiki/`, rules in `wiki/WIKI-RULES.md` | done |
| 26 | | Evidence index | `evidence/INDEX.md` | done |
| 27 | | Reflection | `docs/reflection.md` | done |

Items 17–21 are not ours to fake: they are the student's Cloudflare and GitHub
actions. They stay **Not run** until the student performs them and pastes the output.

### 1.1. What the instructor is really checking

1. **Was it executed?** Every claim resolves to a file with real output; "Not run" is
   visible where it applies. `evidence/_inherited/` is the sample project's material
   and is never cited.
2. **Is the database the authority?** Price and stock come from D1 — not from React
   state, not from a vector payload, not from the model.
3. **Is the write path safe?** Idempotency by request key, stock never negative, one
   order per submit, no double counting in `sales_daily`, no internal text on failure.

---

## 2. Demo runbook (local, 6 minutes)

### 2.0. Pre-flight

```powershell
cd C:\Users\zhams\Ayusha\online-bookstore-STUDENT
npm run typecheck                  # expect exit 0, no output
npm run db:local ; npm run seed:local
node node_modules\wrangler\bin\wrangler.js dev --port 8790 --local
```

Open `http://127.0.0.1:8790`, F12 → Network → Preserve log → Fetch/XHR.
Keep `evidence/browser/` open in a second window as the fallback.

State used by the expected values below (fresh seed, one purchase):

```
books: 1→4, 2→3, 3→8, 4→7, 5→4, 6→0
orders: 1 (request_key cc6530b3-f7c9-43ac-bce8-bb57c1d9c693)
order_items: 1×(book 1, qty 1, 3900)
sales_daily: 2026-12-15 / book 1 / qty 1
```

### 2.1. The database is the source of truth (60 s)

1. Catalog: six cards, `Advanced SQL` shows **Sold out**.
2. Terminal:

```powershell
node node_modules\wrangler\bin\wrangler.js d1 execute DB --local --command="SELECT id, title, price_cents, stock FROM books ORDER BY id;"
```

3. Compare: 3900/4, 3200/3, 2900/8, 3500/7, 4500/4, 4200/0.

**Say:** «Каждая цифра в UI — строка из D1. React не хранит цену, он её отображает.»

Evidence: `evidence/sql/schema.txt`, `evidence/browser/catalog-full.jpeg`.

### 2.2. Search: LIKE, FTS5, semantic (90 s)

1. `database` in `SQL (substring)` → ids 1, 2.
2. Switch to `Full-text (FTS5)` → same two books, `2 books found`.
3. Switch to `Semantic`, query `beginner relational database`: locally the AI binding
   is absent, so the UI shows "Semantic search is unavailable. Try again later."
   (503 `DEPENDENCY_UNAVAILABLE`) — that is the failure state, not a hidden bug.
4. Show the measured table: LIKE median **9.32 ms**, FTS5 median **8.88 ms** over
   30 timed requests each; the vector path is **Not run** until we deploy.

**Say:** «Точный поиск — единицы миллисекунд, FTS5 чуть стабильнее: у LIKE полный
скан таблицы, у FTS5 — виртуальный индекс. Семантика — отдельный режим: это
эмбеддинг плюс Vectorize, поэтому она не заменяет LIKE и FTS5.»

Evidence: `docs/search-evaluation.md`, `evidence/search/search-eval.txt`, `.json`,
`evidence/browser/search-fts-full.jpeg`, `semantic-503.jpeg`.

### 2.3. Purchase, receipt, stock (90 s)

1. Open `Database Systems` (`In stock: 5`), quantity 1, `Purchase`.
2. Receipt: order `#1`, unit `$39.00`, total `$39.00`; detail refreshes to
   `In stock: 4`; status **pending**.
3. In Network, the `orders` request body:
   `{customerId:1, bookId:1, qty:1, requestKey:"cc6530b3-…"}`.

**Say:** «Клиент придумывает requestKey. Сервер пишет его в orders.request_key — это
ключ идемпотентности, а не авторизация. Цена в ответе — из D1, клиент её не считает.»

Evidence: `evidence/browser/order-pending.jpeg`, `evidence/browser/network-local.txt`.

### 2.4. Idempotency and no double counting (90 s)

1. `Refresh status` → **processed**.
2. SQL dump of `orders`, `order_items`, `order_events`, `processed_events`,
   `sales_daily` (the command is in `docs/browser-test-report.md`).
3. Replay checks already captured (`evidence/api/lab3-local-checks.txt`):

| Request | Result |
|---|---|
| same key + same body | `200`, identical receipt, still one order |
| same key + `qty=2` | `409 IDEMPOTENCY_CONFLICT` |
| sold-out book 6, fresh key | `409 INSUFFICIENT_STOCK`, no order row |
| status with right key | `200 {"status":"processed"}` |
| status with wrong / no key / unknown id | identical `404 ORDER_NOT_FOUND` |

**Say:** «Повтор с тем же ключом возвращает тот же заказ, изменённое тело — 409.
Агрегат sales_daily равен сумме строк order_items: если консьюмер отработает дважды,
второй раз его остановит первичный ключ processed_events.»

### 2.5. Status is derived, not stored (45 s)

```powershell
node node_modules\wrangler\bin\wrangler.js d1 execute DB --local --command="SELECT sql FROM sqlite_master WHERE name='orders';"
```

`orders` has no `status` column. Status = `order_events LEFT JOIN processed_events`.

**Say:** «Статус — вычисляемое состояние. Колонка была бы второй копией правды и
разошлась бы при сбое консьюмера.»

### 2.6. Failure states are closed (60 s)

Local, no AI binding: `Semantic search` → 503 with a constant message; `AI
recommendations` → 503 with its own constant message. No provider name, no stack
trace (`evidence/api/lab3-ai-unavailable.txt`).

Write guard: with `WRITES_ENABLED=false`, `POST /api/orders` returns
`403 WRITES_DISABLED` before the body is parsed (integration phase A).

**Say:** «Наружу — только код и общее сообщение. Провайдер и стектрейс остаются в логах.»

### 2.7. Individual extension (60 s)

`University textbooks`, course `DB301`: two required books. Tick `Show all textbooks`
→ optional `Advanced SQL` (sold out) appears. Course `EMPTY` → empty state message.

**Say:** «Фильтр обязательных книг — в SQL: course_books.required и композитный ключ
(course_id, book_id). В React только переключатель.»

Evidence: `evidence/browser/course-db301-required.jpeg`, `course-db301-all.jpeg`,
`course-empty.jpeg`, `evidence/api/api-course-1-books.txt`, `api-course-1-books-all.txt`.

### 2.8. CI and deployment (30 s)

Say exactly this: «Репозиторий и деплой — следующий шаг: я не приписываю себе чужие
прогоны. Локально 157 тестов зелёные, typecheck 0 ошибок, сборка 202.9 kb. После
пуша будет прогон Actions, после деплоя — read-only смоук и Time Travel bookmark.»

### 2.9. If the live demo breaks

Present from files, in this order: `catalog-full.jpeg` → `search-fts-full.jpeg` →
`book-detail-full.jpeg` → `order-pending.jpeg` → `order-processed.jpeg` →
`lab3-browser-db.txt` → `dev-server-8790.log` → `lab3-local-checks.txt`. No claim
depends on the server staying up.

---

## 3. The 5-minute script

### 3.1. 0:00–0:45 — catalog, search, architecture

> "This is the online bookstore: React 19 and TypeScript on the front, Cloudflare
> Workers in the middle, D1 with FTS5 and Vectorize behind it. The catalog is one
> `GET /api/books`; every price and stock number on screen is a D1 row — React stores
> neither. Search has three modes: SQL substring, FTS5, and semantic. `database`
> returns the same two books in the first two modes, around nine milliseconds each.
> Semantic is a separate switch because it costs an embedding call plus a Vectorize
> query."

### 3.2. 0:45–1:45 — purchase, receipt, stock, concurrency

> "I buy one copy. The client generated this request key and sent it in the body — you
> can see it in Network. The server answers 201 with the order number, unit price
> thirty-nine dollars from D1, and stock drops from five to four. A sold-out book
> gives 409 INSUFFICIENT_STOCK and no order row. Under twenty parallel buyers for the
> last copies the database never goes negative — a CHECK constraint plus a conditional
> update, not a JavaScript guard. That is measured, not asserted: twenty committed,
> twenty rejected, zero negative stock."

### 3.3. 1:45–2:45 — queue idempotency, status

> "Right after the purchase the status is `pending`; after a refresh it is `processed`.
> `orders` has no status column — status is computed from the event left-joined with
> processed events. `sales_daily` shows one sale for one order; if the consumer ran
> twice, the primary key on `processed_events` would stop it, so the aggregate cannot
> double. Replaying the same request key returns the same receipt with 200; changing
> the body under the same key returns 409 IDEMPOTENCY_CONFLICT."

### 3.4. 2:45–3:30 — extension and schema

> "My extension is the university textbook list. `course_books` has a composite
> primary key (course_id, book_id) and a `required` flag. The API returns required
> books by default — two for DB301 — and `?all=true` adds the optional sold-out book.
> The filter is in SQL. The schema enforces what the ERD claims: foreign keys on every
> relation, CHECK on stock and price, unique request key, composite course-book pair."

### 3.5. 3:30–4:00 — traceability, evaluation, honest gaps

> "Traceability has forty-eight acceptance criteria, each with a file that shows the
> actual result. The search evaluation measured LIKE at 9.3 ms and FTS5 at 8.9 ms over
> thirty requests each; the vector mode is not measured yet because it needs my own
> deployment, and I left it marked Not run instead of borrowing someone else's numbers.
> Spec convergence lists the remaining process items with owners. Typecheck is clean,
> the build is 202.9 kb, and 157 local tests pass."

### 3.6. 4:00–5:00 — questions

Answer from section 4.

---

## 4. Likely questions

| Question | Answer |
|---|---|
| Where does the price come from? | D1. Retrieval returns ids and scores only; the Worker hydrates them with `SELECT … FROM books`, and the Network body shows `priceCents`/`stock` from that read. |
| Why is there no `status` column? | Status is derived from `order_events` + `processed_events`. A stored copy drifts whenever the consumer fails or retries. |
| What if the consumer runs twice? | `processed_events.event_id` is the primary key, so the second insert is a no-op; the projection is recomputed from items. |
| Same request key twice? | Same order id, `200`, identical receipt. Different body with the same key → `409 IDEMPOTENCY_CONFLICT`. |
| Why is semantic search not measured? | It needs Workers AI and Vectorize on my account. Locally the endpoint fails closed with 503. I removed the sample script's hard-coded fallback URL so it can never measure a foreign deployment again (`docs/ai-error-analysis.md` entry 1). |
| How do you know nothing leaked on failure? | The 503 body is a constant message; provider text is logged server-side only. Captured in `lab3-ai-unavailable.txt`. |
| Is CI green? | **Not run** — the repository is not pushed yet. I will not claim a run I did not execute. |
| Is the deployed database writable? | The deployment is planned read-only (`WRITES_ENABLED=false`); locally the guard is proven by integration phase A (`403 WRITES_DISABLED`). |
| What is not verified? | Deployment, CI, remote Time Travel, real Workers AI/Vectorize/429, deployed cron drain, mobile/throttling/a11y. All marked **Not run**, not passes. |
| Why does the repo have an `evidence/_inherited/` folder? | It holds the sample project's material that came with the copy. It is explained in its README and never cited as ours. |

---

## 5. Say the gaps first

1. No repository, no push, no CI run yet: `Not run`.
2. No deployment: semantic search, RAG, real 429, read-only smoke, Time Travel are
   `Not run`.
3. The vector column of the search evaluation is `Not run`; the numbers shown are LIKE
   and FTS5 only.
4. The resource gate is genuinely pending: no Cloudflare account, D1, Queue or Vectorize
   index exists yet, so T302/T338/T342 in the spec task list are unchecked and this
   submission claims no remote result.
5. `docs/proposal.md` was approved by the student on 2026-12-15; the approval is recorded in the file.
6. `npm ci` reports 11 advisories (1 moderate, 6 high, 4 critical). They were not
   "fixed" with `npm audit fix --force`, because that would change the locked tree
   without review.

---

## 6. Numbers cheat sheet

| Number | Meaning |
|---|---|
| 6 | books in the seed; book 6 stock 0 |
| 48 | AC rows in `docs/traceability.md` |
| 157 | local tests: 27 unit + 25 UI + 22 + 45 + 38 integration |
| 12 | FTS5 trigger checks in `npm run test:fts` |
| 202.9 kb / 207,757 bytes | `public/assets/app.js` |
| 20 / 20 / 20 / 0 | concurrency: committed / rejected / replays / negative stock |
| 112 / 9 | D1 assertions PASS in Lab 2 / Lab 3 |
| 60 | search measurements (6 queries × 2 modes × 5 trials) |
| 9.32 / 8.88 ms | median LIKE / FTS5; vector Not run |
| 10 per 60 s | AI rate limit, namespace `2024077` |
| 193 | packages installed by `npm ci` |
| 4 | migrations `0001`–`0004` |

---

## 7. По-русски (черновик для репетиции)

**Блок 1 (45 с).** «Онлайн-книжный магазин: React и TypeScript, Cloudflare Workers,
D1 с FTS5 и Vectorize. Каталог — один GET /api/books; каждая цена и остаток на
экране — строка из D1, React их не хранит. Поиск в трёх режимах: подстрока, FTS5 и
семантика. Первые два дают те же две книги примерно за девять миллисекунд,
семантика — отдельный режим: эмбеддинг плюс Vectorize.»

**Блок 2 (60 с).** «Покупаю одну книгу. Клиент сгенерировал ключ запроса — он виден в
Network. Сервер вернул 201, номер заказа и цену из D1, остаток стал 4. Распроданная
книга — 409, заказ не создаётся. При двадцати параллельных покупателях остаток в
минус не уходит: CHECK и условный UPDATE, а не проверка в JavaScript.»

**Блок 3 (60 с).** «Сразу после покупки статус pending, после обновления processed.
Колонки status нет: статус вычисляется из события и таблицы обработанных событий. В
агрегате одна продажа на один заказ; повтор консьюмера остановит первичный ключ.
Тот же ключ запроса — тот же чек, изменённое тело — 409.»

**Блок 4 (45 с).** «Расширение — список учебников. Композитный ключ (курс, книга) и
флаг required. По умолчанию только обязательные — две для DB301; галочка добавляет
необязательную распроданную книгу. Фильтр живёт в SQL.»

**Блок 5 (30 с).** «Трассировка — 48 критериев с файлами. Оценка поиска: LIKE 9,3 мс,
FTS5 8,9 мс; вектор не измерен, потому что нужен свой деплой, и я оставил Not run, а
не чужие цифры. CI и деплой — следующий шаг.»

**Чего не говорить:** не называть непроверенное проверенным, не приписывать себе
чужие прогоны CI и деплой, не утверждать, что векторный поиск измерен.
