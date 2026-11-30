# NEXUS NOC

**Monitor. Diagnose. Resolve.**

**NEXUS NOC is currently a frontend-only network operations center simulation. Monitoring data, network traffic, diagnostic results, devices, alerts, and incidents are synthetic. Real monitoring requires future backend and collector integration.**

![NEXUS NOC monitoring dashboard](docs/screenshots/overview.png)

NEXUS NOC is an enterprise monitoring and incident-response portfolio project with six fictional sites, an interactive topology, an isolated training environment, and an operator wallboard.

## Run locally

Requires Node 22.13 or newer and npm.

```sh
npm ci
npm run dev
```

Open the loopback URL printed by Vite. The simulator starts paused. Use the simulation controls in the top bar to start, pause, step or set speed.

## Demonstration workflows

1. In **Network Simulator**, choose **Access switch failure**. Find the incident and verify the affected HQ endpoints in inventory and topology. In **Network Diagnostics**, ping `hq-desk-01` from `HQ-isp-01`. Recover the fault and verify the alert duration and incident monitoring state.
2. Inject **Lost primary WAN router**. Trace to `sfb-desk-01` to see the surviving branch route.
3. In **VLAN Management**, propose an incompatible access assignment. Compare and approve it in **Configuration Management**, then roll it back and verify restored connectivity.
4. Open **Troubleshooting Labs** or **NOC Shift**. Practice in an isolated simulation with a persisted best score.
5. Export a report, view the large-screen wallboard, or create a browser backup in **Settings**.

## Architecture

```mermaid
flowchart LR
  U["React routes and operator workflows"] --> S["Zustand state"]
  S --> E["Deterministic simulation and validation"]
  E --> G["Devices, ports, links and reachability"]
  E --> M["Telemetry, alerts, incidents and events"]
  S --> R["Versioned repository"]
  R --> I["Dexie / IndexedDB"]
  S --> P["Lightweight LocalStorage preferences"]
```

React, TypeScript, Vite, Tailwind, React Router, Zustand, Dexie, React Flow, Recharts, Lucide, Motion, React Hook Form and Zod. Mermaid diagrams are included in the documentation. Unit and integration tests use Vitest. Production-build browser tests use Playwright.

## Verification and operations

Run `npm run validate`, `npm run check`, `npm run lint`, `npm test`, `npm run build` and `npm run test:browser`. See [Testing](TESTING.md), [Deployment](DEPLOYMENT.md), and [Backup and restore](BACKUP_AND_RESTORE.md).

See [Architecture](ARCHITECTURE.md), [Simulation engine](SIMULATION_ENGINE.md), [Topology](NETWORK_TOPOLOGY.md), [Content inventory](CONTENT_INVENTORY.md), [Known limitations](KNOWN_LIMITATIONS.md), [Roadmap](ROADMAP.md) and [Progress](PROGRESS.md).

The future design covers [backend integration](BACKEND_INTEGRATION.md), [database schema](DATABASE_SCHEMA.md), [API contracts](API_CONTRACTS.md), [monitoring collectors](MONITORING_AGENT.md), and [production security](SECURITY.md).

[Interactive topology](docs/screenshots/topology.png) · [Incident response](docs/screenshots/incident-response.png) · [Light theme](docs/screenshots/light-mode.png) · [Mobile](docs/screenshots/mobile.png)
