# Lab 2/3 binding worksheet — not enabled in starter

DO is optional. It can coordinate per book but D1 must still enforce atomicity and nonnegative stock. Add an approved Durable Object class, binding and migration tag after checking the installed Wrangler syntax. Do not put authoritative stock in DO.

Lab 3, with student approval only: create a unique Queue and two Vectorize indexes (development and demo, each paired with its own D1 data). Verify that the selected embedding model actually emits 384 dimensions before using the example:

```bash
npx wrangler queues create bookstore-2024077-order-events
npx wrangler vectorize create bookstore-2024077-books-dev --dimensions=384 --metric=cosine
npx wrangler vectorize create bookstore-2024077-books-demo --dimensions=384 --metric=cosine
```

Merge the approved equivalents into the JSON-compatible Wrangler config, not a replacement for the starter config:

```json
{"queues":{"producers":[{"binding":"ORDER_QUEUE","queue":"bookstore-2024077-order-events"}],"consumers":[{"queue":"bookstore-2024077-order-events"}]},"ai":{"binding":"AI","remote":true},"vectorize":[{"binding":"VECTORIZE","index_name":"bookstore-2024077-books-dev","remote":true}],"triggers":{"crons":["*/5 * * * *"]}}
```

This is a proposed configuration fragment, not a verified remote setup. Use a separately reviewed demo config with the demo index. Implement queue() and scheduled() handlers first. Consumer writes use transactional inbox deduplication and `sales_daily`, not exactly-once delivery claims. Ensure read-only demo cannot drain unpublished events or mutate data unintentionally; isolate approved Queue testing from local-only D1. Verify installed Wrangler syntax and guard AI usage before remote exposure (rate limit or Access; 429 on exceeded limits). Local tests use fake AI/vector adapters and isolated local Queue/D1. Re-run generate-types and typecheck after changes.
