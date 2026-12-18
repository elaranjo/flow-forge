# syntax=docker/dockerfile:1.4

# Stage 1: Base
FROM node:24-slim AS base
# Install pnpm and necessary build tools (openssl/ca-certificates for Prisma/Temporal)
RUN apt-get update && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@9.0.0
WORKDIR /app

# Stage 2: Dependencies
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json ./apps/api/
COPY packages/cli/package.json ./packages/cli/
COPY packages/messaging/package.json ./packages/messaging/
COPY packages/sdk/package.json ./packages/sdk/
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
RUN --mount=type=cache,id=flowforge-pnpm-store,target=/root/.local/share/pnpm/store,sharing=locked \
  pnpm install --frozen-lockfile --filter=@flowforge/api...

# Stage 3: Builder
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY . .

# Generate Prisma Client
WORKDIR /app/apps/api
ENV DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"
RUN pnpm prisma generate

# Build the application
WORKDIR /app
RUN NODE_OPTIONS="--max-old-space-size=4096" pnpm --filter=@flowforge/api... build

# Deploy the pruned package
RUN --mount=type=cache,id=flowforge-pnpm-store,target=/root/.local/share/pnpm/store,sharing=locked \
  pnpm --filter=@flowforge/api --prod deploy /prod/api

# Copy built artifacts (dist and prisma) to the deployed location
RUN cp -r /app/apps/api/dist /prod/api/dist && \
  cp -r /app/apps/api/prisma /prod/api/prisma && \
  cp /app/apps/api/prisma.config.mts /prod/api/prisma.config.mts

# Generate Prisma Client for production (in the deployed directory)
WORKDIR /prod/api
ENV DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"
RUN pnpm exec prisma generate --schema prisma/schema.prisma

# Stage 4: Runner
FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001

# Install runtime dependencies for Prisma/Temporal (OpenSSL is critical)
RUN apt-get update && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@9.0.0

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs
RUN mkdir -p /app/logs && chown nestjs:nodejs /app /app/logs

# Copy the isolated package with ownership set during extraction.
COPY --from=builder --chown=nestjs:nodejs /prod/api ./
USER nestjs

EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:' + (process.env.PORT || 3001) + '/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

CMD ["node", "dist/main.js"]
