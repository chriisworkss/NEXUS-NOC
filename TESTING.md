# Testing

Run from the repository root with dependencies installed.

| Command | Coverage |
| --- | --- |
| npm run validate | Seed counts, referential integrity, network connectivity and training content targets |
| npm run check | TypeScript |
| npm run lint | ESLint |
| npm test | CIDR arithmetic, deduplication, loss and recovery, redundancy, maintenance, VLAN changes, backup and CSV |
| npm run build | Production static assets |
| npm run test:browser | Inventory, fault workflow, persistence, reporting, training, direct routes and responsive layouts |

Build before running Playwright. Windows uses installed Microsoft Edge by default. On other platforms install Chromium with `npx playwright install chromium`. Set `NEXUS_BASE_URL` to exercise a deployed origin and `NEXUS_PLAYWRIGHT_CHANNEL` to select an installed browser channel. Each test uses an isolated browser context. See [Progress](PROGRESS.md) for executed results.
