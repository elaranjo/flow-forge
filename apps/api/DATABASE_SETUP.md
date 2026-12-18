# Database Setup Guide

## Configuração do DATABASE_URL

Para executar as migrations do Prisma e habilitar as Enterprise Features, você precisa configurar a variável de ambiente `DATABASE_URL`.

### 1. Criar arquivo .env

Crie o arquivo `.env` na pasta `apps/api/`:

```bash
cd apps/api
touch .env
```

### 2. Configurar DATABASE_URL

Adicione a seguinte linha ao arquivo `.env`:

```env
# PostgreSQL Local
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/flowforge?schema=public"

# Ou PostgreSQL em Docker
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/flowforge?schema=public"

# Ou PostgreSQL na Nuvem (exemplo: Supabase)
DATABASE_URL="postgresql://user:password@db.supabase.co:5432/postgres?schema=public"
```

### 3. Iniciar PostgreSQL

#### Opção A: Docker (Recomendado)

```bash
docker run --name flowforge-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=flowforge \
  -p 5432:5432 \
  -d postgres:15
```

#### Opção B: PostgreSQL Local

Se você já tem PostgreSQL instalado localmente:

```bash
# macOS (Homebrew)
brew services start postgresql@15

# Linux
sudo systemctl start postgresql

# Criar database
psql -U postgres -c "CREATE DATABASE flowforge;"
```

### 4. Executar Migrations

Após configurar o `DATABASE_URL`:

```bash
cd apps/api
pnpm prisma migrate dev --name add_enterprise_features
```

### 5. Verificar Migrations

```bash
# Ver status das migrations
pnpm prisma migrate status

# Gerar Prisma Client
pnpm prisma generate

# Abrir Prisma Studio (GUI)
pnpm prisma studio
```

## Troubleshooting

### Erro: "DATABASE_URL is not defined"

**Solução:** Certifique-se de que o arquivo `.env` existe em `apps/api/` e contém a variável `DATABASE_URL`.

### Erro: "Can't reach database server"

**Solução:** Verifique se o PostgreSQL está rodando:

```bash
# Docker
docker ps | grep postgres

# Local
pg_isready
```

### Erro: "Database does not exist"

**Solução:** Crie o database manualmente:

```bash
psql -U postgres -c "CREATE DATABASE flowforge;"
```

## Variáveis de Ambiente Completas

Exemplo de `.env` completo para desenvolvimento:

```env
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/flowforge?schema=public"

# JWT
JWT_SECRET="your-super-secret-jwt-key-change-in-production"

# Clerk (Authentication)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."

# Ollama (AI)
OLLAMA_HOST="http://localhost:11434"
OLLAMA_MODEL="llama2"

# Email (opcional)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASSWORD="your-app-password"

# Redis (opcional - para jobs)
REDIS_URL="redis://localhost:6379"
```

## Próximos Passos

Após configurar o database:

1. ✅ Execute as migrations: `pnpm prisma migrate dev`
2. ✅ Inicie o servidor API: `pnpm dev`
3. ✅ Teste os endpoints Enterprise via tRPC
4. ✅ Implemente a UI frontend para as features Enterprise

## Referências

- [Prisma Documentation](https://www.prisma.io/docs)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [ENTERPRISE_SETUP.md](./ENTERPRISE_SETUP.md) - Guia completo das Enterprise Features
