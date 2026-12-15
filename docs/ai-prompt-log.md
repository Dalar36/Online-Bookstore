# AI prompt log

One row per working session in this copy. The log records what was asked, what the
agent produced, what the student approved, what actually ran and where the evidence is.
It deliberately contains no prompts or results from the sample project.

| Date | Repository | Prompt / goal | Agent output | Approval | Changed paths | Verification |
|---|---|---|---|---|---|---|
| 2026-12-15 | `C:\Users\zhams\Ayusha\online-bookstore-STUDENT` | "Make this copy my own submission: my identity, my repo, my Cloudflare resources, my own runs and screenshots. Do not present foreign artifacts as ours." | Identity and resource names replaced (`wrangler.jsonc`, `docs/proposal.md`); author evidence moved to `evidence/_inherited/` with a README; `.obsidian` scratch deleted; `.dev.vars` created for local writes; `scripts/search-eval.mjs` fallback URL removed | Approved by the student, including all 11 blocking questions (student ID, GitHub repo, account email, plan, resource names, evidence policy, no PR) | `wrangler.jsonc`, `docs/proposal.md`, `scripts/search-eval.mjs`, `.dev.vars`, `evidence/_inherited/**`, `evidence/**`, `docs/**`, `wiki/**` | `npm ci` 193 packages; `generate-types`, `typecheck`, `build` (202.9 kb); 4 migrations + seed; unit 27/27; UI 25/25; FTS 12 PASS; integration 22+45+38; D1 assertions 112+9; negative control A/B/C 20/20; `api:check` 29, `api:check:lab3` 35; `eval:search` LIKE 9.32 / FTS5 8.88 ms, vector Not run; browser journey order #1 with pending → processed |
| 2026-12-15 | same | "Write the docs and wiki from the real runs; keep `Not run` where it is not run." | `evidence/INDEX.md` recreated; `docs/traceability.md`, `lab-checkpoints.md`, `deployment-report.md`, `browser-test-report.md`, `search-evaluation.md`, `spec-convergence.md`, `defense-script.md`, `ai-error-analysis.md`, `changes.md`, `reflection.md`, `reviews.md`, `wiki-lint-report.md` and `wiki/*` rewritten with our numbers | Same approval as above (documentation refresh, no product code change) | `evidence/INDEX.md`, `docs/*.md`, `wiki/*.md` | Re-ran `npm run typecheck` after the `search-eval.mjs` edit → exit 0; identifiers scan → zero foreign IDs outside `evidence/_inherited/` |

## Rules that applied to every row

- No new product code or plan change without the student's approval.
- Every PASS in the documents points at a file produced by a command in this copy.
- Anything account-level or irreversible (`wrangler login`, resource creation, `deploy`,
  `git push`, Time Travel restore) is left to the student and marked **Not run** here.
- The sample project's evidence is kept only in `evidence/_inherited/` and is never cited
  as ours.
