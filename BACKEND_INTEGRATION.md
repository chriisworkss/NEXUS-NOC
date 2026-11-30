# Future backend integration

This design is for a later release. The current build uses a simulation and browser storage.

```mermaid
flowchart LR
  B[React frontend] --> A[Authenticated application API]
  B --> R[Supabase Realtime projections]
  A --> P[PostgreSQL and RLS]
  P --> R
  C[On-site collectors] --> I[Authenticated ingestion]
  I --> Q[Durable processing queue]
  Q --> W[Normalization and alert workers]
  W --> P
  W --> N[Notification outbox]
```

Supabase Auth issues user sessions. The API verifies membership and applies organization scopes to every query and mutation. Browser subscriptions are limited to authorized projections such as site status and alert transitions. High-frequency telemetry stays in paginated queries and precomputed aggregates. Collector credentials are independent of user sessions.

Use a scheduler to assign work to registered site collectors and a queue with partitions by organization, device and metric stream. Combine threshold persistence with distinct trigger/clear thresholds. Deduplicate by rule, target and active condition, correlate dependency symptoms, attach maintenance context, and recover when the clear predicate persists. Alert transitions and incident creation can share a transaction with an outbox record. A consumer dispatches notifications using retryable idempotency keys.

Future notification adapters may support email, Teams and Discord. Service desk and asset integrations should map stable external identifiers and reconcile asynchronously. Grafana, Prometheus and existing monitoring systems should receive explicitly selected metrics or consume authorized projections. No third-party service is activated by these documents.
