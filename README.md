# Online Bookstore — Full-Stack Database Capstone Starter

**Database Theory and Application | 2026 | Rev. 2 | Starter v0.1.0**

React + TSX / TypeScript Worker / Cloudflare D1 / single OpenClaw `main` / Spec Kit / Obsidian / Telegram. See [course plan](docs/course-plan.md) for the complete assessment. This is a Lab 0 skeleton, not a finished bookstore.

## Instructor preflight (before class distribution)

This archive was statically checked with Node 22.16.0. The build environment could not resolve registry.npmjs.org (EAI_AGAIN); dependencies could not be installed and a genuine `package-lock.json` could not be generated. No npm build, Vitest, Wrangler runtime, remote service or Spec Kit init is claimed as tested. Direct dependency versions are pinned as candidate versions; approve any necessary changes as a class. On a connected instructor machine run:

```bash
npm install --package-lock-only --ignore-scripts
npm ci
npm run generate-types
npm run typecheck
npm run build
npm run test
```

Commit the real `package-lock.json` and redistribute the verified archive before treating `npm ci` as the first student command. Never hand-edit a fake lockfile or bypass failed CI. Record the actual results in [preflight](docs/instructor-preflight.md). Verify Spec Kit in a scratch copy as described below. No `node_modules`, private DB or credentials should be redistributed. If using the present archive directly, the first command above is required once before `npm ci`. No external service is contacted by the provided starter API.

## 1. Lab 0 — Setup

Install Node 22, npm, Git, Python/uv, and your existing OpenClaw + Telegram and Obsidian environment. Wrangler may require a recent OS; check the official system requirements. Extract the archive into `~/Projects`, rename the directory and use its actual path:

```bash
cd ~/Projects/online-bookstore-STUDENT
pwd
node --version
npm --version
git --version
python3 --version
uv --version
openclaw --version
openclaw agents list
git init -b main
# Only if the instructor has not supplied a lockfile:
npm install --package-lock-only --ignore-scripts
npm ci
npm run generate-types
npm run typecheck
npm run build
npm run test:unit
npm run test:ui
```

Use `.dev.vars.example` to create `.dev.vars` (local only):

```bash
cp .dev.vars.example .dev.vars
npm run check:starter
npx wrangler d1 execute DB --local --command 'SELECT 1 AS ok;'
npm run dev
```

Windows PowerShell: use `Copy-Item .dev.vars.example .dev.vars` instead of `cp` if needed. The committed config uses an all-zero UUID **placeholder**. It is for local-only initialization; no remote D1 is provisioned. If local tooling rejects it, create your own D1 using the approved procedure below, then use its ID. Never deploy with a placeholder. The compatibility date is intentionally pinned to a date supported by the proposed Wrangler 4.50.0 toolchain; review updates together with the instructor.

In another terminal:

```bash
curl -i http://127.0.0.1:8787/api/health
curl -i http://127.0.0.1:8787/
curl -i http://127.0.0.1:8787/assets/app.js
```

Open http://127.0.0.1:8787 in a browser. Expected (not pre-recorded evidence): health 200 with `{ "status": "ok", "d1": 1 }`, and the React shell reports Worker/D1 connected. Catalog and other known feature routes deliberately return HTTP 501 `NOT_IMPLEMENTED`. Unknown API paths return JSON 404, not HTML. Stop dev with Ctrl+C. `npm run test:integration` starts a separate local Worker with fresh state and default writes disabled; it requires no account. Later labs must extend the test runner to prepare student-owned migrations and a second writes-enabled local fixture. Keep its config local-only.

## 2. D1 resource (student action, not needed for the initial local shell)

Only if approved and not already created:

```bash
npx wrangler login
npx wrangler whoami
npx wrangler d1 create bookstore-db-STUDENT
```

Replace the name and UUID in `wrangler.jsonc` with actual student values, keep binding `DB`, and change the Worker name to a unique lowercase value. The config is JSON-compatible (avoid comments because the starter test runner parses it as JSON). Run `npm run generate-types` again. Never share account tokens or use another student's database. `npm run db:local` and `npm run seed:local` are for Lab 1 onward, after approval of migrations and seed SQL.

## 3. Spec Kit and one OpenClaw main agent

Candidate course pin: **Spec Kit v1.4.4** (published official release; installation/init not executed here). Instructor verifies it before use. See [official release](https://github.com/github/spec-kit/releases/tag/v1.4.4) and [generic integration](https://github.github.com/spec-kit/integrations/generic.html).

```bash
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@v1.4.4
specify version
specify check
specify init --help
# Only if the installed help confirms these flags, and only in the selected repo:
specify init --here --integration generic --integration-options="--commands-dir .agents/skills"
```

Review the generated files and Git diff. If the pinned CLI requires another flag (including `--skills` as documented for that version) use the instructor-verified command; never blindly force overwrites. `.specify` and `.agents/skills` are intentionally generated by the actual CLI, not fabricated in the ZIP. The course skill files in `skills/` are separate. If the CLI writes plain command files, read them explicitly via `bookstore-sdd`. Use `openclaw skills list`; do not assume project files are auto-discovered. Merge the registry example in `docs/main-agent-registry.md` into the existing main workspace AGENTS.md. Do not create a bookstore agent or bot. See `docs/telegram-prompts.md`.

## 4. Obsidian and proposal

Open this repository's `wiki/` as a vault. Read `wiki/WIKI-RULES.md`; never use the main agent's private memory as project evidence. Fill `docs/proposal.md` and record actual versions, shell output, screenshots and selected path in `evidence/setup/`. Sanitize before committing. Check `git status` and commit the untouched baseline separately; create a private/course-approved GitHub repo and set its actual remote.

## 5. Session roadmap

| Date | Lab | Implementation target | Review due |
|---|---|---|---|
| Nov 24 (before class) | 0 | Environment, main agent, Wiki, proposal | Nov 24 |
| Nov 24 | 1 | Six-table ERD/3NF, approved migration, SQL catalog/search, React, CHG-001 | Dec 1 |
| Dec 1 | 2 | FTS5, atomic purchase, stock, idempotency, outbox, 20 trials and negative control | Dec 3 |
| Dec 3 | 3 | Queue inbox/projection, cron drain, Vectorize, grounded RAG, extension | Dec 8 |
| Dec 8 | 4 | Regression, search evaluation, PR/CI, read-only deploy, wiki lint | Dec 10 |
| Dec 10 | 5 | Defense, reflection, final tag | Dec 10 |

Use `docs/lab-checkpoints.md` and `specs/README.md`. The course plan is the assessment authority; approved student specs are the behavior authority. The initial migration directory has no SQL schema; `sql/books.sample.json` is synthetic seed input and `sql/seed.sql` is only a placeholder. No completed SQL queries, purchase, FTS, Queue consumer, RAG or extension implementation is provided. DO is optional; D1 constraints and concurrency evidence are mandatory.

## 6. Important scripts

| Command | Purpose |
|---|---|
| `npm run generate-types` | Generate Worker binding declarations |
| `npm run typecheck` | Check Worker, browser, and test TypeScript separately |
| `npm run build` | Compile TSX into public/assets/app.js |
| `npm run dev` | Build, watch TSX changes and run local Worker |
| `npm run test:unit` / `test:ui` | Node unit tests / jsdom React tests |
| `npm run test:integration` | Fresh local D1 HTTP integration test |
| `npm run test` | All baseline local tests |
| `npm run db:local` / `seed:local` | Apply student migrations and seed locally |

## 7. Remote resource safety (Lab 3/4 only)

See `docs/advanced-bindings.md` for configuration guidance. Add resources only after approval. Separate dev/demo Vectorize indexes and isolated Queue/D1 environments. AI requests require a cost guard; no public inference endpoint without rate limit or Access. All mutating routes are guarded by `WRITES_ENABLED`, default false. The deployed demo is read-only. Do not publish request keys or use real personal data. The starter has no deployment script or auto-CD. Students run approved remote operations themselves. Use Time Travel backup strategy after FTS5 as specified in the course plan.

## 8. Release evidence

Do not tag `core-a` or `final` until actual required tests are run. Complete the documentation templates and link exact commit and sanitized output. The starter tests only check environment and guard contracts; they cannot prove the final ACs. See `docs/instructor-preflight.md` for actual limitations of this archive.
