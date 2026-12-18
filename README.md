# FlowForge

FlowForge is a multi-tenant workflow automation engine and operational CRM built as a TypeScript monorepo with Turborepo, NestJS + tRPC, Prisma (PostgreSQL), Redis/BullMQ, and Next.js + React Flow.

## Architecture

### Applications (`apps/`)
- **`apps/api`**: NestJS + tRPC backend with Prisma ORM (PostgreSQL), Redis/BullMQ queues, transactional outbox (`temporal-outbox`), visual workflow DSL validator/executor, sales sequences scheduler, webhooks, plugin registry, custom fields, RBAC, audit logging, and privacy/LGPD workflows.
- **`apps/web`**: Next.js App Router frontend featuring the React Flow visual workflow builder (`workflows/builder`), execution views, CRM entities (leads, contacts, companies, deals, pipelines), sales sequences, and omnichannel inbox.
- **`apps/workflows`**: Durable workflow definitions (including dynamic DSL graph execution and sales sequences) and worker runtime.

### Shared Packages (`packages/`)
- **`@flowforge/sdk`**: Workflow authoring helpers and safe condition expression evaluation.
- **`@flowforge/cli`**: Command-line tooling for workflow creation and management.
- **`@flowforge/messaging`**: Redis and in-memory message/pub-sub broker abstractions.
- **`@flowforge/ui`**: Shared React UI component library.
- **`@flowforge/types`**: Shared TypeScript types and enums.

## Tech Stack
- **Runtime**: Node.js 20+ / 22+, TypeScript (strict mode), pnpm 9 workspaces, Turborepo
- **Backend**: NestJS 11, tRPC 11, Prisma 7, PostgreSQL, Redis, BullMQ
- **Frontend**: Next.js 16, React 19, Tailwind CSS 4, `@xyflow/react` (React Flow), TanStack Query, Monaco Editor
- **Testing**: Jest (`ts-jest`), Playwright

## Local Development

```bash
# Install dependencies
pnpm install

# Configure environment files
cp .env.example .env
cp apps/api/.env.example apps/api/.env

# Generate Prisma client and apply migrations (requires local PostgreSQL & Redis)
pnpm db:generate
pnpm --filter @flowforge/api exec prisma migrate deploy

# Start apps in development mode
pnpm dev
```

### Default Ports
- **API**: `http://localhost:3006`
- **Web**: `http://localhost:3007`

## Quality & Testing

```bash
pnpm --filter @flowforge/api exec prisma validate
pnpm lint
pnpm typecheck
pnpm test
```

## License

MIT License — see [LICENSE](./LICENSE).
