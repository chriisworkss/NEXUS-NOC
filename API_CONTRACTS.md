# Future API contracts

Proposed JSON routes under `/v1`. Every response uses stable identifiers, UTC timestamps, an API version and a request ID. Organization scope comes from the authenticated session or collector registration. Cursor pagination uses a stable time and ID ordering.

| Endpoint | Contract |
| --- | --- |
| GET /devices | Filter by site, state and search. Return an authorized cursor page. |
| GET /topologies/:id | Return versioned node positions, circuit references and current state. |
| GET /metrics | Require a bounded UTC range, target and metric. Choose raw or aggregate resolution by window. |
| POST /alerts/:id/transitions | Validate transition, expected revision and notes. Write an audit row. |
| POST /incidents/:id/comments | Append a comment under a user identity and request idempotency key. |
| POST /collectors/:id/heartbeat | Validate collector identity, clock, backlog and version. |
| GET /collectors/:id/jobs | Return leased site-specific jobs and scoped credential references. |
| POST /ingest/batches | Enforce schema, maximum batch size, target authorization and idempotency. |
| GET /reports/:id | Return authorized snapshot and provenance. |

Ingestion payloads contain a batch ID, collector ID, timestamp and normalized records with source target, sample time, metric key, value, unit and quality. A duplicate batch returns the previously committed acknowledgement. Reject malformed or unauthorized items according to published atomic batch semantics. Use rate limits and retryable responses with backoff guidance. Subscribe to projections with sequence cursors so reconnecting users can fetch missed changes.
