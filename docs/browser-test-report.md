# Browser test report

Executed 2026-12-15 against the **local** Worker only. No deployed URL is involved.

## Environment

- Start: `node node_modules/wrangler/bin/wrangler.js dev --port 8790 --local`
- Browser: the in-app Chromium 152 of the OpenCode desktop app (no separate
  profile; the port 8790 was chosen so it does not collide with the sample
  project's 8789 notes).
- Database state before the session: fresh `.wrangler/state`, `npm run db:local`
  (4 migrations) and `npm run seed:local`. Stock was `1→5, 2→3, 3→8, 4→7, 5→4, 6→0`.
- `.dev.vars`: `WRITES_ENABLED=true` (gitignored, local only).
- Worker log for the whole session: `evidence/browser/dev-server-8790.log`.

## Steps and what was actually observed

| # | Action | Observed | Screenshot / file |
|---|---|---|---|
| 1 | Open `/` | "Worker and D1 connected (SELECT 1).", 6 books, prices from D1, book 6 shows `Sold out` | `catalog-full.jpeg` |
| 2 | Search `database`, mode `Full-text (FTS5)`, Search | 2 results, "2 books found", mode shown as FTS5 | `search-fts-full.jpeg` |
| 3 | `Show all books`, `View details` on Database Systems | Detail panel: `$39.00`, `In stock: 5`, purchase form, demo customer #1 | `book-detail-full.jpeg` |
| 4 | Click `Purchase`, qty 1 | Order `#1`, book `#1`, qty `1`, unit `$39.00`, total `$39.00`; inventory refreshed to `In stock: 4`; `Processing status: pending` | `order-pending.jpeg` |
| 5 | Click `Refresh status` | `Processing status: processed` | `order-processed.jpeg` |
| 6 | Replay the same `requestKey` with the same payload (curl) | `200`, identical receipt, still one order | `evidence/api/lab3-local-checks.txt` |
| 7 | Same `requestKey`, `qty=2` (curl) | `409 IDEMPOTENCY_CONFLICT` | same file |
| 8 | `GET /api/orders/1/status` with the right, a wrong, and no key | `200 {"status":"processed"}`; `404 ORDER_NOT_FOUND` twice | same file |
| 9 | `GET /api/orders/9999/status` with a valid key | `404 ORDER_NOT_FOUND` | same file |
| 10 | Add `Advanced SQL` (stock 0) to the cart view and click `Purchase` | Red alert `Only 0 copies available.`; no order created (`orders = 1`) | `sold-out-error.jpeg` |
| 11 | Semantic search `beginner relational database` | "Semantic search is unavailable. Try again later." (`503 DEPENDENCY_UNAVAILABLE`) | `semantic-503.jpeg` |
| 12 | University textbooks, course DB301, checkbox off/on | 2 `Required` cards; with `Show all textbooks` a third `Optional` card, sold out | `course-db301-required.jpeg`, `course-db301-all.jpeg` |
| 13 | Course `EMPTY` | `No textbooks are linked to this course.` | `course-empty.jpeg` |
| 14 | Open `/api/books/1` in a tab | `{"id":1,…,"priceCents":3900,"stock":4}` | `api-book-1-stock.jpeg` |

## Network payloads

`evidence/browser/network-local.txt` contains the captured request and response
bodies of the real session:

- `POST /api/orders` → `201` with request body
  `{"customerId":1,"bookId":1,"qty":1,"requestKey":"cc6530b3-f7c9-43ac-bce8-bb57c1d9c693"}`.
- The same key is the `orders.request_key` row in
  `evidence/browser/lab3-browser-db.txt`, and the `x-request-key` header of the
  status request.
- `GET /api/orders/1/status` → `200 {"status":"pending"}` and later
  `200 {"status":"processed"}`.
- `GET /api/books/1` → `200 … "stock":4`.

## Database proof after the journey

`evidence/browser/lab3-browser-db.txt` (one `wrangler d1 execute --local --json`):

- `books`: stock `4` for book 1 (was 5), book 6 still `0`.
- `orders`: exactly one row, `request_key = cc6530b3-…`.
- `order_items`: `(1, 1, 1, 3900)`.
- `order_events`: `order.created`, `published_at` and `processed_at` both set.
- `processed_events`: `event_id 1`.
- `sales_daily`: `2026-12-15 / book 1 / qty_sold 1`.

The Worker log confirms the queue step independently:
`QUEUE bookstore-2024077-order-events 1/1 (47ms)`.

## Not run

- Browser-level checks on the deployed URL: real AI cards rendered in the browser with real
  D1 stock. **Not run** — the deployed AI routes were exercised at the HTTP/API level
  (`evidence/deployments/remote-ai-real.txt`: real semantic scores on the populated
  index, real recommendation answer, 16/16 D1 hydration matches), but no deployed browser
  session was captured for those cards. The browser journey above is local only.
- Recommendation cards with a real model: locally the endpoint answers
  `503 DEPENDENCY_UNAVAILABLE`, which is the error state captured (`semantic-503.jpeg`);
  the deployed API returned a real generated answer + D1-hydrated book 1 on the populated
  demo index (`remote-ai-real.txt`), while browser rendering of that real answer remains
  **Not run**.
- Mobile viewport, slow network and screen-reader checks: **Not run**.
- The "uncertain outcome → retry reuses the key" branch of `PurchaseForm`:
  **Not run** — it needs a network failure between browser and Worker, which this
  local session did not produce. The key-reuse logic itself is covered by
  `tests/ui/purchase.test.tsx`.
