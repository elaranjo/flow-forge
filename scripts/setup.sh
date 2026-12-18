#!/usr/bin/env bash
set -euo pipefail

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required. Install pnpm first." >&2
  exit 1
fi

pnpm install

if [ ! -f .env ]; then
  cp .env.example .env
fi

if [ ! -f apps/api/.env ]; then
  cp apps/api/.env.example apps/api/.env
fi

docker compose -f infra/docker-compose.yml up -d

pnpm --filter @flowforge/api db:migrate

pnpm --filter @flowforge/api db:seed

echo "Ciberforge ready ✅"
