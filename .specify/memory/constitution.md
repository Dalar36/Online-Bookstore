# Online Bookstore Constitution

Project: Database Theory and Application capstone — Online Bookstore (React + TypeScript Worker + Cloudflare D1).
Status: **Ratified 2026-12-16 by Zhamsaranov Aldar (2024077).**

## Core Principles

### I. Database Integrity First
Database constraints protect authoritative data even when the React client, a script or an AI agent submits invalid values. `NOT NULL`, `UNIQUE`, `CHECK`, foreign keys and composite primary keys are enforced in D1, not only in application code. UI convenience never justifies weakening a constraint.

### II. Relational Modeling and 3NF
The core schema is normalized to Third Normal Form. Many-to-many relationships use an explicit junction table. A value that is a historical fact (for example `order_items.unit_price_cents`) is stored separately from the current catalog value (`books.price_cents`) and is never recomputed from it. Deliberate denormalization is allowed only as a documented, rebuildable projection.

### III. Measurable Acceptance Criteria
Every feature is defined by acceptance criteria that another person can test without asking the author. Phrases such as “works well” or “handles errors properly” are not acceptance criteria. Each AC maps to an implementation file, a test and evidence.

### IV. Secure SQL
Every user-supplied value reaches SQL only through bound parameters. String interpolation of query text, IDs or search terms is forbidden. `LIKE` wildcards supplied by a user are escaped and `ESCAPE` is declared. SQL errors, stack traces and D1 internals are never returned to the browser.

### V. Transaction Integrity
Any operation that changes more than one row is atomic. A purchase either creates the order, its items, the stock decrement and the outbox event, or changes nothing. Negative stock and duplicate orders must be impossible, not merely unlikely. Idempotency is enforced by a database `UNIQUE` key, not by a disabled button.

### VI. Full-Stack Consistency
D1 is the single source of truth for books, prices, inventory and orders. React renders what Worker APIs return; it never invents price or stock and never treats a locally computed total as authoritative. Workers AI and Vectorize may rank or explain, but the price and availability shown to the customer are re-read from D1.

### VII. Verification with Actual Evidence
A feature is complete only when its tests, SQL queries and browser behaviour were actually executed and recorded. Inspection is not verification. Unrun checks are reported as `Not run`; failed checks as `FAIL`. No fabricated output, screenshot, commit SHA, deployment URL or test count.

### VIII. Living Specifications
Requirements change through an explicit, reviewed change record (CHG-xxx): observe the current behaviour, propose the revised requirement and AC, obtain approval, then change code or, for already-implemented desirable behaviour, record it retroactively and pin it with a regression test. The wiki never replaces the specification.

### IX. Safe Development
Only synthetic customers, books and simulated purchases are used. Remote migrations, deployments, secret handling and destructive commands are performed by the student, after approval. One OpenClaw `main` agent and one project at a time; no additional agents.

## Additional Constraints

- Runtime stack: React + TSX client, TypeScript Cloudflare Worker, Cloudflare D1. Money is stored as integer cents.
- Local-first: every lab is verifiable on a local machine with `--local` D1 and no Cloudflare account.
- Mutating API routes are guarded by `WRITES_ENABLED`; the committed default is `false`.
- The generated browser bundle `public/assets/app.js` is a build artifact: never hand-edited, never committed.
- Search executes in the database. Client-side filtering of already-loaded books does not satisfy a search requirement.
- English sample data defines the case-folding scope; broader Unicode behaviour is not claimed without evidence.

## Development Workflow

1. Read `AGENTS.md`, `README.md`, the approved specification and Git status.
2. Propose or update the specification and clarify ambiguities.
3. Propose the plan, data model and tasks; wait for student approval.
4. Implement only approved tasks, including migration, API, UI and tests.
5. Execute typecheck, build, unit, UI and integration tests; run the SQL assertions.
6. Compare actual output with every AC; record evidence under `evidence/`.
7. Update the project wiki from approved evidence only.
8. Converge: report requirement → implementation → test → evidence, with PASS/FAIL/NOT RUN.

## Governance

The constitution supersedes local habits and generated suggestions. Amendments require a documented change record and student approval, and must state which existing work is affected. Any conflict between this constitution and an approved feature specification is resolved in favour of the constitution until the student decides otherwise. Compliance is reviewed at each lab checkpoint.

**Version**: 1.0.0 | **Ratified**: 2026-12-16 | **Last Amended**: 2026-12-01

**Ratification log**: 1.0.0 — 2026-12-16, ratified by Zhamsaranov Aldar (student ID 2024077) without amendments.
