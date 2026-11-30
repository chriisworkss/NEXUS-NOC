# Network topology

The campus uses redundant WAN routers, a firewall, a dual core, paired access switches and single-homed endpoints. Sites connect to both WAN links from headquarters. The data center and remote office reuse the enterprise blueprint with their own scoped allocations. The WAN view displays all facilities. Site, grid and ring views project the same links and device identifiers. Dragged node coordinates and circuit edits are saved locally.

Ports are unique circuit endpoints. Matching access VLANs, compatible native VLAN/trunk settings or a pair of routed ports can pass the link check. Individual tagged frames and per-VLAN spanning trees are outside the simulation. Link color and dash styles reflect healthy, degraded and disconnected circuits. Node labels expose textual health.

Topology JSON contains link records and node coordinates. Imports validate device and port references and reject reused ports. Use a complete backup to bring the matching inventory to another origin.
