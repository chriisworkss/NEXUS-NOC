# Future monitoring collector

Deploy a Go or Python collector inside each monitored private network with outbound authenticated HTTPS to ingestion. Register the collector to one organization and an explicit site scope. Use short-lived credentials or mTLS, rotate and revoke identities, and report periodic health with queue depth, clock skew and capability information. Keep device management interfaces private.

The scheduler supplies allowlisted targets and protocol profiles, including intervals, concurrency and byte limits. Discovery is an optional, operator-approved inventory workflow scoped to a defined management segment and allowed device set. Jobs use bounded timeouts, retry with jitter, and report unreachable, denied, timed out or stale separately. Workers normalize timestamps, target identity, units and counter quality. Store a bounded local spool with stable batch IDs and backpressure. Reduce sample rate or drop low-priority samples with a gap record before exhausting disk.

| Signal | Collector responsibility |
| --- | --- |
| ICMP | Check configured hosts using OS-supported echo facilities or approved socket privileges. |
| SNMPv3 | Poll allowlisted MIB objects as a manager and receive authorized notifications on private listeners. |
| TCP and HTTP(S) | Connect to approved management/service targets, enforce timeouts and validate TLS and expected responses. |
| Syslog | Receive or forward messages from authorized devices, using encrypted transport where supported. |
| NetFlow/IPFIX | Receive authorized flow exports, manage per-exporter templates and aggregate normalized metadata. |
| SSH | Collect read-only snapshots through a restricted identity, with host key verification and explicit command controls. |
| Agent metrics | Receive authenticated system metrics from managed agents with scoped enrollment. |

Static Pages JavaScript has no raw ICMP/SNMP sockets or Syslog listener. A browser HTTPS health check also faces browser origin and private-network restrictions. The monitoring design delegates these operations to approved infrastructure.

SNMP agents expose MIB objects identified by OIDs. Poll interface state and high-capacity counters and treat traps as asynchronous hints. Compute rates from counter deltas divided by elapsed time, using uptime and discontinuity markers to detect restarts. Handle wrap only when width and expected maximum rate make it plausible. Prefer SNMPv3 authenticated and encrypted operation. Keep secrets in an approved vault and deliver only scoped references to authorized collectors. [SNMPv3 USM](https://www.rfc-editor.org/info/rfc3414) · [Interfaces Group MIB](https://www.rfc-editor.org/info/rfc2863)

Parse Syslog into timestamp, source, facility, severity, event and structured details. Preserve the received timestamp and original message under scoped retention, normalize severity for correlation, rate-limit by sender and mark malformed records. [Syslog](https://www.rfc-editor.org/info/rfc5424) · [Syslog over TLS](https://www.rfc-editor.org/info/rfc5425) · [IPFIX](https://www.rfc-editor.org/info/rfc7011)
