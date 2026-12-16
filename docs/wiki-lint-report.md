# Wiki lint report — Lab 4

Audited 2026-12-15. Scope: `wiki/WIKI-RULES.md`, `wiki/index.md`, `wiki/log.md`,
`wiki/design-decisions.md`, `wiki/test-results-and-lessons.md`,
`wiki/search-evaluation.md`, `wiki/sources/*.md`. Method: the eight checks required by
Session 4 (broken links, unsupported claims, outdated decisions, contradictions with
approved specs, missing evidence references, unverified test results, foreign data,
secrets) plus a manual read of every page.

The wiki arrived with the sample project's content: another host, another Node version,
commit SHAs, CI run ids, a deployment URL and numbers from runs we did not perform. Those
are now replaced with this working copy's facts. The student approved the documentation
refresh as part of the plan, so the corrections below are applied; no `raw/`, spec,
source or evidence file was touched.

## Findings and corrections

| ID | File | Type | Problem | Correction |
|---|---|---|---|---|
| L-01 | `wiki/sources/lab0-setup.md` | Foreign data | Another host path (`C:\Users\<other>\…`), Node 26, npm 11, git 2.51 | Replaced with our path, Node 22.23.5, npm 10.9.9, git 2.56.1 |
| L-02 | `wiki/sources/lab0-setup.md`, `lab1-…`, `lab2-…`, `lab3-…` | Foreign data | Commit SHAs (`dde2f83`, `e14e7a4`, `ba4481a`, `8f70224`) for commits that do not exist in this copy | Removed; the copy has no `.git` yet, and the page says so |
| L-03 | `wiki/test-results-and-lessons.md` | Wrong numbers | Build 185.4 / 188.4 / 192.6 kb, unit 1/1 → 8/8, integration 19/19 | Replaced with our one run: build 202.9 kb, unit 28/28, UI 25/25, integration 22+45+38 |
| L-04 | `wiki/search-evaluation.md` | Foreign measurements | Medians 7.18 / 7.07 / 1115.76 ms and vector scores measured on another account | Replaced with our LIKE 9.32 ms and FTS5 8.88 ms; vector marked **Not run** |
| L-05 | `wiki/design-decisions.md` DD-021 | Foreign claim | Named a deployed Worker URL, account D1/Queue/Vectorize and a "write window" that never happened here | Rewritten as a *planned* target; evidence column says **Not run** |
| L-06 | `wiki/design-decisions.md` DD-005 | Outdated decision | Node 26 deviation | Resolved: Node 22 is installed, no deviation |
| L-07 | `wiki/sources/lab3-…` | Foreign claim | A "deployed target (real account)" section with account id, scores, 429 burst and queue round-trip | Removed; replaced by a "Not run (needs the student's deployment)" table |
| L-08 | `wiki/log.md`, `wiki/index.md` | Foreign history | Log entries dated 2026-12-01…10 describing another author's ingests; index listed commits | Rewritten as our 2026-12-15 ingest + lint entries; index lists sources without commits |
| L-09 | `wiki/test-results-and-lessons.md` | Wrong reference | Evidence paths `evidence/setup/unit-test.txt`, `evidence/sql/lab3-schema.txt`, `evidence/deployments/*` that do not exist here | Pointed at files that exist (`evidence/tests/*`, `evidence/sql/schema.txt`) |
| L-10 | `wiki/test-results-and-lessons.md` | Count drift | "26 lessons" and Lab 3 unit 23/23 | Fourteen lessons as written here; unit 28/28 matches `evidence/tests/unit.txt` |

## Checks that passed

| Check | Result |
|---|---|
| Broken wikilinks | None: every `[[…]]` target exists in `wiki/` |
| Unsupported PASS claims | None: every result row names an `evidence/` file that exists; remote work is **Not run** |
| Contradiction with approved specs | None on behaviour: D1 is the only price/stock source, `mode=like` is default, `MIN_SEMANTIC_SCORE=0.6` (CHG-004), limiter 10/60, write guard off by default |
| Foreign identifiers | Zero occurrences of the sample project's student ID, account ID, D1 ID, deployment URL, CI run ids or host path in `wiki/` |
| Secrets | No tokens, keys or passwords. Local request keys are test values (`cc6530b3…`) already published in `evidence/` |
| Orphan pages | None: all pages are linked from `index.md` |

## Notes

- The corrections are a **content replacement**, not a history rewrite: this copy is a new
  submission under student 2024077, so the sample project's history does not belong here.
  It remains available in `evidence/_inherited/` for reference and is never cited.
- `wiki/WIKI-RULES.md` still says the student supplies sanitized snapshots in `raw/`; that
  rule is unchanged and `raw/` is empty by design.
- Re-check after the corrections: no `[[../` wikilinks, no sample-project student/account/D1 identifiers, no foreign
  paths, every cited evidence file exists, and the unit count matches the file on disk.

## Later state on the same day (after the audit)

The audit above records what the wiki looked like when the lab pages were rewritten. After
the student deployed and pushed, a second ingest updated the wiki with our own facts:
read-only deployment `https://online-bookstore-2024077.2024077-f08.workers.dev` (version
`9b4183b8…`, remote smoke, real 429 burst, Time Travel bookmark), then repository
`https://github.com/Dalar36/Online-Bookstore` (`main` at `87b27f4`, CI runs `49534519859`
and `49534878053` both `success`, tag `v1.0.0` pushed; `evidence/deployments/github-ci.txt`).
DD-021 is now recorded as executed read-only; remote claims point at
`evidence/deployments/`, and the remaining unexecuted rows (ranked real AI answers,
CHG-003 generation check, forced remote retry, deployed cron drain) stay **Not run**.
See `wiki/log.md` for both ingest entries. L-05 and L-02 above describe the pre-deployment
rewrite, not the current wiki state.

## Third state on the same day (after write window, restore and search evaluation)

A third ingest propagated the executed remote results: deliberate write window version
`213cfb54…` (reindex 6 vectors, order #1 + Queue round-trip `pending` → `processed`,
remote D1 proof, controlled deployed `*/5` cron drain), student restore to read-only
version `ac1e7c9c…` (`WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`,
`MIN_SEMANTIC_SCORE=0.5`, writes `403 WRITES_DISABLED`, status scoping), real semantic
and recommendation answers with 16/16 D1 hydration matches, full three-method search
evaluation (LIKE 5.72 ms, FTS5 5.62 ms, vector 543.64 ms, n=30 each, 0 failures) and
populated-index burst (11 × `200` then `429` in 12 ms; configured 10, observed 11),
plus CI run `49538942278` on `main` @ `b6a6964` and the final Time Travel bookmark.
Pages re-checked after this ingest: every cited `evidence/` file exists, foreign
identifiers remain zero outside `evidence/_inherited/`, unsupported PASS claims are none,
and remaining unexecuted parts are still labelled **Not run** (forced remote queue retry
AC-EVT-03, deployed browser rendering of real AI cards, out-of-domain recommendation on
the populated index, `wrangler dev --remote`, Time Travel restore, mobile/throttling/a11y).
Later that day CHG-004 (threshold 0.6 from measured scores) was approved on 2026-12-16,
implemented locally, and redeployed by the student (version `ecbc87c3…`); the remote Q6
re-check is now empty on 5/5 trials, and the out-of-domain recommendation on the populated
index was executed and returned an empty result.
A short fifth pass on 2026-12-16 re-checked the wiki after the CI-run-snapshot push:
`main` at `d803bf6`, six green CI runs (`49534519859`, `49534878053`, `49538942278`,
`49559741648`, `49692033962`, `49694174277`), tag `v1.0.0` still at `87b27f4`, 303 tracked
files and zero foreign identifiers. A sixth pass moved the snapshot to `2cb8088` / 307
files / seven green runs and added the CHG-004, C-02 and T408 results. A seventh pass
followed the student's `85506c9` push and the `0.6` redeploy: `main` at `85506c9` / 315
files, eight green runs (`49701325441` on `85506c9`), deployed version
`ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, Q6 `zzznomatch` empty, out-of-domain
recommendation empty, and search-evaluation medians LIKE 8.03 ms / FTS5 7.57 ms / vector
529.03 ms. The L-01…L-10
findings and the first two sections describe the earlier rewrites, not the current wiki
state.
