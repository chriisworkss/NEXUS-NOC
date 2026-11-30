# Architecture

Routes read from a single Zustand simulation snapshot. UI submits explicit domain changes. Engine functions in `src/simulation.ts` recompute the network view, write current device and interface samples, process deduplicated conditions, and update incident timelines. Views and reports use selectors over those same records. IP address arithmetic lives in `src/ip.ts`, domain workflows in `src/actions.ts`, and the versioned Zod format in `src/domain.ts`.

`SimulationRepository` provides a persistence boundary. The Dexie implementation uses a transactional write for the active structured snapshot. The store queues the most recent immutable snapshot and serializes writes. Theme, role, site, sidebar state and speed live in LocalStorage through the preference adapter. Lab sandboxes do not enter the repository. Training completion scores do.

Device samples are minute buckets and mutations in a minute replace its current sample. Configurable retention bounds history by simulation time. Event rows have a configurable cap, charts downsample to roughly 160 points, and tables paginate. Vite splits feature routes and React Flow into browser modules.

```mermaid
sequenceDiagram
    actor Operator
    participant UI
    participant Engine
    participant Repository
    Operator->>UI: Inject switch fault
    UI->>Engine: Update fault and reconcile
    Engine-->>UI: Graph, metrics, alert, incident and event
    UI->>Repository: Save latest snapshot
    Repository-->>UI: IndexedDB transaction succeeds
```
