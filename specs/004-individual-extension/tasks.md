# Tasks — University Textbook Store

**Feature**: `004-individual-extension`

**Status (2026-12-16)**: CHG-002 approved; T401–T407 and T409 executed locally. T408 is **closed** on 2026-12-16 with a local browser pass: DB301 default scope returned books 1,2 and `?all=true` returned 1,2,6, the rendered cards matched direct SQL price/stock, and the Network responses and screenshots are recorded in `evidence/browser/`. `core-b` remains untagged; remote rows are `Not run` except where the Lab 3 deployment evidence applies.

The extension is implemented inside the Lab 3 branch. Shared runner, config and evidence tasks are in `specs/003-events-recommendation/tasks.md`; the mapping is noted per task.

- [x] **T401** — Student approves CHG-002 and this plan/tasks; `specs/004-individual-extension/spec.md` stays Approved.
- [x] **T402** — Create `migrations/0004_extension.sql` (shared 003 task T305): `courses`, `course_books` with `required` CHECK, junction PK, FKs, book index. Do not edit `0001_initial.sql`.
- [x] **T403** — Create `sql/seed-lab3.sql` (T305): DB301/CS201/AI401, book 2 in two courses, book 6 optional with stock 0; `INSERT OR IGNORE`; update `seed:local`. Apply to isolated D1 and save schema/seed evidence.
- [x] **T404** — Implement `src/services/courses.ts` and `src/routes/courses.ts` (T311): list, required/all query with bound flag, write-guarded link creation, 400/404/409 mapping.
- [x] **T405** — Implement `client/components/ExtensionPanel.tsx` and wire it in `App.tsx`/styles (T323–T324): course list, required default, `all=true` checkbox, loading/empty/error, D1 price/stock, detail navigation.
- [x] **T406** — Add `tests/integration/extension.test.ts` (T328) and extension UI tests (T332): AC-EXT-01…06, duplicate 409, unknown 404, empty boundary, required/all, write-disabled 403.
- [x] **T407** — Extend `scripts/assert-lab3-db.mjs` and `scripts/lab3-api-check.mjs` (T334–T335) with junction uniqueness, cross-course membership and extension API responses; save evidence.
- [x] **T408** — Browser journey (T336): select courses, verify required/all IDs and price/stock against direct SQL; capture screenshots and Network. Executed locally 2026-12-16 on the in-app browser: `GET /api/courses/1/books` → ids `[1,2]`, `?all=true` → ids `[1,2,6]`; UI cards `39.00/5`, `32.00/3`, `42.00/sold out`; SQL agrees (`evidence/browser/network-courses-t408.txt`, `lab3-courses-t408.txt`, `lab3-courses-t408.sql`, `course-db301-required-t408.jpeg`, `course-db301-all-t408.jpeg`, Worker log `dev-server-8790-t408.log`).
- [x] **T409** — Update traceability AC-EXT-01…06 and wiki only from executed evidence (T340–T341); mark remote rows `Not run`.

## AC map

| AC | Primary tasks |
|---|---|
| AC-EXT-01 | T402, T404, T406 |
| AC-EXT-02 | T403, T406, T407 |
| AC-EXT-03 | T402, T404, T406, T407 |
| AC-EXT-04 | T404, T405, T406, T408 |
| AC-EXT-05 | T404, T406, T407 |
| AC-EXT-06 | T403, T404, T405, T406, T408 |
