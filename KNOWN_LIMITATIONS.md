# Known limitations

- The simulation abstracts routing and VLANs into link and graph rules. It models connectivity, availability and operator workflows. Full per-VLAN forwarding, dynamic routing, firewall policy, DHCP allocation and realistic packet timing remain future work.
- The traffic range selector uses retained samples only. Long ranges may show the same bounded dataset. The current minute can be replaced by a mutation, so availability is sample-based and sub-minute transitions are visible primarily in the event trail.
- Demonstration roles currently apply a read-only write gate plus role selection. Fine-grained role-specific navigation and authorization require further implementation.
- Sites share a reusable topology blueprint. Saved positions persist, but named independent layout versions and image export are outstanding.
- Inventory CSV import appends new records and rejects duplicates. Native DHCP lease transactions and address reassignment history are outstanding.
- Security events are seeded and can open a linked investigation. Dedicated remediation tracking, custom event generation and a vulnerability inventory remain outstanding.
- Incidents use one primary affected target and free-text notes. Formal escalation policies, affected-service mapping and dedicated post-incident-review records remain outstanding.
- Training scores reward representative activity. Labs use common controls and a constrained set of faults, so their scoring does not assess general networking competence.
- The snapshot repository is single-writer in each tab. Concurrent editable tabs can overwrite each other's changes. A browser storage failure may leave newer changes in memory only.
- The backend files are future design drafts. Production persistence, authentication, collectors, privilege and isolation checks are unimplemented.
