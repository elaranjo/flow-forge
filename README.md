# FlowForge

FlowForge is a TypeScript monorepo combining a React Flow visual workflow builder (`apps/web`), a multi-tenant operational CRM backend (`apps/api`), workflow SDK/CLI (`packages/sdk`, `packages/cli`), and shared UI/messaging packages (`packages/ui`, `packages/messaging`, `packages/types`).

## Architecture & Planned Core (`packages/durable-engine`)

The next phase replaces the external workflow runner with a **graph-native durable workflow runtime** built directly inside the monorepo on **embedded SQLite (WAL mode) + an append-only event log**, using FlowForge's React Flow canvas and synthetic CRM scenarios as the live debugger and test harness:

- **Graph-Native Durable Execution:** React Flow DSL graphs execute directly on an embedded SQLite WAL event log with virtual-clock timers, exponential-backoff retries, atomic step leases, and idempotent side effects (no Docker required).
- **Live Migration of In-Flight Runs:** Structural graph diffing between workflow versions, static cutover/replay-point analysis, and safe pinning or migration of thousands of concurrent in-flight runs.
- **Deterministic Simulator & Visual Replay:** Seeded deterministic simulation testing exploring worker crashes, timer races, and interleavings, shrinking invariant failures to minimal schedules replayed step-by-step on the React Flow canvas.

## Workspace Layout

- **`apps/api`**: NestJS + tRPC backend with Prisma ORM, visual workflow DSL validator/executor, sales sequences, custom fields, webhooks, plugins, RBAC, and audit logs.
- **`apps/web`**: Next.js App Router frontend with the React Flow visual workflow builder (`workflows/builder`), execution views, CRM entities, and omnichannel inbox.
- **`apps/workflows`**: Legacy workflow definitions being replaced by the embedded durable engine.
- **`packages/sdk`**, **`packages/cli`**, **`packages/messaging`**, **`packages/ui`**, **`packages/types`**: Shared tooling, expression evaluation, brokers, and UI components.

## Local Setup

```bash
pnpm install
cp .env.example .env
cp apps/api/.env.example apps/api/.env
pnpm db:generate
```

## License

MIT License — see [LICENSE](./LICENSE).
