# Review log

| Review | Date | What was demonstrated | Instructor question / feedback | Follow-up |
|---|---|---|---|---|
| Local self-review before submission | 2026-12-15 | Local Worker on `127.0.0.1:8790`: catalog, FTS search, purchase (order #1, $39.00, stock 5→4), pending → processed, idempotency replay/conflict, sold-out 409, extension panel, semantic 503 state. Evidence: `evidence/browser/*.jpeg`, `evidence/api/lab3-local-checks.txt` | Not recorded — no instructor session has happened in this copy yet | Depends on the deployed checks below; see `docs/lab-checkpoints.md` |
| Deployed read-only smoke | 2026-12-15 | Deployed Worker `https://online-bookstore-2024077.2024077-f08.workers.dev` (version `9b4183b8…`): health 200, 6 books stock `5/3/8/7/4/0`, `POST /api/orders` 403 `WRITES_DISABLED`, three static 200; semantic `200 {"books":[]}` and recommendation no-match on the empty demo index; 12-call burst 11 × 200 then `429 RATE_LIMITED`; Time Travel bookmark recorded. Evidence: `evidence/deployments/` | Not recorded — no instructor session has happened on this deployment yet | Ranked real AI answers, CHG-003 generation check, forced remote retry and deployed cron drain remain **Not run** (read-only deployment, no write window opened) |

No feedback from a previous instructor session is imported here. When a review happens,
paste the actual question and answer into this table instead of describing it from memory.
