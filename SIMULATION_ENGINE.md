# Simulation engine

The epoch is fixed. A seed, ordered actions and tick number reproduce metric variation; wall-clock time controls scheduling only. Each step advances one simulated minute. The scheduler generates a repeatable CPU or congestion event every thirteen ticks when random events are enabled.

Graph vertices are devices. Each circuit connects two unique ports. Administrative shutdown, power faults, flapping, circuit outages and incompatible port configuration alter circuit state. The monitoring origin is the headquarters gateway. Breadth-first traversal finds a valid path while preventing endpoints from carrying transit. Paths can use redundant circuits. The routing fault stops traversal at the affected device. Off-subnet diagnostics validate both configured gateways. DNS and DHCP are separate synthetic service conditions.

The engine records the onset of each condition, applies poll persistence to threshold alerts, tracks one unresolved signal per target and category, and automatically raises an incident for unplanned major or critical alerts. Downstream reachability remains observable while offline alerts are generated for powered-off devices. Recovery records alert duration and moves open incidents to Monitoring for operator verification.

Availability is successful device samples divided by known eligible samples. Reachable degraded states count as available. Offline and unreachable states count as down. Maintenance and unknown samples are excluded and counted separately. Missing samples do not add either uptime or downtime. A device-minute here is one sample bucket. SLA is checked against a 99.9% demonstration target. Incident detection time is measured from first observed signal to incident open; acknowledgement and resolution are measured from open to their respective recorded transitions. Missing endpoints are omitted from means.

Production threshold values depend on device capacity, service requirements and network conditions.
