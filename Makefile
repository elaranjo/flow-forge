dev:
	turbo run dev --parallel

db.up:
	docker compose -f infra/docker-compose.yml up -d

db.down:
	docker compose -f infra/docker-compose.yml down

db.migrate:
	pnpm --filter @flowforge/api exec prisma migrate dev

db.seed:
	cd apps/api && pnpm prisma db seed

db.reset:
	docker compose -f infra/docker-compose.yml up -d
	cd apps/api && pnpm prisma migrate reset --force --skip-seed
	cd apps/api && pnpm prisma db seed
