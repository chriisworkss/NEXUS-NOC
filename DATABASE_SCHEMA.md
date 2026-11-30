# Proposed PostgreSQL schema

See the unexecuted draft in [future-backend](future-backend/README.md). Every organization-owned entity uses a composite key containing the tenant ID. Composite foreign keys prevent cross-tenant links even if an application condition is omitted. Times use `timestamptz`, prefixes use `cidr`, and host addresses use `inet`. Enforce unique address and VLAN numbers inside the intended routing domain. Store only credential references.

| Domain | Relations and indexes |
| --- | --- |
| Identity | organizations, users, organization_members, roles, permissions, role_permissions, user_preferences |
| Network | sites, device_types, devices, device_interfaces, network_links, topologies, topology_nodes, topology_edges |
| Addressing | subnets, ip_assignments, vlans, vlan_interfaces |
| Collection | monitoring_collectors, monitoring_profiles, monitoring_jobs, ingestion_batches |
| Telemetry | metric_definitions, metric_samples, metric_aggregates, availability_events |
| Response | alert_rules, alerts, alert_events, incidents, incident_alerts, incident_comments, incident_timeline |
| Operations | event_logs, configuration_snapshots, maintenance_windows, maintenance_devices, notification_channels, notification_history, audit_logs, report_definitions |

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : scopes
  USERS ||--o{ ORGANIZATION_MEMBERS : joins
  ORGANIZATIONS ||--o{ SITES : owns
  SITES ||--o{ DEVICES : contains
  DEVICES ||--o{ DEVICE_INTERFACES : exposes
  DEVICE_INTERFACES ||--o{ NETWORK_LINKS : terminates
  SITES ||--o{ MONITORING_COLLECTORS : hosts
  MONITORING_COLLECTORS ||--o{ MONITORING_JOBS : leases
  DEVICES ||--o{ METRIC_SAMPLES : produces
  DEVICES ||--o{ ALERTS : affects
  ALERTS ||--o{ INCIDENT_ALERTS : correlates
  INCIDENTS ||--o{ INCIDENT_ALERTS : groups
```

Partition raw samples by time. Provision forward partitions before ingest, and remove aged partitions after rolling them into hourly aggregates. Suggested pilot defaults are 30 days raw, one year hourly, and a separately governed audit retention policy. Index tenant/device/metric/time for graph queries and tenant/state/time for queues. Consider dedicated time-series storage when ingest rates, retention costs or query workloads exceed the tested PostgreSQL budget.

Batch receipt and accepted sample writes share a transaction guarded by unique organization, collector and batch IDs. Retrying a batch returns the existing receipt. An alert transition, correlated incident and outbox record should also be committed atomically. Audit state changes with immutable actor and request IDs.

Use deny-by-default row-level security. Membership and permission checks must be backed by validated identity, never a client-supplied tenant identifier alone. Test cross-tenant reads, writes, foreign keys and Realtime subscriptions before deployment.
