# Database Theory and Application Capstone Project
## Online Bookstore — Full-Stack Agile SDD with React, OpenClaw and Spec Kit

**Full-stack TypeScript · React + TypeScript (TSX) Browser UI · Cloudflare Workers/D1/Durable Objects/Queues/Workers AI/Vectorize · Single OpenClaw `main` Agent · GitHub Spec Kit · Project Wiki (Karpathy Wiki Skill) · Obsidian · Telegram · GitHub PR & CI**

**Course dates:** November 24, December 1, 3, 8 and 10, 2026 (five sessions, plus Lab 0)  
**Revision:** November 24, 2026 — React full-stack edition, Rev. 2 (review fixes; see Appendix D)  
**Focus:** Relational modeling → SQL → indexing/FTS5 → transaction integrity → concurrency → asynchronous processing → semantic search/RAG → individual data-model extension → verification.

> **Evidence policy:** This is a revised teaching plan, not an executed project. Commands, filenames, JSON, SQL, test outcomes and resources are proposed contracts/examples. Replace placeholders using the actual instructor-provided starter ZIP and installed tool versions. Do not invent test passes, Cloudflare IDs, deployment URLs, logs or screenshots. The starter ZIP is planned, not included in this document; its actual contents have not been inspected. Keep all destructive and purchase tests local; remote AI/Vectorize and any isolated remote Queue verification require explicit approval and may consume account usage.

---

# 1. Project Overview and Learning Outcomes

Students develop an Online Bookstore that customers can actually use in a browser. The React client is the presentation layer; a TypeScript Worker owns API validation, business rules and database access. D1 is the authoritative relational store. The purpose of the project is not simply to build a beautiful website or deploy a Worker: it is to demonstrate that a real application preserves and retrieves correct data.

## 1.1 Learning outcomes

1. Design a normalized relational model (3NF) and explain PK, FK, UNIQUE, CHECK, cardinality and M:N junction tables.
2. Implement a typed full-stack application, connecting React (TSX) to real Worker APIs and D1 through parameterized SQL.
3. Compare basic SQL search, indexed search, FTS5 and semantic vector search, including correctness and measured performance.
4. Prove atomic purchases, stock integrity, idempotency and concurrent access; explain the optional role of Durable Objects in coordination.
5. Implement a transactional outbox and at-least-once Queue processing with idempotent consumers.
6. Use Workers AI and Vectorize for semantic search and RAG whose book IDs, prices and stock are grounded in D1.
7. Extend the system with a new relational entity or meaningful relationship, migration, API, React UI and tests.
8. Maintain living specifications with Spec Kit; use one OpenClaw main agent and project-local wiki evidence, and defend actual SQL, tests and decisions.

## 1.2 Mandatory browser journey (Definition of Done)

A customer opens the application → browses the catalog → searches by keyword → selects a book → selects quantity → submits a simulated purchase → sees a real order receipt → refreshes and observes changed inventory → searches by meaning → asks for a recommendation → opens the recommended book → uses the student's individual extension.

- Catalog, search results, prices, stock, order IDs and extension records must come from real Worker APIs. Hard-coded books are allowed in UI tests only.
- Search executes in the backend. Client-side filtering of previously loaded books does **not** satisfy SQL/FTS5/semantic search requirements.
- Demonstrate a sold-out or insufficient-stock response and a safe retry; verify the order, order item and outbox rows directly in D1.
- React screenshots are necessary but not sufficient. Match each demo to API results, SQL queries and automated tests.
- Use synthetic customers and simulated purchases only. Payments, real customer accounts, public admin interfaces and real personal data are outside the shared scope.

# 2. Schedule — Lab 0 + Five Sessions

| Date | Review at the start of class | Lecture and Lab started in class | Due |
|---|---|---|---|
| Before or at start of Nov 24 | — | **Lab 0:** unzip starter, tools, main agent, Spec Kit, React shell, D1 health, proposal | Review 1 (starter-dependent items may move to Lab 1) |
| **Nov 24 (Tue)** | Review 1 — Proposal, user story, ACs, environment | **Lab 1:** relational schema, ERD, catalog/search API and React UI | Dec 1 |
| **Dec 1 (Tue)** | Review 2 — Spec, ERD, SQL and working browser catalog/search | **Lab 2:** Core A, FTS5, purchase transaction, stock, idempotency, outbox, purchase UI | Dec 3 |
| **Dec 3 (Thu)** | Review 3 — Core A live purchase, concurrency and D1 proof | **Lab 3:** Core B, Queue, semantic search, RAG and individual extension UI | Dec 8 |
| **Dec 8 (Tue)** | Review 4 — Core B and individual innovation, full-stack demo | **Lab 4:** regression, search evaluation, PR/CI, deployment, traceability and wiki lint | Dec 10 |
| **Dec 10 (Thu)** | Review 5 — Final Database Capstone Defense | **Lab 5:** final submission, feedback, reflection and tag | Dec 10 |

## 2.1 Three Sprints

| Sprint | Dates | Goal |
|---|---|---|
| 1 — Foundation & Integrity | Nov 24–Dec 3 | Core A: normalized schema, real SQL-backed React catalog, FTS5, atomic order, concurrency, outbox |
| 2 — Advanced Database & Innovation | Dec 3–8 | Core B: Queue, semantic search, RAG, individual extension with relational evidence |
| 3 — Verify & Release | Dec 8–10 | Final verification, deployment, traceability, wiki, defense |

The DB core is due December 3; the remaining common features and individual extension are due December 8. The final verified release is due December 10. Each Review presents the work of the preceding Lab; most implementation happens between classes.

**Sprint 2 load management:** Sprint 2 is only five days and contains Queue, Vectorize, RAG and the individual extension. Because the extension spec (`specs/004-*`) is drafted in Lab 1, students may start the extension migration, API and tests as soon as (a) the 004 spec and tasks are approved and (b) the `core-a` tag exists — they do not need to wait for the Lab 3 lecture. The extension migration must still be numbered after the FTS5 migration, and it is still reviewed on December 8.

# 3. Full-Stack Architecture

## 3.1 Runtime architecture

```text
                         Customer Browser
              React + TypeScript (TSX) + CSS
           Catalog | SQL/FTS Search | Book Detail
           Purchase | Receipt | Semantic Search
                RAG Recommendations | Extension
                              |
                  same-origin fetch('/api/...')
                              v
                  Cloudflare Worker (TypeScript)
                Routing | Validation | Business Rules
                /             |              \
               v              v               v
            D1 SQL       Durable Objects      Workers AI
        books, customers   (coordination)     embeddings / LLM
        orders, items,         |                |
        order_events <---------+                v
           |                               Vectorize
           | committed outbox              book IDs / scores
           v                                    |
        Queue producer                          v
           |                               D1 hydration
           v                           verified price / stock
        Queue consumer --> D1 processed_at

        Worker static assets: HTML + CSS + compiled React JS
```

D1 remains the source of truth even when a Durable Object coordinates requests or Vectorize ranks results. A DO is not a second inventory database. Queue messages carry references to committed outbox rows, not the authoritative order state. RAG never invents product details.

## 3.2 Development architecture

```text
Student --> Telegram --> existing OpenClaw main agent
                            |
                 explicit project selection
                            v
                    online-bookstore repo
          AGENTS.md | skills/ | .specify/ | specs/
                            |
       Specify -> Clarify -> Plan -> Tasks -> Approve
                            |
          TypeScript + TSX + SQL -> Vitest -> D1 proof
                            |
                 GitHub PR / CI / human approval
                            |
                Student-approved Cloudflare release
                            |
          sanitized evidence -> Karpathy Wiki Skill
                            |
                 Project Wiki <--> Obsidian
```

## 3.3 Technology responsibilities

| Technology | Responsibility |
|---|---|
| React + TypeScript (TSX) | Components, controlled forms, fetch, loading/error/empty states, order receipt, extension UX |
| Worker static assets | Same-origin delivery of HTML, CSS and compiled React bundle |
| Workers (TypeScript) | API, input validation, parameterized D1 operations, purchase, events and AI orchestration |
| D1 | Relational schema, constraints, JOIN, GROUP BY, indexes, FTS5, atomic batch, outbox |
| Durable Objects | Optional inventory coordination implementation/advanced exercise; all students explain coordination versus SQL constraints |
| Queues | Asynchronous outbox delivery and retry; idempotent consumer |
| Workers AI | Embeddings and recommendation generation |
| Vectorize | Similarity search over book IDs, matching embedding dimension |
| GitHub/Actions | Source history, reviews and repeatable CI; student-approved deployment |
| OpenClaw `main` | One shared agent; reads selected project rules, assists implementation and verification |
| Spec Kit | Authoritative requirements, plan, tasks and convergence |
| Karpathy Wiki Skill / Obsidian | Project-local knowledge ingestion, query, lint and evidence backlinks |
| Telegram | Student instructions, questions, approvals, agent reports |

**Durable Objects policy:** The original Database capstone makes DO optional for concurrent purchase. Keep it as an available stack component and teach it in Lab 2; the mandatory concurrency result is enforced in D1 whether or not DO is implemented. A DO implementation must pass the same SQL integrity tests and is not required for full common-core credit. The other eight common features (CORE-01 to CORE-04 and CORE-06 to CORE-09) retain their original deadlines.

# 4. Common System and Individual Extensions

| ID | Required feature | Database concept | React feature | Review |
|---|---|---|---|---|
| CORE-01 | Book Catalog | D1 CRUD, relational model | Catalog, category and detail | Dec 1 |
| CORE-02 | Book Search | SQL, INDEX, FTS5 | Keyword search, empty/error results | Dec 1; FTS5 Dec 3 |
| CORE-03 | Customer & Order | PK/FK, JOIN, 3NF | Demo customer, order receipt | Dec 3 |
| CORE-04 | Purchase Transaction | Atomicity, stock integrity | Quantity, buy, confirmation | Dec 3 |
| CORE-05 | Concurrent Purchase | Concurrency, idempotency; DO option | Two browser sessions, stock refresh | Dec 3 |
| CORE-06 | Order Events | Transactional outbox, Queue, idempotency | Order processing status | Outbox Dec 3; consumer Dec 8 |
| CORE-07 | Semantic Search | Embeddings, Vectorize, D1 hydration | Semantic search tab | Dec 8 |
| CORE-08 | Recommendation | Workers AI, RAG grounded in D1 | Ask AI, verified book cards | Dec 8 |
| CORE-09 | Testing & Deployment | Database and full-stack verification | Deployed React bundle and API | Dec 10 |

## 4.1 Common data model

```mermaid
erDiagram
    CATEGORIES ||--o{ BOOKS : classifies
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--|{ ORDER_ITEMS : contains
    BOOKS ||--o{ ORDER_ITEMS : purchased_as
    ORDERS ||--o{ ORDER_EVENTS : emits
```

| Table | Suggested important columns (students approve actual schema) |
|---|---|
| categories | id PK, name UNIQUE |
| books | id PK, category_id FK, title, author, description, price_cents, stock CHECK >= 0 |
| customers | id PK, demo identifier |
| orders | id PK, customer_id FK, request_key UNIQUE, created_at |
| order_items | order_id FK, book_id FK, quantity CHECK > 0, unit_price_cents, composite PK (order_id, book_id) |
| order_events | id PK, order_id FK, event_type, created_at, published_at, processed_at; UNIQUE(order_id,event_type) for the single order.created event |

Lab 3 adds two consumer-side tables (Section 11, Step 3) so that idempotent processing has an observable effect: `processed_events` (event_id PK, FK to order_events) and `sales_daily` (day, book_id FK, qty_sold; composite PK (day, book_id)). They belong in the Lab 3 migration, not in `0001_initial.sql`. `sales_daily` is a deliberately materialized read model derived from `order_items`; students must explain why it is a controlled denormalization (a projection that can be rebuilt from authoritative rows), not a 3NF violation of the core model.

Money uses integer cents. The order item's unit price is an immutable purchase-time fact, not a duplicate of the current catalog price. Explain 3NF and historical snapshots; specify NULL policy and integer constraints, foreign keys and indexes. For the common checkout, one order purchases one book type with positive integer quantity; multi-book atomic checkout is an extension. Never trust a browser-supplied price or stock.

## 4.2 Individual extension — choose one

| Topic | Added tables / relation | Required browser interaction | SQL verification |
|---|---|---|---|
| University Textbook Store (recommended) | courses, course_books | select course → linked textbooks | M:N, JOIN, duplicate prevention |
| Used Book Marketplace (recommended) | sellers, used_listings | select a used copy → purchase | last-copy double-sale prevention |
| Personalized Learning Bookstore | skills, book_skills, skill_prerequisites | select skill → ordered learning books | prerequisites, D1-backed recommendations |
| Book Rental System | loans, loan_copies | borrow / return demo copy | overlapping loans, overdue |
| Book Review & Rating | reviews, ratings | submit demo review, see aggregate | uniqueness, AVG/GROUP BY |
| Wishlist & Price Alert | wishlists, price_history | save book, view price changes | JOIN and idempotent events |
| Multilingual Bookstore | book_translations | language selection and search | translation relation, search correctness |
| Hybrid Search Engine | search_evaluations | compare FTS5/vector/hybrid | relevance, latency, persisted evaluations |
| Multi-Book Checkout | extended orders/order_items | cart → atomic checkout | rollback if any item unavailable |
| Smart Inventory Forecasting | inventory_movements, reorder_rules | view inventory trend / threshold | aggregation, persisted movements |

A different topic requires instructor approval. The extension must add a meaningful data entity/relationship, a migration, API, visible React interaction and at least two normal and one failure/boundary automated test. A cosmetic UI change alone is not an extension.

# 5. React Front-End and API Contract

## 5.1 React components by Lab

| Component | Responsibility | Introduced |
|---|---|---|
| App / StatusMessage | navigation, shared state, accessible status/errors | Lab 0–1 |
| BookCatalog / BookCard | list and select D1 books | Lab 1 |
| KeywordSearch / BookDetail | controlled search form; real SQL API; details | Lab 1 |
| PurchaseForm / OrderReceipt | quantity, demo customer, request key, receipt | Lab 2 |
| OrderEventStatus | status for the current synthetic order | Lab 3 |
| SemanticSearch | natural-language query, ranked verified books | Lab 3 |
| RecommendationPanel | question, generated explanation, D1 book cards | Lab 3 |
| ExtensionPanel | specific student feature | Lab 3 |

```text
public/index.html (#root)
  -> client/main.tsx (createRoot)
     -> App.tsx
        -> Catalog / Search / BookDetail / Purchase / Receipt
        -> SemanticSearch / Recommendation / Extension
           -> client/api.ts -> same-origin Worker /api/*
```

Use `useState` for form values and pending/error state, `useEffect` for initial catalog fetch, and stable callbacks or explicit refresh after mutations. `useMemo` may derive presentation-only values, but is not the database search engine. Use labeled controls, keyboard navigation, `role="status"` or `aria-live`, empty/loading/error states, and React default escaping; do not render AI output as raw HTML.

## 5.2 Proposed API contract — align with actual starter and approve in specs

| Method/path | Input | Expected successful result / error |
|---|---|---|
| GET /api/health | — | 200 health; Lab 0 D1 SELECT 1 |
| GET /api/categories | — | 200 `{categories:[...]}` |
| GET /api/books | — | 200 `{books:[...]}` |
| GET /api/books/search?q=database | nonempty query | 200 `{books:[...]}` max 10; no match `[]`; 400 empty/invalid |
| GET /api/books/:id | positive ID | 200 book; 404 absent |
| POST /api/orders | `{customerId,bookId,qty,requestKey}` | 201 new receipt; 200 same-payload retry; 400 `INVALID_INPUT`; 403 `WRITES_DISABLED`; 404 `CUSTOMER_NOT_FOUND` / `BOOK_NOT_FOUND`; 409 `INSUFFICIENT_STOCK` or `IDEMPOTENCY_CONFLICT` |
| GET /api/orders/:id/status | order ID + `X-Request-Key` header equal to the order's request key | 200 current event status; 404 absent **or** key mismatch (same response, so order IDs cannot be probed) |
| GET /api/books/semantic?q=... | query | 200 ranked D1 book records with scores; empty match; 503 if dependency unavailable |
| POST /api/recommendations | `{question}` | 200 `{answer,books:[...]}`; no verified match or 503; 429 `RATE_LIMITED` |
| GET /api/courses/:id/books | example extension | 200 linked books; 404 unknown course |

Book records use `{id,title,author,priceCents,stock}` plus approved fields. Receipt example: `{orderId,bookId,qty,unitPriceCents,totalCents}`. Replayed receipts must preserve purchase-time values, not recalculate from current book price. The status endpoint is proposed to make Queue processing visible; do not expose another user's order data. Order IDs are sequential integers, so an ID alone must never grant access (IDOR). The scoped access mechanism for this course is the request key: the browser already holds an unguessable `crypto.randomUUID()` for the purchase, so the status request sends it in the `X-Request-Key` header (never in the query string, logs, evidence or Wiki) and the Worker compares it with the stored `orders.request_key` using parameterized SQL.

**Error envelope (mandatory for every non-2xx API response):**

```json
{"error": {"code": "INSUFFICIENT_STOCK", "message": "Only 0 copies available."}}
```

The HTTP status alone is not enough: 409 covers both `INSUFFICIENT_STOCK` and `IDEMPOTENCY_CONFLICT`, and the UI must react differently (refresh stock vs. start a new purchase intent). Codes are part of the approved contract; messages are human-readable and must not leak SQL, stack traces or D1 internals. Unexpected failures return 500 `INTERNAL_ERROR`.

**Write guard:** every mutating route (`POST /api/orders`, extension mutations, any outbox drain operation) first checks `env.WRITES_ENABLED === "true"`; otherwise it returns 403 `WRITES_DISABLED` without touching D1. The committed `wrangler.jsonc` default is `"false"`, local development sets `"true"` in `.dev.vars`, and integration tests set it in the test bindings. This is how "deployed smoke is read-only" is enforced in code rather than by convention.

**Cost guard:** `/api/books/semantic` and `/api/recommendations` call Workers AI on every request. On a deployed URL they must be rate-limited (for example a Workers Rate Limiting binding, verified against the installed Wrangler version) or placed behind Cloudflare Access, returning 429 `RATE_LIMITED` when exceeded. If starter uses another route shape, document and approve one contract, update API, UI and tests together. Route exact search/semantic paths before dynamic `:id` handling.

## 5.3 Browser state rules

- Generate `crypto.randomUUID()` once per logical purchase; keep it and the exact payload through ambiguous network failure. Reuse that key for retry, not for a new purchase. A pending button prevents accidental clicks but is not server-side idempotency. After confirmed success, show the receipt and start a new key only for a new purchase intent. If page reload loses an unresolved key, do not blindly resubmit; the demo must explain that limitation or implement safe scoped recovery.
- Refetch D1-backed inventory after success or a stock conflict. Never optimistically subtract stock as authoritative data.
- Distinguish invalid input, sold out, no results, unavailable dependency, pending and successful order by the error envelope `code`, not by HTTP status alone. Do not show success on HTTP errors. `INSUFFICIENT_STOCK` → refetch stock and show sold-out; `IDEMPOTENCY_CONFLICT` → explain that the key belongs to a different purchase and start a new intent; `WRITES_DISABLED` → show "purchases are disabled on this deployment".
- Do not include account secrets, AI keys or admin tokens in the React bundle, query strings, evidence or Wiki. Never use real payment information.
- Search race handling: abort previous requests or ignore obsolete results so a slower response cannot replace the newest query. The submit-locked `KeywordSearch` example below prevents overlap by disabling input; `SemanticSearch` and `RecommendationPanel` (slower, AI-backed) must use an `AbortController` per request and abort the previous one when a new query is submitted or the component unmounts.

## 5.4 Example client API skeleton (target, not starter code)

```ts
// client/types.ts
export type Book = {
  id: number; title: string; author: string;
  priceCents: number; stock: number;
};
export type Purchase = {
  customerId: number; bookId: number; qty: number; requestKey: string;
};
export type Receipt = {
  orderId: number; bookId: number; qty: number;
  unitPriceCents: number; totalCents: number;
};
```

```ts
// client/api.ts
import type { Book, Purchase, Receipt } from './types';
export type ErrorCode =
  | 'INVALID_INPUT' | 'WRITES_DISABLED' | 'CUSTOMER_NOT_FOUND' | 'BOOK_NOT_FOUND'
  | 'INSUFFICIENT_STOCK' | 'IDEMPOTENCY_CONFLICT' | 'RATE_LIMITED'
  | 'DEPENDENCY_UNAVAILABLE' | 'INTERNAL_ERROR' | 'UNKNOWN';
export class ApiError extends Error {
  constructor(public status: number, public code: ErrorCode, message: string) {
    super(message);
  }
}
async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  if (!r.ok) {
    // Error envelope: {error:{code,message}}; tolerate non-JSON (e.g. proxy) errors.
    const body = await r.json().catch(() => null) as
      { error?: { code?: ErrorCode; message?: string } } | null;
    throw new ApiError(r.status, body?.error?.code ?? 'UNKNOWN',
      body?.error?.message ?? `HTTP ${r.status}`);
  }
  return await r.json() as T; // validate response shape at the real boundary
}
export const getBooks = () => json<{books: Book[]}>('/api/books');
export const searchBooks = (q: string, signal?: AbortSignal) =>
  json<{books: Book[]}>(`/api/books/search?q=${encodeURIComponent(q)}`, {signal});
export const purchase = (body: Purchase) => json<Receipt>('/api/orders', {
  method: 'POST', headers: {'Content-Type': 'application/json'},
  body: JSON.stringify(body),
});
export const getOrderStatus = (orderId: number, requestKey: string) =>
  json<{status: 'pending' | 'processed'}>(`/api/orders/${orderId}/status`, {
    headers: {'X-Request-Key': requestKey}, // header, never query string
  });
```

The `signal` parameter of `searchBooks` is optional: the submit-locked `KeywordSearch` below does not need it, while AI-backed components must pass one (Section 5.3).

```tsx
// client/main.tsx
import { createRoot } from 'react-dom/client';
import App from './App';
const root = document.getElementById('root');
if (!root) throw new Error('Missing React root');
createRoot(root).render(<App />);
```

Example keyword search component (submit-only, prevents overlapping requests; App renders results and catalog):

```tsx
import { useState } from 'react';
import { searchBooks } from '../api';
import type { Book } from '../types';
export function KeywordSearch({ onResults }: { onResults: (b: Book[]) => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  return <form onSubmit={async e => {
    e.preventDefault();
    if (!q.trim() || busy) return;
    setBusy(true); setStatus('Searching…');
    try {
      const {books} = await searchBooks(q);
      onResults(books); setStatus(books.length ? `${books.length} results` : 'No match');
    } catch { onResults([]); setStatus('Search failed. Please retry.'); }
    finally { setBusy(false); }
  }}>
    <label htmlFor="keyword">Title or author</label>
    <input id="keyword" value={q} disabled={busy} onChange={e => setQ(e.target.value)} />
    <button disabled={busy || !q.trim()}>Search</button>
    <p role="status">{status}</p>
  </form>;
}
```

This intentionally calls the Worker instead of filtering the catalog with JavaScript. API/UI tests must verify the request and response contract; real browser checks must use real data.

# 6. Unified Repository and Starter ZIP

## 6.1 Target repository (final state, not the contents of the initial ZIP)

```text
online-bookstore-<student-id>/
├── README.md
├── AGENTS.md
├── package.json / package-lock.json
├── tsconfig.base.json / tsconfig.json
├── worker-configuration.d.ts       # generated by wrangler types
├── wrangler.jsonc
├── vitest.config.ts
├── .gitignore / .dev.vars.example
├── .github/workflows/ci.yml
├── .specify/memory/constitution.md
├── .agents/skills/                 # generated Spec Kit skills
├── skills/
│   ├── bookstore-sdd/SKILL.md
│   └── bookstore-wiki/SKILL.md
├── specs/
│   ├── 001-catalog-search/         # spec.md, plan.md, data-model.md, tasks.md
│   ├── 002-purchase/
│   ├── 003-events-recommendation/
│   └── 004-individual-extension/
├── src/
│   ├── index.ts
│   ├── routes/                    # catalog, search, orders, semantic, recommend
│   ├── services/                  # purchase, outbox, embeddings, retrieval
│   ├── durable-objects/           # optional coordination implementation
│   └── queue/consumer.ts
├── client/
│   ├── tsconfig.json
│   ├── main.tsx / App.tsx
│   ├── api.ts / types.ts
│   └── components/                # catalog, search, purchase, AI, extension
├── public/
│   ├── index.html / styles.css
│   └── assets/app.js              # GENERATED, gitignored
├── migrations/                    # student-authored graded schema
│   ├── 0001_initial.sql            # Lab 1
│   ├── 0002_fts.sql                # Lab 2
│   └── 0003_extension.sql          # Lab 3 (number adjusted to actual sequence)
├── sql/seed.sql                   # adapt provided demo data to approved schema
├── scripts/                       # vector indexing / verification helpers
├── tests/
│   ├── tsconfig.json
│   ├── unit/ / ui/                # Vitest + React Testing Library / jsdom
│   ├── integration/ / concurrency/ / regression/
│   └── fixtures/
├── docs/
│   ├── proposal.md / ai-prompt-log.md / changes.md
│   ├── traceability.md / reviews.md / reflection.md
│   ├── browser-test-report.md / deployment-report.md
│   └── search-evaluation.md
├── evidence/                      # actual sanitized outputs
│   ├── setup/ / sql/ / browser/ / tests/ / ci/ / deployments/
└── wiki/                          # open as an Obsidian vault
    ├── WIKI-RULES.md
    ├── raw/                       # student-approved evidence snapshots
    ├── sources/                   # links to specs, evidence, commit SHAs
    ├── index.md / log.md
    ├── design-decisions.md
    └── test-results-and-lessons.md
```

The approved `specs/` are authoritative for intended behavior; migrations, code and executed tests demonstrate actual behavior. `wiki/` is derivative knowledge, never an alternative requirements store. Use this one wiki path rather than duplicating the original `docs/llm-wiki/` structure. If the starter has the old structure, migrate it once with approval and update links and rules.

## 6.2 Instructor-provided starter ZIP contract

Proposed name: `online-bookstore-full-stack-starter.zip`. Distribute one version to the whole class. It should include a Worker skeleton with `/api/health`, React shell mounted at `#root`, typed API helper, CSS, split TypeScript configs, dependency lockfile, baseline UI/unit test, D1 binding placeholders, CI skeleton, sample book data, project AGENTS.md and templates. Optional DO/Queue/AI/Vectorize scaffolds may be present but must not require remote resources to start Lab 0.

**Preserve the original database assessment:** The starter must not include a completed six-table schema, final SQL queries, purchase transaction implementation, FTS5 migration, working RAG or completed individual extension. Students create and explain these in Labs 1–3. Starter UI can show a shell and clear “not implemented” states. Do not pretend a shell or fixture is a working database application. If the actual starter contains a completed baseline, the instructor must mark provided code and assess a separately designed/revised schema, SQL and tests rather than awarding credit for copied work.

Instructor preflight: extract into a fresh directory, `npm ci`, generate types, typecheck, build, run starter tests, open browser, verify health route and record exact version/commit. Also install the pinned Spec Kit tag, run the exact `specify init` command from the README in a scratch copy, and record which files it generates (Section 7.2). Supply a ZIP checksum and a README with supported Node version, scripts, and required resource setup. Do not include node_modules, live tokens, account IDs from another student or local database files.

## 6.3 TypeScript, React and test toolchain

Use Node 22 or a supported course-approved version. Worker source is `.ts`; browser components are `.tsx`; tests are `.ts` or `.tsx`; migrations are SQL. Separate Worker runtime types, browser DOM/React JSX types, and test/Node types using separate tsconfig projects. `wrangler types` generates binding types; re-run when adding bindings. Lock dependencies; use `npm ci` in CI. Select compatible Vitest and Cloudflare Worker pool versions in the actual starter. UI tests use jsdom/Testing Library, Worker integration tests use the Worker pool or local HTTP runtime; do not mix incompatible runtime globals in one project.

Suggested scripts (verify actual `package.json`):

| Script | Intended action |
|---|---|
| npm run generate-types | wrangler types |
| npm run typecheck | tsc --noEmit for Worker, client and tests projects |
| npm run build | esbuild client/main.tsx --bundle --jsx=automatic --minify --outfile=public/assets/app.js |
| npm run watch | esbuild client/main.tsx --bundle --jsx=automatic --sourcemap --outfile=public/assets/app.js --watch |
| npm run dev | build once, then run `watch` and `wrangler dev` together (e.g. with `concurrently`), so TSX edits are rebuilt without restarting |
| npm run test:unit | Vitest pure TypeScript project |
| npm run test:ui | Vitest jsdom project |
| npm run test:integration | Vitest Worker project; fresh local D1 migrations and fixtures |
| npm run test | all offline/local test projects; separate opt-in remote tests |
| npm run db:local | wrangler d1 migrations apply bookstore-db --local (Lab 1 onward) |
| npm run seed:local | wrangler d1 execute bookstore-db --local --file sql/seed.sql |

HTML shell:

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Online Bookstore</title><link rel="stylesheet" href="/styles.css"></head>
<body><div id="root"></div><script type="module" src="/assets/app.js"></script></body>
</html>
```

Wrangler configuration example for Lab 0; add bindings only as their Labs introduce resources. Replace actual name, ID and compatibility date. Route API to Worker, static paths to assets; test API 404s rather than silently serving HTML.

```jsonc
{
  "name": "online-bookstore-STUDENT",
  "main": "src/index.ts",
  "compatibility_date": "2026-11-24",
  "assets": {"directory": "./public", "binding": "ASSETS", "run_worker_first": ["/api/*"]},
  "d1_databases": [{"binding": "DB", "database_name": "bookstore-db", "database_id": "REPLACE_WITH_ACTUAL_ID"}],
  "vars": {"WRITES_ENABLED": "false"},
  "observability": {"enabled": true}
}
```

`WRITES_ENABLED` defaults to `"false"` in the committed config so that a deployed Worker is read-only unless the student deliberately changes it for an approved isolated demo target. For local development, `.dev.vars` (gitignored; copy from `.dev.vars.example`) overrides it:

```text
# .dev.vars.example — copy to .dev.vars for local development only
WRITES_ENABLED=true
```

Worker integration tests set `WRITES_ENABLED` in the test pool's bindings, and one test asserts that POST /api/orders returns 403 `WRITES_DISABLED` with no D1 mutation when it is `"false"` (AC-ORDER-08).

Keep `public/assets/`, `.dev.vars*` (except `.dev.vars.example`), `.env*` (except examples), `.wrangler/`, `node_modules/`, private Obsidian state and private agent memories out of Git. Do not add the compiled bundle manually; build it again in CI and before deployment.

# 7. Single OpenClaw main Agent + Spec Kit + Project Wiki

## 7.1 Project selection protocol

Do not create a separate `bookstore` agent or a second Telegram bot. Keep the existing `main` agent and its original workspace. A project directory is not automatically the main agent workspace. Use a registry of validated absolute paths in the main workspace AGENTS.md and read the selected repository's AGENTS.md before each task.

Example addition to `~/.openclaw/workspace/AGENTS.md` (merge, do not overwrite):

```md
## Project selection
- I am the single main agent. Keep my existing workspace.
- Select exactly one project using its registered absolute path.
- Read its AGENTS.md, README.md, Git status and relevant specs before edits.
- If the target is ambiguous, ask and do not change any project.
- Do not create agents, overwrite other repositories or execute unapproved remote writes.
- Report selected path, changed files, actual test output and open issues.

## Project registry (replace with real paths)
- online-bookstore: /Users/STUDENT/Projects/online-bookstore-STUDENT
- global-ticket-capstone: /Users/STUDENT/Projects/global-ticket-capstone
```

Project-specific `AGENTS.md` (Git-tracked):

```md
# Online Bookstore — Database Theory Capstone
- Work only inside this selected repository; verify pwd and git status.
- Read skills/bookstore-sdd/SKILL.md and wiki/WIKI-RULES.md.
- Approved specs define behavior. Do not write code before task approval.
- Database integrity first; parameterized SQL; no negative stock or duplicate orders.
- D1 is authoritative; React is a view; AI never supplies authoritative price/stock.
- Do not change schema, spec or raw evidence without its owner's approval.
- Run real tests, SQL queries and type/build checks; report failures honestly.
- Remote migrations, deployment, destructive commands and secrets require student action.
- Never write to another project; do not create a new agent.
```

Do not place personal `SOUL.md`, `USER.md`, `IDENTITY.md`, MEMORY.md or agent secrets in the project. These belong to the existing main workspace, not a Git-shared course project.

## 7.2 Spec Kit setup and invocation

Install from the official repository **pinned to the single instructor-tested release tag** (replace `vX.Y.Z`; record it in the starter README). Installing from `main` without a tag lets students end up on different CLI versions with different flags.

```bash
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@vX.Y.Z
specify version
specify check
specify init --help        # confirm the flag syntax of THIS version
# Only if not already initialized (current integration syntax):
specify init --here --integration generic \
  --integration-options="--commands-dir .agents/skills"
```

Flag syntax has changed between Spec Kit releases. Current documentation uses `--integration generic --integration-options="--commands-dir <path>"` for agents that are not directly supported; older releases used `--ai generic --ai-commands-dir <path>` (and `--ai-skills` for skill output). Use only the form that `specify init --help` shows for the pinned version. Whether the generic integration can emit agentskills-style `SKILL.md` files (rather than plain command files) is version-dependent: the instructor must verify this during preflight and document the exact command in the starter README. If the pinned version only emits command files, students read those files explicitly through the course skill instead.

Generated files vary by version; inspect them after `specify init`. Generating `.agents/skills/` does not make the shared `main` agent automatically discover them. Verify `openclaw skills list`; read the selected project skill files explicitly or configure approved skill roots using the installed OpenClaw's configuration. Avoid registering identical `speckit-*` names from several repos globally. Do not create another agent to resolve discovery problems.

| Phase | Skill / workflow | Deliverable |
|---|---|---|
| Constitution | speckit-constitution | .specify/memory/constitution.md |
| Specify | speckit-specify | spec.md, user stories and ACs |
| Clarify | speckit-clarify or course skill | approved resolved ambiguities |
| Plan | speckit-plan | plan.md, data-model.md, API/UI design |
| Tasks | speckit-tasks | student-approved tasks.md |
| Implement | speckit-implement | approved SQL, TS, TSX and tests |
| Verify | student + agent | actual test/SQL/browser output |
| Converge | speckit-converge if available; otherwise explicit comparison | spec/code/test mismatch report |
| Ingest / Query / Lint | Karpathy Wiki Skill or bookstore-wiki | sourced project knowledge |

Use actual available command names (for example `/skill speckit-specify`) only after confirming registration. Plain-language Telegram instructions can request the corresponding workflow and explicit file reads instead.

## 7.3 Single-writer rules

| Path | Writer / condition |
|---|---|
| specs/, .specify/memory/ | agent through SDD; only after student approves proposed changes |
| src/, client/, public/, migrations/, tests/ | agent implements approved tasks; student reviews diff |
| wiki/raw/, evidence/ | student supplies actual sanitized evidence; agent reads only |
| wiki/ curated pages | project Wiki Skill; does not modify specs/code/raw |
| docs/ reviews, prompt log, reflection | student; agent may draft |

These are operating rules, not OS-level access controls. Keep Telegram pairing/allowlist and shell command approval enabled. Review `git diff`; restrict credentials and access. Students execute remote migrations/deployments themselves. Use unique student resource names and a small dataset; Workers AI/Vectorize may use real remote quota even during local dev.

## 7.4 Course skill template: `skills/bookstore-sdd/SKILL.md`

```md
---
name: bookstore-sdd
description: Follow approved database capstone specifications, implement, test and report evidence.
---
1. Confirm selected repository, rules and Git status.
2. Read the current feature spec. Propose missing requirements and ACs.
3. Wait for approval before spec edits. Plan relational model, SQL, API and React UI.
4. Generate tasks and wait for approval before implementation.
5. Implement only approved tasks, including migrations and tests.
6. Execute local tests, SQL assertions, typecheck and React build.
7. Compare actual output against ACs; label missing evidence Not run.
8. If requirements change, propose CHG entry and revise spec first.
9. Converge before Review. Report changed paths, real results and failures.
10. Never deploy or alter unrelated repositories.
```

## 7.5 Project Wiki and Obsidian

Open `online-bookstore-<student-id>/wiki/` as an Obsidian vault. Maintain `index.md`, `log.md`, `design-decisions.md` and `test-results-and-lessons.md`. Additional pages may link `[[design-decisions]]`, SQL/FTS5 comparisons, concurrency failures and extension decisions. The wiki is versioned with the project, not stored as the OpenClaw main agent's private memory.

`wiki/WIKI-RULES.md`: Ingest only approved evidence from raw/ and referenced files; cite repository paths, AC IDs, commits and actual test logs; label unverified claims; keep historical observations distinct from current requirements; never modify raw/, specs/, source or tests. Lint checks broken links, contradictions, stale decisions and unsupported claims. If wiki disagrees with approved specs, investigate and update wiki, not spec to match wiki.

Telegram example:

```text
Select online-bookstore at <actual absolute path>. Read AGENTS.md and
skills/bookstore-sdd/SKILL.md. Report the selected repo, git status, existing
specs and current Wiki status. Do not edit files or run remote operations.
```

# 8. Lab 0 — Environment and Starter ZIP Preparation

**When:** Before or at the start of November 24. **Goal:** Reproducible TypeScript/React environment, D1 connectivity, shared agent selection, Spec Kit, Wiki and individual proposal. No final database schema or purchase implementation yet.

### Step 1. Check tools

```bash
node --version
npm --version
git --version
python3 --version
uv --version
openclaw --version
openclaw agents list
```

Use supported Node (course example 22), Python/uv for Spec Kit, GitHub account, Cloudflare account and already configured OpenClaw main/Telegram/Obsidian. Record actual versions.

### Step 2. Extract the instructor starter ZIP and create a repository

```bash
mkdir -p ~/Projects
cd ~/Projects
unzip ~/Downloads/online-bookstore-full-stack-starter.zip
# inspect extracted top-level directory; rename to your own project name
cd online-bookstore-STUDENT
pwd
ls -la
# If no Git metadata is included:
git init -b main
```

Use the actual extracted path (some ZIPs contain a top-level directory). Do not overwrite another repository. Read README and package.json. Inspect migrations: the graded schema should not already be complete. Use GitHub to create a private or course-approved repository, then add the actual remote and push after checking secrets. Commit the untouched starter baseline separately from student work.

### Step 3. Install and build

```bash
npm ci
npm run generate-types
npm run typecheck
npm run build
npm run test:unit
npm run test:ui
```

If the instructor ZIP has no lockfile or uses other scripts, coordinate the correction with the instructor; do not silently substitute missing features. Inspect `client/main.tsx`, `App.tsx`, `public/index.html`, `src/index.ts` and the generated `public/assets/app.js`. Explain why the browser runs JS but developers maintain TSX.

### Step 4. Initialize Spec Kit and select the existing main agent

Follow Section 7.2. Register the actual absolute project path in global AGENTS.md; commit project AGENTS.md and course skill. Confirm Telegram bot is connected to main and private. Send the selection prompt from Section 7.5. Confirm the agent reads the correct repository without modifying unrelated projects. Verify skills by name or explicit project-file reads. Do not run `openclaw agents add bookstore`.

### Step 5. Prepare D1 and React shell

```bash
npx wrangler login
npx wrangler whoami
# Create only if the student's D1 resource does not already exist:
npx wrangler d1 create bookstore-db
```

Use a unique name if needed and update actual database ID/name/binding in wrangler.jsonc and all scripts. Keep initial migration directory empty until Lab 1. Verify local connectivity (no business tables required):

```bash
npx wrangler d1 execute bookstore-db --local --command 'SELECT 1 AS ok;'
npm run dev
```

In a second terminal:

```bash
curl -i http://127.0.0.1:8787/api/health
curl -i http://127.0.0.1:8787/
curl -i http://127.0.0.1:8787/assets/app.js
```

Open the browser. Expected target: React shell renders, Worker health succeeds, local D1 `SELECT 1` returns 1. The catalog may be explicitly unavailable until Lab 1. Do not use fabricated data to claim integration.

### Step 6. Open the Project Wiki and prepare the proposal

Create the four Wiki pages and WIKI-RULES.md. Save actual sanitized tool output to `evidence/setup/`. Ask the main agent to ingest approved evidence and cite it. Write one-page `docs/proposal.md`: problem, users, selected individual extension, new entity/relationship, one user story, three measurable ACs, out-of-scope, project GitHub URL, repository path, expected SQL and React interaction.

Example: “As a student, I want to select a course and see its required books so that I can purchase the correct textbook.” AC: course returns two linked books; a duplicate course-book link is rejected; unknown course returns 404. State proposed extension ERD, not a completed schema.

**Lab 0 deliverables / Review 1:** starter baseline commit, tool versions, typecheck/build/UI shell evidence, local D1 SELECT 1, main-agent project selection and skill discovery evidence, Spec Kit initialization, Wiki, proposal. If ZIP arrives late, present proposal/tools/main selection on Nov 24 and complete ZIP-dependent steps at the beginning of Lab 1 for Review 2.

**Review 1 assessment when the starter ZIP is not yet distributed:**

| Assessed on Nov 24 | Deferred to Review 2 (Dec 1) |
|---|---|
| `docs/proposal.md`: problem, new entity/relationship, one user story, three measurable ACs, out-of-scope | starter baseline commit |
| tool versions (`node`, `npm`, `git`, `uv`, `openclaw`, pinned `specify version`) | `npm ci` / typecheck / build / UI shell evidence |
| main-agent project selection report (Section 7.5 prompt) on an empty or placeholder repo | local D1 `SELECT 1` through the starter Worker and `/api/health` |
| Wiki vault opened with `WIKI-RULES.md` and four pages | Spec Kit initialization inside the starter repo |

Deferred items carry no penalty if they are complete at Review 2. Students must not fabricate starter evidence to fill the deferred column.

# 9. Session 1 — November 24 (Tuesday)

## Review 1 — Proposal and requirements (3 minutes/student)

Check problem, new data relationship, user story, three ACs, out-of-scope and environment. Instructor asks: “Why does your extension need a new data entity?”

## Lecture (10 min): SDD, relational modeling and React data flow

Explain spec as living requirements, ERD/cardinality/3NF, constraints, TS vs TSX, component/props/state, fetch and same-origin API. Trace one query from browser through Worker to D1. Explain why React cannot replace SQL.

## Lab 1 — First Spec, Database Design, Catalog and Search

**Step 1 — Constitution.** Use Spec Kit constitution workflow. Principles: integrity first; measurable ACs; 3NF; parameterized SQL; atomic purchases; actual evidence; living specs; no real payments; UI/API/D1 consistency. Approve before committing.

**Step 2 — Specify and clarify Catalog/Search.** Create `specs/001-catalog-search/spec.md`, with these original search requirements plus UI requirements:

| AC | Expected outcome |
|---|---|
| AC-SEARCH-01 | `database` returns matching title/author books |
| AC-SEARCH-02 | `DATABASE` returns the same results |
| AC-SEARCH-03 | unmatched query returns an empty list |
| AC-SEARCH-04 | no more than 10 results |
| AC-SEARCH-05 | empty query returns HTTP 400 |
| AC-UI-01 | catalog loads real D1 books through API |
| AC-UI-02 | search submits to Worker; result IDs match direct SQL |
| AC-UI-03 | details, empty/error/loading states are visible |

Clarify sort order, case folding (course data uses English; define Unicode behavior if needed), duplicate results and input limits. Leave whitespace handling for the planned CHG exercise.

**Step 3 — Design and approve tasks.** Generate plan/data-model/tasks. Draw all six tables and extension draft ERD. Explain PK, FK, CHECK, UNIQUE, indexes, M:N and historical price. Approve migration and catalog/search tasks before code.

**Step 4 — SQL implementation.** Create `migrations/0001_initial.sql` and adapt `sql/seed.sql` to chosen schema. Use synthetic records. Apply migration and seed:

```bash
npx wrangler d1 migrations apply bookstore-db --local
npx wrangler d1 execute bookstore-db --local --file sql/seed.sql
npx wrangler d1 execute bookstore-db --local --command 'SELECT b.title,c.name FROM books b JOIN categories c ON c.id=b.category_id;'
npx wrangler d1 execute bookstore-db --local --command 'SELECT category_id,COUNT(*) AS n FROM books GROUP BY category_id;'
```

Adjust example columns to approved schema. Implement list/categories/detail and SQL search. For literal substring matching, escape LIKE wildcards and bind parameter values. A leading-wildcard LIKE query usually cannot use a normal B-tree index efficiently; show query plan rather than claiming an index was used.

**Step 5 — React catalog.** Add BookCatalog, BookCard, KeywordSearch, BookDetail. Use typed API helper. Initial fetch, loading/error/empty states, visible stock and price from D1. Build and open actual browser, search database and inspect DevTools network. Compare IDs with SQL.

```bash
npm run build
npm run dev
# second terminal
curl 'http://127.0.0.1:8787/api/books/search?q=database'
npm run test:ui
npm run test:integration
```

**Step 6 — Living specification exercise CHG-001.** Try `q=%20%20database%20%20`. One of two cases will occur; both produce CHG-001:

- **Case A — behavior missing:** padded query fails or differs. Record reason/impact/test, propose FR-SEARCH-06 and AC-SEARCH-06 (trimmed query returns same results; whitespace-only query returns 400 after trim), approve the spec, then implement and rerun tests. Do not silently fix code first.
- **Case B — behavior already present:** the agent trimmed input on its own initiative (common with AI-generated code). This is *unspecified behavior* that happens to be desirable. Record CHG-001 retroactively: identify the commit that introduced it, propose and approve FR-SEARCH-06/AC-SEARCH-06, then add the regression test that pins it. Note in `docs/ai-prompt-log.md` that the agent implemented behavior that no approved requirement asked for.

The learning goal is the same in both cases: observable behavior must be traceable to an approved requirement and a test.

**Step 7 — Individual draft and Wiki.** Draft `specs/004-*/spec.md` and extension ERD, without implementing. Save actual SQL, API and browser evidence. Ask agent to ingest sources, update decisions/lessons/index/log; review and commit.

**Deliverables for December 1:** approved constitution and 001 spec/plan/data-model/tasks, 004 draft, six-table migration, seed, SQL JOIN/GROUP BY, real React catalog/search/detail, UI/API tests, CHG-001, prompt log and wiki.

# 10. Session 2 — December 1 (Tuesday)

## Review 2 — Spec, Database & First Full-Stack API

Show ERD, 3NF, migration, constraints, JOIN/GROUP BY live, React catalog and search network request, AC results and CHG-001. Pass: executable schema, insertion/retrieval, real D1-backed UI, at least one JOIN and extension ERD. Question: “Why is this relationship 1:N or M:N?”

## Lecture (10 min): D1 transactions, concurrency, FTS5 and idempotency

Explain transactional D1 batch, rollback on statement failure, danger of read-then-write across requests, stock CHECK and request-key UNIQUE, transactional outbox. Discuss Durable Objects as coordination but not the final integrity boundary. Contrast LIKE and FTS5 token search; note that substring and token semantics differ.

## Lab 2 — Core A: FTS5, Atomic Purchase, Inventory and Outbox

**Step 1 — Purchase specification.** Create and approve `specs/002-purchase/`.

| AC | Expected outcome |
|---|---|
| AC-ORDER-01 | stock 5, buy 1 → stock 4; one order and one item |
| AC-ORDER-02 | stock 0 → 409; no order created |
| AC-ORDER-03 | two concurrent purchases at stock 1 → one 201, one 409; stock 0 |
| AC-ORDER-04 | same request key and payload twice → same receipt, one order; changed payload → conflict |
| AC-ORDER-05 | one order.created outbox row per successful order |
| AC-ORDER-06 | rejected purchase leaves no order/item/event rows |
| AC-ORDER-07 | invalid quantity, customer or book rejected without mutation |
| AC-ORDER-08 | `WRITES_ENABLED` not `"true"` → 403 `WRITES_DISABLED`; no order/item/event rows; stock unchanged |
| AC-ORDER-09 | every non-2xx response uses the error envelope; stock conflict and key conflict return distinct codes; no SQL/D1 internals in the body |
| AC-UI-04 | actual purchase shows receipt and refreshed stock |
| AC-UI-05 | sold-out (`INSUFFICIENT_STOCK`) shown and stock refetched; ambiguous-failure retry reuses key and avoids duplicate order; `IDEMPOTENCY_CONFLICT` shown distinctly |

**Step 2 — Transaction design.** Student explains atomicity and validates that the proposed batch inserts order, decreases stock, inserts order item at authoritative price and inserts outbox event atomically. Do not rely on a conditional UPDATE affecting zero rows to cause rollback: zero rows is not an SQL exception. Check missing IDs and FK constraints (D1 enforces foreign keys by default, equivalent to `PRAGMA foreign_keys = on`); validate positive integer qty before any write. Use Appendix A as instructor hint.

**Mapping a failed batch to an API error.** When the batch throws, do not parse the D1 error message string to decide between 404/409/500 — the wording is not a stable contract. Instead, after the rollback, *diagnose* with parameterized reads in a fixed order: (1) does an order with this request key exist? → replay or `IDEMPOTENCY_CONFLICT`; (2) does the book exist? → else `BOOK_NOT_FOUND`; (3) does the customer exist? → else `CUSTOMER_NOT_FOUND`; (4) is `stock < qty`? → `INSUFFICIENT_STOCK`; (5) otherwise log the error server-side and return 500 `INTERNAL_ERROR`. Explain that the diagnosis is not what prevents overselling — the CHECK constraint inside the transaction already did that. A rare consequence is that stock replenished between the failure and the diagnostic read produces 500 instead of 409; document this as an accepted limitation. Appendix A shows the pattern. A DO option may serialize by book ID, but D1 constraints and transaction remain mandatory. Explain why multi-book coordination would be different.

**Step 3 — FTS5 migration.** Add `0002_fts.sql`. Design FTS5 over title/author (optional description) with stable rowid mapped to books.id, insert/update/delete triggers and initial backfill. Bind MATCH query; define safe literal-token query builder so input is not interpreted as arbitrary FTS syntax. Test insert/update/delete synchronization. Compare approved Lab 1 behavior with FTS5 token/prefix behavior; if observable semantics differ, explicitly revise spec with CHG and tests or keep a documented fallback. Run existing AC-SEARCH tests and query plan.

**Backup consequence:** D1 does not support `wrangler d1 export` for databases that contain virtual tables, including FTS5 tables. After `0002_fts.sql` is applied, export-based backups fail. Record this in `data-model.md` and plan the Lab 4 backup strategy accordingly: use D1 Time Travel (point-in-time restore) for the remote demo database, or the documented workaround (drop the FTS virtual table, export, recreate and backfill). Because the FTS table is derived from `books`, the migration must be able to rebuild it from authoritative rows at any time.

**Step 4 — Purchase API and React purchase form.** Implement POST /api/orders. Check the write guard first (AC-ORDER-08), then validate customer/book IDs, qty and request key. Return every error through the error envelope (AC-ORDER-09). For same-key replay read existing order/item and verify payload; return original stored receipt, not a second write. Race on the UNIQUE key must be handled by looking up the committed matching order after rollback. Use a controlled quantity form and demo customer, pending state, request-key retry and receipt. Refetch stock after success/conflict.

**Step 5 — Verify concurrent access.** Prepare an isolated local fixture with stock=1. Send two POST requests with `Promise.all` and different keys. Assert exactly one succeeds; directly query D1 for stock=0, one matching order, one item, one event. Repeat 20 independent trials with reset fixtures and unique keys; report real results. Also test duplicate key, changed payload, missing IDs, insufficient quantity and rollback. Open two browser windows, submit against the same local fixture, and show result/refresh. Manual demo alone is not concurrency proof.

**Negative control (required).** D1 executes writes to one database serially, so a correct implementation passing 20 of 20 trials is expected — and by itself does not prove the test *can* detect overselling. Students must show that the same test fails against a deliberately unsafe variant:

1. In `tests/fixtures/`, create an isolated test-only schema identical to the approved one **except without** `CHECK (stock >= 0)`, bound to a separate local D1 test database.
2. In `tests/concurrency/`, implement an unsafe purchase function that reads stock with `SELECT`, `await`s, then issues separate `INSERT`/`UPDATE` statements (classic read-then-write across awaits, no batch).
3. Run the same two-request `Promise.all` trial against it and record how many of 20 trials oversell (stock < 0 or two orders). The expected, honestly reported outcome is that the test detects the bug in at least one trial; if it never does, the test lacks detection power and must be strengthened before it counts as evidence.
4. Restore the CHECK constraint (but keep the non-batched read-then-write) and rerun. Stock should now never go negative, but the losing request may leave an orphan `orders` row because its earlier INSERT was not in the same transaction as the failing UPDATE. Record what actually happens. This isolates the two mechanisms — the CHECK constraint prevents overselling, the atomic batch prevents partial writes — and directly answers the Review 3 question.

The unsafe variant lives only under `tests/` and must never be imported by `src/`. Label it clearly as an instructor-designed fault exercise in evidence and the Wiki.

**Step 6 — Converge and tag.** Compare specs, migrations, Worker, React, SQL and tests. Fix inconsistencies by approved task or CHG. Store concurrency logs and D1 queries in evidence/ and wiki/raw/; update wiki. Tag `core-a` only after actual verification.

**Deliverables for December 3:** approved 002 spec/plan/tasks; FTS5 migration and sync tests (with the export limitation recorded); purchase UI/API with error envelope and write guard; all AC-ORDER tests and 20-trial evidence; negative-control results (unsafe variant with and without CHECK); outbox proof; optional DO design/implementation; converge, wiki and core-a tag when verified.

# 11. Session 3 — December 3 (Thursday)

## Review 3 — Core A Demo

Three minutes cannot hold a live run of every Core A item. Split the demo: **live (≈90 s)** — one browser purchase with receipt and refreshed stock, plus one D1 query showing the matching order/item/outbox rows; **pre-recorded evidence (≈90 s)** — the committed 20-trial concurrency log, the negative-control result, the same-key retry test output and FTS5 sync test output, all from `evidence/` with commit SHA. The instructor may ask for any recorded item to be re-run live. Show direct D1 checks and actual test logs. Pass: search and order acceptance tests pass and the verified `core-a` tag exists. Question: “Which SQL constraint prevents two people from purchasing the last copy?”

## Lecture (10 min): Queues, Embeddings, Vectorize and RAG

An outbox row is committed with the order; sending a Queue message is a separate operation and may fail. Design recoverable publication. At-least-once delivery requires idempotent consumption. Semantic search ranks by vector similarity, not exact tokens. RAG retrieves relevant book IDs, then uses current D1 details to ground recommendations. Compare exact search vs meaning-based search, and explain stale vectors and source-of-truth boundaries.

## Lab 3 — Core B and Individual Extension

### Step 1. Specify events, semantic search and recommendation

Create `specs/003-events-recommendation/` and approve plans/tasks. Preserve these acceptance conditions:

| AC | Expected outcome |
|---|---|
| AC-EVT-01 | every committed order event is eventually published to the Queue, referencing its stable event ID; delivery duplicates are permitted |
| AC-EVT-02 | same event delivered twice changes processed state **and the `sales_daily` aggregate** only once (aggregate equals the sum of committed order_items) |
| AC-EVT-03 | failed publication/consumption can be retried without losing committed event |
| AC-EVT-04 | unpublished events are re-sent by the scheduled drain; a drain run with nothing pending changes nothing |
| AC-EVT-05 | order status requires the matching `X-Request-Key`; wrong or missing key returns the same 404 as a missing order |
| AC-SEM-01 | natural language query returns ranked, existing D1 book IDs |
| AC-SEM-02 | stale/missing vector references are filtered; no false price or stock |
| AC-RAG-01 | recommendation book IDs must exist among verified retrieved D1 records |
| AC-RAG-02 | displayed prices and stock come from current D1, never model-generated values |
| AC-RAG-03 | no relevant verified book → explicit no-match response |
| AC-UI-06 | event status and semantic results render from actual APIs |
| AC-UI-07 | RAG cards match D1 and can open catalog detail; unavailable service clearly identified |
| AC-SEC-01 | semantic and recommendation endpoints are rate-limited (or Access-protected) on deployed targets; excess requests return 429 `RATE_LIMITED` without calling Workers AI |

### Step 2. Create resources and bindings

Run only with student approval, only if resources are absent. Use unique actual names for each student's account/project; update all configuration references. Confirm the instructor's installed Wrangler version and account limits.

```bash
npx wrangler queues create bookstore-STUDENT-order-events
# Two indexes: one for local development, one for the deployed demo target.
npx wrangler vectorize create bookstore-STUDENT-books-dev  --dimensions=384 --metric=cosine
npx wrangler vectorize create bookstore-STUDENT-books-demo --dimensions=384 --metric=cosine
```

**Why two indexes:** Vectorize is remote even during `wrangler dev`, while D1 is local. If local development and the deployed demo share one index, books added or deleted in the local D1 leave vectors whose IDs point at different (or missing) rows in the other database. Keep the `-dev` index paired with the local seed and the `-demo` index paired with the remote demo D1, and re-index each from its own database.

Example additional config (merge into existing wrangler.jsonc; not a complete file):

```jsonc
"queues": {
  "producers": [{"binding": "ORDER_QUEUE", "queue": "bookstore-STUDENT-order-events"}],
  "consumers": [{"queue": "bookstore-STUDENT-order-events"}]
},
"ai": {"binding": "AI", "remote": true},
"vectorize": [{"binding": "VECTORIZE", "index_name": "bookstore-STUDENT-books-dev", "remote": true}],
"triggers": {"crons": ["*/5 * * * *"]}
```

The deployed demo target uses `bookstore-STUDENT-books-demo` (via a Wrangler environment or a separate config reviewed by the student). The cron trigger invokes the Worker's `scheduled()` handler, which drains unpublished outbox rows (Step 3). Test it locally with the scheduled-trigger testing mechanism documented for the installed Wrangler version (for example `wrangler dev --test-scheduled`); verify the exact URL/flag against `wrangler dev --help`. Choose a modest interval: each run costs an invocation and a D1 read.

For the example `@cf/baai/bge-small-en-v1.5` embedding model, verify the actual vector length is 384 before creating or indexing; if another model is used, match the index dimension. Add the selected generation model to the approved plan; verify actual availability. Re-run `npm run generate-types`, typecheck and build. If implementing optional DO, use the verified DO binding/class and its migration tag, with D1 remaining authoritative.

Local tests may use a fake AI/Vectorize adapter to verify deterministic application logic; a separate small opt-in real-account test demonstrates actual integration. Do not send real personal data, secrets or local demo order IDs to a production Queue. Local outbox/consumer tests use isolated local resources. If a real Queue test is needed, deploy to an instructor-approved isolated demo target using a matching dedicated D1 database. Never combine remote Queue messages with unrelated local-only D1 rows.

### Step 3. Implement recoverable outbox and Queue consumer

1. After D1 commits the purchase, attempt to publish its outbox event ID. A failed publish does not erase the order or falsely return “purchase failed.”
2. Add the cron-triggered `scheduled()` drain (Step 2) that reads unpublished events in a bounded batch and sends them. Mark `published_at` only after successful send. A crash after send and before mark can lead to duplicates, which must be safe. If students also add a manual drain endpoint for demos, it is a mutating route: it must pass the write guard and must not be reachable on the deployed read-only target.
3. **Give the consumer an observable effect.** Updating only `processed_at` makes duplicate delivery trivially harmless, so AC-EVT-02 would prove little. The consumer must also update a materialized aggregate (`sales_daily`) so that a non-idempotent consumer would visibly double-count. Use the *inbox* pattern: record the event ID under a primary key and perform the effect in the **same** batch, so a duplicate delivery fails on the primary key and rolls back the whole batch:

```sql
-- Lab 3 migration (adapt names to the approved schema)
CREATE TABLE processed_events (
  event_id INTEGER PRIMARY KEY REFERENCES order_events(id),
  processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE sales_daily (
  day TEXT NOT NULL,
  book_id INTEGER NOT NULL REFERENCES books(id),
  qty_sold INTEGER NOT NULL CHECK (qty_sold >= 0),
  PRIMARY KEY (day, book_id)
);
```

```ts
// Queue consumer, per message (eventId from the message body)
await env.DB.batch([
  env.DB.prepare('INSERT INTO processed_events (event_id) VALUES (?)').bind(eventId),
  env.DB.prepare(`INSERT INTO sales_daily (day, book_id, qty_sold)
    SELECT date(o.created_at), oi.book_id, oi.quantity
    FROM order_events e
    JOIN orders o ON o.id = e.order_id
    JOIN order_items oi ON oi.order_id = o.id
    WHERE e.id = ?
    ON CONFLICT (day, book_id) DO UPDATE SET qty_sold = qty_sold + excluded.qty_sold`)
    .bind(eventId),
  env.DB.prepare(`UPDATE order_events SET processed_at = CURRENT_TIMESTAMP
    WHERE id = ? AND processed_at IS NULL`).bind(eventId),
]);
```

If the batch throws, check (parameterized read) whether `processed_events` already contains the event ID: if yes, it is a duplicate — acknowledge it; if no, it is a real failure — let the platform retry. The test for AC-EVT-02 delivers the same message twice and asserts that `sales_daily` equals `SUM(order_items.quantity)` grouped by day and book. Remember the Section 4.1 note: `sales_daily` is a rebuildable projection, not authoritative data. Acknowledge only successful or already-processed messages; retry transient failures using the platform's supported mechanism. Document permanently invalid messages and retry limits. Test duplicate delivery, publish failure then recovery and consumer failure then retry. No assertion of exactly-once delivery.

4. Add React OrderEventStatus for the current demo receipt: pending/processed/unavailable. It calls `getOrderStatus(orderId, requestKey)` with the request key kept from the purchase (AC-EVT-05). Use a manual refresh or bounded polling, never claim completion before D1 verifies it.

### Step 4. Implement semantic search

Use a small set of seeded books, generate embeddings from title/author/description, upsert Vectorize records with book IDs as vector IDs, then embed queries using the same model. Vectorize IDs are strings: store `String(book.id)` and convert back with an explicit integer check before hydrating from D1 (reject anything that is not a positive integer). Inserts and upserts may not be queryable immediately after the call returns; indexing scripts and opt-in remote tests must wait/poll until the expected vectors are visible rather than assuming instant consistency. Deterministic local tests use the fake adapter instead. Query top-k, apply an approved relevance threshold (calibrate with real sample queries), hydrate IDs from D1, filter missing IDs, preserve ranking, and return current fields. Use parameterized SQL; explain how vector records are updated or removed when source books change. Do not treat Vectorize metadata as inventory.

React SemanticSearch uses a controlled natural-language query and typed API. Display ranked cards, optional score, verified book fields, empty state and dependency failure. For “beginner books for learning databases,” compare real SQL keyword results and semantic results. Record actual returned IDs, not imagined quality scores.

### Step 5. Implement grounded RAG

```text
User question -> query embedding -> Vectorize top-k IDs
 -> D1 verified books -> prompt with delimited book context
 -> Workers AI response -> validate recommended IDs against context
 -> attach current D1 records -> React result cards
```

Treat book descriptions and model output as untrusted data. Prefer a structured response containing recommendation IDs and reasons. Validate IDs; if malformed or none pass, return a safe no-verified-match state. Do not display model-generated prices or stock; render these only from verified structured D1 book cards. For free-form AI explanations, constrain to verified IDs and reasons without authoritative numeric claims, and label them as AI suggestions. Never claim all hallucinations are prevented. Test an unknown ID, changed D1 price, out-of-stock book, no relevant matches and AI failure. UI tests cover loading/error/results and detail navigation.

### Step 6. Implement individual extension — University Textbook Store example

Read `specs/004-*/spec.md` from Lab 1. Clarify, plan, generate tasks and obtain student approval. Add a new migration, Worker API and visible React panel. For the textbook example:

```sql
CREATE TABLE courses (
  id INTEGER PRIMARY KEY,
  course_code TEXT NOT NULL UNIQUE,
  course_name TEXT NOT NULL
);
CREATE TABLE course_books (
  course_id INTEGER NOT NULL REFERENCES courses(id),
  book_id INTEGER NOT NULL REFERENCES books(id),
  required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0,1)),
  PRIMARY KEY (course_id, book_id)
);
```

AC-EXT-01 one course can link multiple books; AC-EXT-02 one book can link multiple courses; AC-EXT-03 duplicate link rejected; AC-EXT-04 GET /api/courses/:id/books returns exactly the linked books; AC-EXT-05 unknown course returns 404. Also test React course selection and displayed IDs against SQL. Add a course-list endpoint if needed and specify it. An example join:

```sql
SELECT b.id, b.title, b.price_cents, b.stock, cb.required
FROM course_books cb JOIN books b ON b.id = cb.book_id
WHERE cb.course_id = ? ORDER BY b.id;
```

Use the actual approved schema and route names. Other topics follow the same migration → parameterized query → API → TSX → test pattern.

### Step 7. AI error analysis and living spec

If AI generates incorrect SQL, identify the violated AC and relationship before accepting a fix. Example: using category_id rather than joining course_books. Ask the agent to explain root cause, propose corrected SQL and regression tests; approve then rerun. If the requirement changes to “required textbooks by default,” record CHG (e.g. CHG-004 if unused), approve updated spec and add `?all=true` behavior and AC-EXT-06. CHG numbers must follow actual project sequence. If no real AI error is observed, demonstrate an explicitly labeled instructor-seeded incorrect query and do not misrepresent it as an observed agent error.

### Step 8. Wiki and deliverables

Save approved spec snapshots and actual sanitized logs; compare December 1 design with current implementation and explain why it changed. Record AI usage, decisions, resource usage and any unverified dependencies. Deliver by December 8: 003 and 004 specs/plans/tasks; Queue/outbox consumer with inbox deduplication and `sales_daily` aggregate, cron drain, request-key-scoped status endpoint, rate-limited AI endpoints, Vectorize/AI integration (separate dev/demo indexes), semantic/RAG and extension React UI; migrations; AC-EVT/SEM/RAG/EXT tests including 2 normal and 1 failure/boundary for extension; real database and browser evidence; AI error analysis, CHG and wiki.

# 12. Session 4 — December 8 (Tuesday)

## Review 4 — Core B + Individual Innovation

Show idempotent Queue consumer, semantic and RAG results grounded in D1, individual migration/ERD and React extension. Explain the new relationship, show SQL and actual tests, and demonstrate an AI-generated error or explicitly labeled fault exercise with corrected SQL. Question: “Why does your extension require this database structure, and how do you know its results are correct?”

## Lecture (10 min): Full-stack evidence, search evaluation and deployment

Trace an AC from approved spec through schema/SQL, Worker code, React UI, automated test, SQL proof and deployed smoke. Discuss regression, CI, data migration risk, and the difference between latency and relevance. CI/CD supports the Database Theory goals; it does not replace SQL correctness as the primary assessment.

## Lab 4 — Final Verification, Deployment and Knowledge Audit

### Step 1. Traceability matrix

Create `docs/traceability.md`, one row for every AC. Example rows are placeholders only:

| AC | Spec | SQL/migration | Worker / UI | Test/evidence | Last actual result |
|---|---|---|---|---|---|
| AC-SEARCH-06 | 001 | FTS migration | search route / KeywordSearch | search tests + browser | Not run |
| AC-ORDER-03 | 002 | stock CHECK, atomic batch | purchase service / PurchaseForm | concurrency log + negative control + SQL | Not run |
| AC-ORDER-08 | 002 | — (no mutation) | write guard / PurchaseForm message | writes-disabled test + deployed 403 smoke | Not run |
| AC-EVT-02 | 003 | processed_events PK, sales_daily | Queue consumer / status | duplicate delivery test + aggregate SQL | Not run |
| AC-RAG-02 | 003 | D1 hydration | recommend route / RecommendationPanel | changed-price test | Not run |
| AC-EXT-03 | 004 | junction PK | extension route / panel | duplicate link test | Not run |

Link exact files, command output, commit SHA and date after execution. A screenshot does not prove a transaction.

### Step 2. Run all regression layers and PR/CI

```bash
npm ci
npm run generate-types
npm run typecheck
npm run build
npm run test
```

CI on PR should install locked dependencies, generate binding types, typecheck, build React, run pure/UI and isolated local Worker tests, and report failures. Use separate explicitly approved remote integration checks for AI/Vectorize/Queue; do not expose secrets to untrusted PR workflows. Never make remote calls a prerequisite for ordinary local tests. Review Git diff, migration order and generated artifacts; fix failures with evidence. If any critical integrity test fails, do not release.

Suggested minimal workflow for an instructor-tested starter (adjust project scripts and actions to approved versions):

```yaml
name: CI
on: [push, pull_request]
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
      - run: npm ci
      - run: npm run generate-types
      - run: npm run typecheck
      - run: npm run build
      - run: npm run test
```

### Step 3. Compare search correctness and performance

Prepare at least five fixed queries including exact title/author, natural language, no-match, case and whitespace. Define expected relevant IDs before comparing. Record result IDs and relevance judgment for SQL LIKE, FTS5 and Vectorize. Measure comparable client-to-API durations with a fixed small dataset and repeated runs (e.g. five trials), separate cold/warm conditions, report median and conditions. For search relevance, calculate precision@k when applicable, with known relevance labels; no claims about speed or quality without measurements. Use `EXPLAIN QUERY PLAN` for SQL and FTS queries where supported. Explain that different search semantics may yield different correct results. Save `docs/search-evaluation.md`.

### Step 4. Deploy — student-controlled remote operations

Check account identity, selected Worker, D1 database, pending migration list, Queue/index names (the `-demo` Vectorize index), `WRITES_ENABLED` value for this target (`"false"` for the public read-only URL), rate-limit configuration, and backup/restore strategy. Never reset a shared/production database.

**Backup/restore with FTS5:** `wrangler d1 export` does not work on a database containing FTS5 virtual tables (Section 10, Step 3). Before applying remote migrations, record the current D1 Time Travel restore point (bookmark/timestamp) for the demo database using the Time Travel commands of the installed Wrangler version, and document how to restore to it. Export-based backup is acceptable only with the drop-export-recreate workaround, which must itself be tested locally first. Use synthetic seed records and idempotent seed logic; no real customer data. Confirm the target is the student's dedicated demo release. Build before deployment because the generated React bundle is not committed.

```bash
npx wrangler whoami
npx wrangler d1 migrations list bookstore-db --remote
# Student explicitly approves the actual target and backups before each write:
npx wrangler d1 migrations apply bookstore-db --remote
npx wrangler d1 execute bookstore-db --remote --file sql/seed.sql
# Run the approved vector-indexing script against that target's own demo dataset
npm run build
npx wrangler deploy
```

Review the actual seed SQL before applying; it must not reset stock or existing purchases on repeated deployment. Record migration state and actual deployment URL. If migration succeeds but deployment fails, stop and assess compatibility before recovery; rolling back Worker code does not automatically undo D1 migrations. CD is optional; manual instructor-approved deployment is sufficient. Any CD must use least-privilege, protected secrets and approval gates.

### Step 5. Verify deployed and local behavior separately

| Deployed read-only smoke | Local/isolated write acceptance |
|---|---|
| open `/`, CSS and compiled JS; no JS load failure | simulated purchase via real browser; receipt and stock decrease |
| health, catalog, keyword/FTS search and book detail | insufficient stock, same-key retry, concurrency, rollback |
| opt-in semantic/RAG inference with no order mutation (cost-aware); one burst check showing 429 when the limit is exceeded | outbox creation, failed publication, duplicate consumer, retry |
| read-only extension listing; status 404 for a wrong `X-Request-Key` | extension mutations and constraint violations |
| `POST /api/orders` returns 403 `WRITES_DISABLED` and stock is unchanged (verify with a remote read-only `SELECT`) | full purchase journey with `WRITES_ENABLED=true` |

The original course uses simulated purchases at the deployed URL. This revision keeps production smoke read-only by default, following the safety policy of the React reference, and enforces it in code through the `WRITES_ENABLED` guard; writes use local or separately approved isolated demo targets. Demonstrate full purchase journey locally in the same code revision; deployed remote writes require an explicitly approved isolated test environment. Record API/SQL/browser proof, actual target, commit and time. No live test claims if remote service is unavailable.

### Step 6. Converge, Wiki lint, reflection

Run convergence (or explicit spec/code/test comparison), record and resolve mismatches or list unmet ACs. Ask Wiki Skill to lint unsupported claims, stale statements, broken links, missing evidence and commit references. Fix curated pages only; never change code/specs to satisfy a wiki summary. Draft reflection: what was built, database concepts, AI contribution vs student decisions, AI errors and proof, CHG, wiki contribution and future improvement.

**Deliverables for December 10:** real deployment URL and smoke report; local browser acceptance report; final PR and actual CI; search evaluation; traceability matrix; wiki lint and fixes; reflection draft and evidence index.

# 13. Session 5 — December 10 (Thursday)

## Review 5 — Final Database Capstone Defense

Five minutes per student (4-minute demo + 1-minute question). Prepare local fixtures and browser tabs in advance. Demonstrate deployed read-only catalog/search and advanced features; demonstrate purchase and inventory changes on the local/approved isolated target. Then present SQL integrity evidence, individual extension, traceability and CHG. If remote dependencies fail, present actual prior recorded evidence and report the current failure; do not substitute fabricated results.

| Time | Presentation |
|---|---|
| 0:00–0:45 | React catalog, SQL/FTS5 search, architecture |
| 0:45–1:45 | local purchase/receipt, refreshed stock, SQL and concurrency evidence |
| 1:45–2:45 | Queue idempotency, semantic search and RAG grounding |
| 2:45–3:30 | individual extension, ERD and SQL |
| 3:30–4:00 | traceability, spec change and wiki evidence |
| 4:00–5:00 | instructor question |

Possible questions: Why M:N? Which constraint prevents overselling? Why is a D1 batch atomic? Why is a duplicate queue message safe? What differs between FTS5 and Vectorize? Why not store authoritative inventory in React or Vectorize? How does the system prevent an AI model from supplying prices? How did you verify generated SQL? Why did the spec change?

Pass evidence: deployed website, browser/API/D1 consistency, actual automated tests, explainable database design and extension, complete deliverables. Final question for every student: “The AI wrote the code. Why should anyone believe that the program works correctly?” Answer with requirements, code, SQL, tests and real output.

## Lab 5 — Final submission and reflection (10 minutes)

1. Record feedback in `docs/reviews.md` and sanitized `wiki/raw/`.
2. Update final wiki log and verify source references.
3. Finish reflection and README (run steps, deployment URL, actual limitations).
4. Ensure `git status` is clean after committing approved files. Tag `final` only on the actual submitted commit; report unmet criteria honestly.

```bash
git status --short
git log -1 --oneline
# after review and commit:
git tag final
git push origin final
```

Submit GitHub repository URL, deployment URL, commit SHA and tag. Do not include node_modules, local state, personal agent files or credentials.

# 14. Development Cycle, Review and Grading

## 14.1 SDD iteration for every feature

Specify → Clarify & Approve → Plan & Tasks → Implement → Verify (SQL, API, React) → Revise → Ingest & Commit. Return to specification if testing discovers a new requirement. The student owns decisions and approvals; the agent assists implementation. Small visual/style fixes need no new spec; small behavioral bugs require a reproduction test and, if necessary, an update to the current spec. New table/API or high-risk purchases need full workflow and failure/concurrency tests. Never accept a converge report instead of actual execution.

## 14.2 Grading — 100 points (Database Theory emphasis)

Retain the original 80 common-core + 20 individual/process structure. React is assessed as evidence of usable database integration, not as a replacement for SQL work.

| Common Core | Criteria | Points |
|---|---|---:|
| Relational Modeling & 3NF | ERD, cardinality, normalization, keys and constraints | 15 |
| SQL, CRUD, JOIN, INDEX, FTS5 | correct queries, indexing and synchronized FTS | 20 |
| Transactions & Concurrency | atomicity, stock, rollback, idempotency, concurrent tests | 20 |
| Worker API, React UI & Deployment | typed API 2; working browser journey 4; deployed assets/smoke 2 | 8 |
| Queues & Outbox | transactional outbox, retry, idempotent processing | 6 |
| Vectorize & RAG | real retrieval, verified IDs and current D1 fields | 6 |
| Testing & Performance | actual SQL/API/UI tests and search evaluation | 5 |
| **Total** | | **80** |

| Individual & Process | Criteria | Points |
|---|---|---:|
| Individual Innovation | meaningful relation, migration, SQL/API/React UI and tests | 10 |
| Living Spec & Traceability | CHG records and consistency of spec/code/SQL/UI/test | 5 |
| AI Evidence & Project Wiki | prompt log, error analysis, sources and verified knowledge | 5 |
| **Total** | | **20** |

No full credit for work the student cannot explain or evidence that was not actually run. Document length and UI decoration are not grading criteria. Keep outstanding remote issues visible; award demonstrated local criteria separately rather than inventing success. Optional DO does not substitute for mandatory atomicity and concurrency evidence.

## 14.3 90-minute class pattern (15 students, adapt to actual enrollment)

| Activity | Reviews 1–4 | Review 5 |
|---|---:|---:|
| Lecture and general feedback | 10 min | 5 min |
| Presentations | 45 min (3 × 15) | 75 min (5 × 15) |
| Questions / feedback | 15 min | included |
| Next Lab kickoff | 15 min | 10 min (Lab 5) |
| GitHub/Wiki cleanup | 5 min | — |
| Total | 90 min | 90 min |

## 14.4 Instructor review checklist

- Review 1 (Nov 24): proposal; new entity/relationship; one story and three ACs; tool versions including pinned `specify version`; main-agent selection; Wiki vault. If the starter ZIP is not yet distributed, assess only the left column of the Lab 0 fallback table and defer starter/D1/build evidence to Review 2 without penalty.
- Review 2 (Dec 1): six-table ERD, 3NF, PK/FK/CHECK/UNIQUE, live JOIN/GROUP BY, actual React catalog/search, search tests, CHG-001 (Case A or Case B), extension draft, any deferred Lab 0 evidence.
- Review 3 (Dec 3): FTS5 sync and recorded export limitation, atomic purchase UI/API, error envelope codes, write guard, D1 stock/order/item/outbox proof, twenty local concurrency trials, negative-control result, idempotency, core-a tag and converge. Live demo limited to one purchase + one D1 query; the rest from recorded evidence.
- Review 4 (Dec 8): Queue duplicate (aggregate unchanged) and recovery, cron drain, scoped status endpoint, semantic/RAG D1 grounding with separate dev/demo indexes, rate limiting, extension migration + React + tests, AI error analysis, CHG.
- Review 5 (Dec 10): deployed read-only smoke including 403 on purchase, Time Travel restore point recorded, local full journey, actual CI/test/SQL evidence, traceability, search evaluation, wiki lint, reflection and final tag.

# 15. Final Submission Checklist

| Deliverable | Location |
|---|---|
| Source code, React and release history | src/, client/, public/, GitHub core-a and final tags |
| Setup and deployment URL | README.md |
| Authoritative living specs | .specify/memory/constitution.md, specs/001–004 |
| ERD and normalization rationale | plan.md, data-model.md |
| SQL migrations and seed | migrations/, sql/seed.sql |
| Automated tests | tests/ |
| Browser, SQL, API, test and deployment evidence | evidence/, docs/browser-test-report.md, docs/deployment-report.md |
| Search evaluation | docs/search-evaluation.md |
| CHG and traceability | docs/changes.md, docs/traceability.md |
| AI interaction and student review | docs/ai-prompt-log.md, docs/reviews.md |
| Project Wiki and lint | wiki/ |
| Reflection | docs/reflection.md |

# Appendix A — Instructor Hint: Atomic Purchase Pattern

This is reference guidance, not completed starter code. Adapt it to the student's approved schema and test it. Assume positive integer quantities, known demo customer/book, `CHECK (stock >= 0)`, `UNIQUE(request_key)`, FK constraints and unique order event. The price snapshot comes from D1 inside the transaction.

```ts
// Worker service example; validation and idempotent replay handling surround this batch.
await env.DB.batch([
  env.DB.prepare('INSERT INTO orders (customer_id, request_key) VALUES (?, ?)')
    .bind(customerId, requestKey),
  env.DB.prepare('UPDATE books SET stock = stock - ? WHERE id = ?')
    .bind(qty, bookId),
  env.DB.prepare(`INSERT INTO order_items (order_id, book_id, quantity, unit_price_cents)
    SELECT o.id, ?, ?, (SELECT price_cents FROM books WHERE id = ?)
    FROM orders o WHERE o.request_key = ?`)
    .bind(bookId, qty, bookId, requestKey),
  env.DB.prepare(`INSERT INTO order_events (order_id, event_type)
    SELECT id, 'order.created' FROM orders WHERE request_key = ?`)
    .bind(requestKey),
]);
```

Ensure `unit_price_cents` is NOT NULL and the scalar subquery for a nonexistent book fails through constraints; also test unknown book/customer, not just a preliminary existence check. A zero-row UPDATE alone does not fail. A stock CHECK violation should roll back all batch statements. A duplicate key causes rollback; read the original receipt and compare customer/book/quantity before returning it. Distinguish known business conflicts from unexpected DB errors; do not leak database internals. Do not map all UNIQUE failures to successful replay. After success, return stored receipt; event publication is a separate retryable operation.

Failure diagnosis after rollback (do not parse D1 error strings; see Section 10, Step 2):

```ts
// Worker service sketch; helpers (findOrderByRequestKey, samePayload,
// storedReceipt, apiError, log) are student tasks. All reads are parameterized.
try {
  await env.DB.batch(purchaseStatements); // the batch above
} catch (err) {
  const existing = await findOrderByRequestKey(env.DB, requestKey);
  if (existing) {
    return samePayload(existing, { customerId, bookId, qty })
      ? Response.json(await storedReceipt(env.DB, existing.id), { status: 200 })
      : apiError(409, 'IDEMPOTENCY_CONFLICT', 'Request key already used for a different purchase.');
  }
  const book = await env.DB.prepare('SELECT stock FROM books WHERE id = ?')
    .bind(bookId).first<{ stock: number }>();
  if (!book) return apiError(404, 'BOOK_NOT_FOUND', 'Book not found.');
  const customer = await env.DB.prepare('SELECT 1 AS ok FROM customers WHERE id = ?')
    .bind(customerId).first();
  if (!customer) return apiError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
  if (book.stock < qty) {
    return apiError(409, 'INSUFFICIENT_STOCK', `Only ${book.stock} copies available.`);
  }
  log(err); // server-side only
  return apiError(500, 'INTERNAL_ERROR', 'Purchase could not be completed.');
}
```

The diagnosis explains the failure; it does not provide the integrity guarantee. The guarantee comes from the CHECK, UNIQUE and FK constraints evaluated inside the atomic batch.

Concurrency test pattern (pseudocode — fixture setup and helper implementation are student tasks):

```ts
for (let trial = 0; trial < 20; trial++) {
  const fixture = await createFreshLocalFixture({stock: 1});
  const a = {customerId: fixture.customerA, bookId: fixture.bookId, qty: 1,
    requestKey: crypto.randomUUID()};
  const b = {...a, customerId: fixture.customerB, requestKey: crypto.randomUUID()};
  const results = await Promise.all([postOrder(a), postOrder(b)]);
  expect(results.map(r => r.status).sort()).toEqual([201, 409]);
  // Directly assert D1 stock, orders, items and events for these unique keys.
  await assertDatabaseState(fixture.bookId, [a.requestKey, b.requestKey], {
    stock: 0, orders: 1, items: 1, events: 1
  });
}
```

Use isolated fixtures per trial and run only on local or approved isolated demo resources. One successful trial alone does not establish concurrency correctness under all schedules.

Negative-control pattern (pseudocode; test-only, never imported by `src/`):

```ts
// tests/concurrency/unsafe-purchase.ts — deliberately WRONG, for detection-power proof.
// Runs against a separate local test DB whose schema omits CHECK (stock >= 0).
async function unsafePurchase(db: D1Database, p: Purchase) {
  const row = await db.prepare('SELECT stock FROM books WHERE id = ?')
    .bind(p.bookId).first<{ stock: number }>();
  if (!row || row.stock < p.qty) return 409;
  await db.prepare('INSERT INTO orders (customer_id, request_key) VALUES (?, ?)')
    .bind(p.customerId, p.requestKey).run();           // separate statement, no batch
  await db.prepare('UPDATE books SET stock = stock - ? WHERE id = ?')
    .bind(p.qty, p.bookId).run();
  return 201;
}
// Same 20-trial loop as above, calling unsafePurchase. Record the actual number of
// trials that oversold. If 0/20, the test lacks detection power: strengthen it
// before treating the safe implementation's 20/20 as evidence.
```

# Appendix B — Telegram SDD Request Templates

```text
[Select]
Select online-bookstore at <absolute path>. Read AGENTS.md and relevant skills.
Report git status. Do not edit anything.

[Specify]
Propose specs/002-purchase/spec.md with AC-ORDER-01..07 and UI ACs.
Identify ambiguities. Do not implement. Wait for my approval.

[Plan]
I approve the specified changes. Propose relational design, transaction SQL,
API/TSX contract, failure tests and tasks. Do not implement until approved.

[Implement]
I approve the listed tasks only. Implement SQL/TS/TSX/tests in this repository.
Run local tests and D1 assertions. No remote deployment or resource changes.
Report actual results, changed files and failed acceptance criteria.

[Converge]
Compare approved specs, code, migrations, browser UI and tests. Report each
mismatch and proposed fix. Do not invent PASS or change approved specs.

[Wiki]
Ingest the student-approved sanitized files in wiki/raw/ and evidence references.
Update index, log, design decisions and lessons. Cite source paths and commit.
Do not modify raw evidence, code or specs. Mark unverified statements.
```

# Appendix C — Source and Revision Notes

Primary course source: `20261117_DT_Online_Bookstore_Capstone.pdf` (rename the downloaded copy, which carries a `(4)` suffix, before distribution) — schedule and three sprints (pp. 1–2); common features/extension choices (pp. 7–9); repository and assessment (pp. 9–11 and final pages); Labs 0–5; atomic purchase appendix.

React and shared-agent reference: `20261123_SE_Capstone_Full_Stack_React_TypeScript_v5.md` (rename the downloaded copy, which carries a `(6)` suffix) — React/TypeScript, same-origin assets/API, split runtime configs, browser testing (sections 3–4); single main agent and project Wiki (sections 5–6); starter preparation (section 7); local-write/remote-smoke evidence discipline. This Database Theory revision retains the bookstore domain, SQL-backed search and original database grading rather than copying ticket reservations, KV or the six-session Software Engineering release plan.

Useful official references to check against the installed versions before Lab execution:
- GitHub Spec Kit: https://github.com/github/spec-kit
- Cloudflare Workers: https://developers.cloudflare.com/workers/
- D1: https://developers.cloudflare.com/d1/
- Durable Objects: https://developers.cloudflare.com/durable-objects/
- Queues: https://developers.cloudflare.com/queues/
- Workers AI: https://developers.cloudflare.com/workers-ai/
- Vectorize: https://developers.cloudflare.com/vectorize/
- React: https://react.dev/
- OpenClaw: https://docs.openclaw.ai/
- Spec Kit integrations reference: https://github.github.io/spec-kit/reference/integrations.html
- D1 import/export (virtual-table limitation): https://developers.cloudflare.com/d1/best-practices/import-export-data/
- D1 foreign keys: https://developers.cloudflare.com/d1/sql-api/foreign-keys/

# Appendix D — Revision 2 Change Log (November 24, 2026)

Revision 2 applies the findings of the November 24 plan review. Three platform facts were checked against official documentation on that date: the current Spec Kit `--integration generic` syntax, the D1 export limitation for virtual tables, and D1's default foreign-key enforcement. All other new commands and configuration remain proposed contracts to be verified against the installed tool versions, as stated in the evidence policy.

| # | Area | Change | Sections |
|---|---|---|---|
| R2-01 | Setup | Spec Kit installation pinned to one instructor-tested tag; old vs. current flag syntax explained; generic-integration skill output must be verified in preflight | 6.2, 7.2 |
| R2-02 | Setup | Review 1 assessment table for the case where the starter ZIP is not yet distributed | 8 (Lab 0), 14.4 |
| R2-03 | API | Mandatory error envelope `{error:{code,message}}`; distinct codes for `INSUFFICIENT_STOCK` and `IDEMPOTENCY_CONFLICT`; `ApiError` carries `code` | 5.2, 5.3, 5.4, AC-ORDER-09 |
| R2-04 | Transactions | Failed batch diagnosed by post-rollback parameterized reads instead of D1 error-string parsing | 10 (Lab 2 Step 2), Appendix A |
| R2-05 | Concurrency | Required negative control (unsafe read-then-write, with and without CHECK) to prove the concurrency test has detection power | 10 (Lab 2 Step 5), Appendix A |
| R2-06 | Queues | Consumer uses inbox pattern (`processed_events`) and updates a `sales_daily` projection in the same batch, so duplicate delivery is observable; AC-EVT-02 strengthened | 4.1, 11 (Lab 3 Step 3) |
| R2-07 | Queues | Cron trigger added for the outbox drain; AC-EVT-04; manual drain endpoints fall under the write guard | 11 (Lab 3 Steps 2–3) |
| R2-08 | FTS5 / Backup | D1 export limitation with FTS5 recorded; Lab 4 backup uses Time Travel or the tested drop-export-recreate workaround | 10 (Lab 2 Step 3), 12 (Lab 4 Step 4) |
| R2-09 | Security | `WRITES_ENABLED` guard (default `"false"`, `.dev.vars` sets `"true"` locally); AC-ORDER-08; deployed smoke checks 403 | 5.2, 6.3, 10, 12 |
| R2-10 | Security | Order status scoped by `X-Request-Key` header (IDOR prevention); AC-EVT-05 | 5.2, 5.4, 11 |
| R2-11 | Cost | Rate limiting or Access for AI endpoints; 429 `RATE_LIMITED`; AC-SEC-01 | 5.2, 11, 12 |
| R2-12 | Vectorize | Separate `-dev` and `-demo` indexes; string vector IDs validated back to integers; eventual visibility after upsert | 11 (Lab 3 Steps 2, 4) |
| R2-13 | Text | "Other nine common features" corrected to eight | 3.3 |
| R2-14 | Living spec | CHG-001 covers both missing behavior (Case A) and agent-added unspecified behavior (Case B) | 9 (Lab 1 Step 6) |
| R2-15 | Front end | AbortController required for AI-backed components; `npm run watch` added so TSX edits rebuild during `dev` | 5.3, 5.4, 6.3 |
| R2-16 | Schedule | Extension work may start after 004 approval and `core-a`; Review 3 split into a short live demo plus recorded evidence | 2.1, 11, 14.4 |
| R2-17 | Sources | Download-copy suffixes removed from source filenames | Appendix C |

Grading weights (80 + 20) and the 90-minute class pattern are unchanged.
