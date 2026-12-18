# Stage 1: Base
# Switching to slim (Debian) to ensure GLIBC compatibility for Temporal Native Modules
FROM node:24-slim AS base
# Install pnpm and necessary build tools
RUN npm install -g pnpm@9.0.0
WORKDIR /app

# Stage 2: Dependencies
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/
COPY apps/workflows/package.json ./apps/workflows/
COPY packages/cli/package.json ./packages/cli/
COPY packages/messaging/package.json ./packages/messaging/
COPY packages/sdk/package.json ./packages/sdk/
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
RUN pnpm install --frozen-lockfile --filter=@flowforge/workflows...

# Stage 3: Builder
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/workflows/node_modules ./apps/workflows/node_modules
COPY . .

# Build the worker
WORKDIR /app/apps/workflows
RUN pnpm build
RUN pnpm --filter=@flowforge/workflows --prod deploy /prod/workflows
RUN cp -r /app/apps/workflows/dist /prod/workflows/dist

# Stage 4: Runner
FROM node:24-slim AS runner
WORKDIR /app/apps/workflows
ENV NODE_ENV=production

# Install ca-certificates and openssl for Temporal TLS (Debian uses apt-get)
RUN apt-get update && apt-get install -y ca-certificates openssl && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 workflow-user
COPY --from=builder --chown=workflow-user:nodejs /prod/workflows ./
USER workflow-user

CMD ["node", "dist/worker.js"]
