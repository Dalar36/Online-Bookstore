# Defense pack — 5-minute demonstration and instructor questions

This is a script, not evidence. Every claim points at a file that exists in this
repository; anything not executed is marked **Not run**. Written 2026-12-15 for
student **2024077 (Zhamsaranov Aldar)**, GitHub
`https://github.com/Dalar36/Online-Bookstore`.

Read the "Say the gaps first" section before the meeting. The submission is honest
about the state: local verification is complete; the deployment had a deliberate write
window and was restored read-only with real reindex, order/Queue round-trip, controlled
cron drain, real AI/RAG answers and the full three-method search evaluation recorded; CI
is green; the remaining gaps are named **Not run** items.

---

## 1. What Lab 4 asks for, and where each item lives

Lab 4 is about proving the system works and is ready for release — the deliverable is
evidence, with the hard rule "do not mark an unverified project as a completed final
release".

| # | Category | Item | Artefact in this repo | Status |
|---|---|---|---|---|
| 1 | Spec and DB | Specs 001–004 vs implementation | `docs/spec-convergence.md` | done (our schema dump) |
| 2 | | Complete traceability | `docs/traceability.md`, 49 rows | done |
| 3 | | Transaction and concurrency regression | `evidence/tests/lab2-concurrency.txt`, `.json` | done |
| 4 | | Queue idempotency and recovery | `evidence/tests/lab3-db-assertions.txt`, `evidence/browser/lab3-browser-db.txt`, `evidence/deployments/write-window-d1.txt`, `write-window-cron-drain.txt` | done (local simulator + deployed real round-trip + controlled cron drain; forced remote retry Not run) |
| 5 | | Extension SQL, API, UI | `evidence/api/api-course-*.txt`, `evidence/browser/course-*.jpeg`, `network-courses-t408.txt`, `lab3-courses-t408.txt` | done |
| 6 | Front end | TypeScript typecheck | `evidence/setup/typecheck.txt`, 0 errors | done |
| 7 | | React build | `evidence/setup/build.txt`, 202.9 kb | done |
| 8 | | Unit and UI tests | 28/28 + 25/25 | done |
| 9 | | Local Worker integration | 22/22 + 45/45 + 38/38 | done |
| 10 | | Full browser acceptance | `docs/browser-test-report.md`, 11 files in `evidence/browser/` | done (local) |
| 11 | | Complete browser report | same | done |
| 12 | Search evaluation | At least five fixed queries | 6 queries, `docs/search-evaluation.md` | done |
| 13 | | Compare LIKE, FTS5, Vectorize | LIKE, FTS5 and real vector measured (n=30 each; vector on our deployed Worker) | done |
| 14 | | Median latency and P@k | 5.72 / 5.62 / 543.64 ms; P@3, P@5 per query | done for three modes |
| 15 | | Explain SQL query plans | `EXPLAIN QUERY PLAN` in `evidence/search/search-eval.txt` | done |
| 16 | | Complete the evaluation document | `docs/search-evaluation.md` | done |
| 17 | GitHub | Real CI result (no PR planned) | repo `https://github.com/Dalar36/Online-Bookstore`, `main` at `2cb8088` at the 2026-12-16T01:47:21Z snapshot, tag `v1.0.0` at `87b27f4` pushed; CI runs `49534519859` (`main` @ `87b27f4`), `49534878053` (tag), `49538942278` (`main` @ `b6a6964`), `49559741648` (`main` @ `0d5e7f8`), `49692033962` (`main` @ `12fb457`), `49694174277` (`main` @ `d803bf6`) and `49695764370` (`main` @ `2cb8088`) all `success` (`evidence/deployments/github-ci-push-d803bf6.txt`; the seventh run was verified in chat) | done |
| 18 | Deployment | Remote Time Travel bookmarks | pre-window `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`; final after write/restore `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`; restore not attempted (`time-travel.txt`, `time-travel-final.txt`) | done |
| 19 | | Actual Cloudflare URL | `https://online-bookstore-2024077.2024077-f08.workers.dev`, restored read-only version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a` (write window `213cfb54-44ee-4c94-9d9f-e08f15df6599`) | done |
| 20 | | Remote read-only smoke | restored: health 200, `GET /api/books/1` price 3900 stock 4, `POST /api/orders` and `POST /api/dev/reindex` 403 `WRITES_DISABLED`; earlier static 3 × 200 (`restore-read-only.txt`, `smoke-read-only.txt`, `remote-static.txt`) | done |
| 21 | | 403 guard and 429 limit remotely | 403 `WRITES_DISABLED`; 12-call bursts (empty and populated index) → 11 × 200 then `429 RATE_LIMITED` (configured 10, observed 11; rejection 48–66 ms empty, 12 ms populated) (`remote-rate-limit-populated.txt`, `remote-rate-limit-clean.txt`) | done, discrepancy recorded |
| 22 | | Complete `docs/deployment-report.md` | written from the executed deployment results | done |
| 23 | Knowledge | AI error analysis and changes | `docs/ai-error-analysis.md` (9 real entries), `docs/changes.md` | done |
| 24 | | Spec convergence | `docs/spec-convergence.md` | done |
| 25 | | Wiki | `wiki/`, rules in `wiki/WIKI-RULES.md` | done |
| 26 | | Evidence index | `evidence/INDEX.md` | done |
| 27 | | Reflection | `docs/reflection.md` | done |

Items 17-22 are real outputs from the student's own GitHub repository and Cloudflare
account (`evidence/deployments/`). During the deliberate write window the agent executed
reindex → 6 vectors, a real order + Queue round-trip, remote D1 proof and a controlled
deployed `*/5` cron drain; after the student restored read-only, restored smoke, status
scoping, real ranked semantic/recommendation answers and the three-method search
evaluation ran (`remote-ai-real.txt`, `write-window-*.txt`, `evidence/search/`). Still
**Not run** and never faked: forced remote queue retry (AC-EVT-03) and deployed browser
rendering of real AI cards.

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
4. Show the measured table: LIKE median **5.72 ms**, FTS5 median **5.62 ms**, real
   vector median **543.64 ms** over 30 timed requests each (`SEARCH_EVAL_REMOTE` pointed
   at our Worker; vector ran on the populated demo index after the write window). Vector
   recall was 1.00 on Q1–Q5; the negative control `zzznomatch` returned five irrelevant
   books (0.5149–0.5444) at the old threshold 0.5 — that measurement led to approved
   CHG-004: the default is now `0.6`, so Q6 returns empty while every relevant Q1–Q5 id
   stays; the local threshold tests pass and the remote re-check awaits the redeploy.
   Locally the AI binding is absent, so the panel still shows the 503 failure state.

**Say:** «Точный поиск — единицы миллисекунд, FTS5 чуть стабильнее: у LIKE полный
скан таблицы, у FTS5 — виртуальный индекс. Семантика — отдельный режим: это
эмбеддинг плюс Vectorize, поэтому она в сотни раз медленнее, но находит смысл там, где
LIKE и FTS5 возвращают пусто (запросы про нормализацию и новичка в реляционных БД).»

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

Say exactly this: «Репозиторий запушен в GitHub, main на коммите 2cb8088, тег v1.0.0 на
87b27f4. Все семь прогонов Actions зелёные: шесть на main и один на теге — npm ci,
generate-types, typecheck, build и тесты прошли. Деплой был с временным окном записи:
я наполнил индекс шестью векторами, прошёл реальный заказ через Queue, проверил D1 и
cron-drain, затем вернул read-only деплой. После восстановления сняты реальные
семантические и RAG ответы, оценка поиска по трём методам и burst лимитера. Not run
остались только принудительный retry на реальном аккаунте и браузерная проверка AI-карточек
на деплое.»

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
> returns the same two books in the first two modes, around five to six milliseconds each.
> Semantic is a separate switch because it costs an embedding call plus a Vectorize
> query; on the deployed index it answered in about half a second and found conceptual
> matches that the lexical modes missed."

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
> actual result. The search evaluation measured LIKE at 5.72 ms, FTS5 at 5.62 ms and the
> real vector path at 543.64 ms over thirty requests each; the vector run used our own
> deployed Worker with `SEARCH_EVAL_REMOTE` set explicitly. During a deliberate write
> window I populated the demo index with six vectors, then restored read-only; the real
> Queue round-trip, a controlled cron drain, semantic and recommendation answers, and the
> CHG-003 generation check are all recorded. Forced remote retry and browser rendering of
> the real AI cards remain Not run. Spec convergence lists the remaining process items
> with owners. Typecheck is clean, the build is 202.9 kb, and 158 local tests pass."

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
| Why is semantic search slow? Is it measured? | Yes - on our deployed Worker with a populated 6-vector index, `SEARCH_EVAL_REMOTE` set, 30 timed requests: at the current 0.6 threshold vector median **529.03 ms** versus LIKE **8.03 ms** / FTS5 **7.57 ms** (the historical 0.5 run measured 543.64 / 5.72 / 5.62). It includes a real Workers AI embedding, Vectorize query and D1 hydration. It ranked the semantically relevant books first on Q4/Q5 where lexical modes returned nothing; at the old threshold 0.5 the negative control `zzznomatch` still returned five irrelevant books (0.5149-0.5444), which led to approved CHG-004. After the student redeployed 0.6, `zzznomatch` returns `{"books":[]}` on 5/5 trials while Q1-Q5 keep recall 1.00. I also removed the sample script's hard-coded fallback URL so it can never measure a foreign deployment again (`docs/ai-error-analysis.md` entry 1). |
| How do you know nothing leaked on failure? | The 503 body is a constant message; provider text is logged server-side only. Captured in `lab3-ai-unavailable.txt`. |
| Is CI green? | Yes - eight real runs: [49534519859](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534519859) (`main` @ `87b27f4`), [49534878053](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534878053) (tag `v1.0.0` @ `87b27f4`), [49538942278](https://github.com/Dalar36/Online-Bookstore/actions/runs/49538942278) (`main` @ `b6a6964`), [49559741648](https://github.com/Dalar36/Online-Bookstore/actions/runs/49559741648) (`main` @ `0d5e7f8`), [49692033962](https://github.com/Dalar36/Online-Bookstore/actions/runs/49692033962) (`main` @ `12fb457`), [49694174277](https://github.com/Dalar36/Online-Bookstore/actions/runs/49694174277) (`main` @ `d803bf6`), [49695764370](https://github.com/Dalar36/Online-Bookstore/actions/runs/49695764370) (`main` @ `2cb8088`) and [49701325441](https://github.com/Dalar36/Online-Bookstore/actions/runs/49701325441) (`main` @ `85506c9`), all `completed` / `success`; each `verify` job ran checkout, Node setup, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build` and `test` with every step `success` (`evidence/deployments/github-ci-push-d803bf6.txt`; the seventh and eighth runs were verified in chat). No PR was opened - that was the approved decision. |
| Is the deployed database writable? | No — the write window was closed: restored read-only version `ac1e7c9c…` has `WRITES_ENABLED=false` and `AI_INDEXING_ENABLED=false`; `POST /api/orders` and `POST /api/dev/reindex` returned `403 WRITES_DISABLED` (`evidence/deployments/restore-read-only.txt`); locally the guard is proven by integration phase A. The demo index stays populated with the 6 vectors indexed during the window. |
| What is not verified? | Forced remote queue retry (AC-EVT-03; local fakes prove it), deployed browser rendering of real AI cards, `wrangler dev --remote`, Time Travel restore, mobile/throttling/a11y. All marked **Not run**, not passes. |
| Why is there an `evidence/_inherited/` folder on disk? | It is a local archive of the sample project's material that came with the copy, excluded from git (`.gitignore`), explained in its README and never cited as ours; the repository itself contains only our own evidence. |

---

## 5. Say the gaps first

1. Repository `https://github.com/Dalar36/Online-Bookstore`, `main` at `85506c9` after the
   CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8` =
   write-window evidence + docs, `12fb457`, `d803bf6`, `2cb8088` = CI-recording docs and
   snapshots, `85506c9`), clean working tree at the 2026-12-16T02:26Z capture, 315 tracked
   files; CI green on `main` (`49534519859`, `49538942278`, `49559741648`, `49692033962`,
   `49694174277`, `49695764370`, `49701325441`) and tag `v1.0.0` (`49534878053`)
   (`evidence/deployments/github-ci-push-d803bf6.txt`; the seventh and eighth runs were
   verified in chat). No PR was opened (approved decision), commits are on `main` rather
   than a feature branch, and tag `v1.0.0` still peels to `87b27f4` even though the
   write-window evidence and docs came later. This documentation update commit triggers
   the ninth identical `verify` run, reported in chat.
2. Ranked real AI answers and the CHG-003 generation check **were executed** on the
   restored read-only deployment after the write window populated the index with 6
   vectors: semantic Q5/Q4 `200` with real scores and 16/16 D1 hydration matches;
   recommendation `200` in 2439 ms with non-empty answer and book 1 price/stock matched.
   Negative-control Q6 `zzznomatch` returned five irrelevant books (0.5149-0.5444) at
   the old threshold 0.5 - that measurement led to approved CHG-004 (`0.6`). The student
   redeployed it on 2026-12-16 (version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`): Q6 is now
   `{"books":[]}`, Q1-Q5 keep recall 1.00, and the out-of-domain recommendation on the
   populated index returns `{"answer":"No relevant verified books found.","books":[]}`
   (`evidence/deployments/redeploy-06-remote.txt`).
3. The deliberate write window also produced a real order #1 + Queue round-trip
   (`pending` → `processed`), remote D1 proof (one order/item/event/processed/sales row,
   stock `4/3/8/7/4/0` sum 26) and a **controlled** deployed `*/5` cron drain: event 1's
   `published_at` was reset to `NULL` after processing, the next tick set it to
   `13:00:30`, and `processed_at`, processed rows and `sales_qty` stayed unchanged — not
   a natural crash and not a forced consumer failure.
4. The resource gate T302 is done: account, D1, Queue, both Vectorize indexes and the
   deployment exist and are recorded in `evidence/deployments/`; the task list shows T302
   checked, T338 partially executed (forced remote retry remains **Not run**) and T342
   partially done.
5. **Still Not run**: forced remote queue retry (AC-EVT-03; proven with local fakes),
   deployed browser rendering of real AI cards (deployed API checks ran), `wrangler
   dev --remote`, Time Travel restore, mobile/throttling/a11y.
6. The configured `AI_LIMITER` `limit: 10` accepted 11 requests before `429` on both the
   empty-index and populated-index bursts after idle; rejection is fast and no AI work
   runs after rejection. Recorded as observed; no code or config change made.
7. `docs/proposal.md` was approved by the student on 2026-12-15; the approval is recorded in the file.
8. `npm ci` reports 11 advisories (1 moderate, 6 high, 4 critical). They were not
   "fixed" with `npm audit fix --force`, because that would change the locked tree
   without review.
9. The constitution is ratified (`C-02`, 2026-12-16), `T408` is closed with a local
   browser/Network/direct-SQL pass, and CHG-004 is approved and implemented locally.

---

## 6. Numbers cheat sheet

| Number | Meaning |
|---|---|
| 6 | books in the seed; book 6 stock 0 |
| 49 | AC rows in `docs/traceability.md` |
| 158 | local tests: 28 unit + 25 UI + 22 + 45 + 38 integration |
| 12 | FTS5 trigger checks in `npm run test:fts` |
| 202.9 kb / 207,757 bytes | `public/assets/app.js` |
| 20 / 20 / 20 / 0 | concurrency: committed / rejected / replays / negative stock |
| 112 / 9 | D1 assertions PASS in Lab 2 / Lab 3 |
| 90 | search measurements (6 queries × 3 modes × 5 trials) |
| 5.72 / 5.62 / 543.64 ms | median LIKE / FTS5 / real vector (n=30 each, 0 failures) |
| 10 per 60 s | AI rate limit, namespace `2024077` (observed 11 allowed before 429) |
| 6 | vectors in the populated demo index (`{"indexed":6}`, IDs 1–6) |
| 193 | packages installed by `npm ci` |
| 4 | migrations `0001`–`0004` |

---

## 7. По-русски (черновик для репетиции)

**Блок 1 (45 с).** «Онлайн-книжный магазин: React и TypeScript, Cloudflare Workers,
D1 с FTS5 и Vectorize. Каталог — один GET /api/books; каждая цена и остаток на
экране — строка из D1, React их не хранит. Поиск в трёх режимах: подстрока, FTS5 и
семантика. Первые два дают те же две книги примерно за пять-шесть миллисекунд,
семантика — отдельный режим: эмбеддинг плюс Vectorize, на нашем индексе — около
полусекунды, зато находит смысл там, где точный поиск пуст.»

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

**Блок 5 (30 с).** «Трассировка — 49 критериев с файлами. Оценка поиска: LIKE 5,72 мс,
FTS5 5,62 мс, реальный вектор 543,64 мс; вектор измерен на нашем деплое с явно
заданным SEARCH_EVAL_REMOTE. Порог 0,6 утверждён (CHG-004) и реализован локально.
Было временное окно записи: индекс наполнен шестью
векторами, прошёл реальный заказ с Queue и контролируемый cron-drain, потом деплой
возвращён в read-only. После восстановления сняты реальные AI-ответы, RAG и burst
лимитера. Not run — только принудительный retry на реальном аккаунте и браузерные
AI-карточки на деплое. Семь прогонов CI зелёные — шесть на main и один на теге;
последний — на коммите 2cb8088.»

**Чего не говорить:** не называть непроверенное проверенным (forced remote retry и
браузерные AI-карточки на деплое — Not run), не приписывать себе чужие прогоны CI и
деплой, не выдавать контролируемый cron-reset за естественный сбой.
