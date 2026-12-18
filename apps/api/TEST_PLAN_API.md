# API Test Plan (apps/api)

## Objetivo

Aumentar a confiabilidade e segurança da API através de uma suíte de testes **unit**, **integration (DB real)** e **e2e (HTTP)**, priorizando os módulos mais sensíveis a regressões e falhas de autorização.

## Princípios

- **Segurança primeiro**: auth, RBAC, API keys e workflow sharing.
- **Sem `any`**: tipagem explícita nos testes (mocks tipados e/ou `unknown as PrismaService` apenas no boundary).
- **Testes determinísticos**: quando necessário, controlar aleatoriedade (ex.: `crypto.randomBytes`).
- **Pirâmide de testes**:
  - Unit: rápidos e cobrindo regras de negócio.
  - Integration: cobrindo SQL/Prisma e comportamento real do banco.
  - E2E: poucos, cobrindo fluxos críticos ponta a ponta.

---

## Prioridade 1 (Alta) — Unit tests

### 1) RBAC

#### Arquivos alvo (RBAC)

- `src/modules/rbac/rbac.service.ts`
- `src/modules/rbac/rbac.router.ts` (depois)

#### Cenários (unit) (RBAC)

- `grantPermission`:
  - Falha quando não existe `userId` e não existe `userGroupId`.
  - Chama `prisma.$executeRaw` com insert.
- `revokePermission`:
  - Chama `prisma.$executeRaw` com delete.
- `hasPermission`:
  - Usuário sem grupos: consulta apenas permissão direta.
  - Usuário com grupos: consulta permissão direta OU por grupo.
- `getUserPermissions`:
  - Sem grupos: retorna permissões diretas.
  - Com grupos: retorna permissões diretas ou por grupo.

#### Riscos (RBAC)

- Uso de `$queryRaw` e construção de query com `groupIds.join(',')`.

---

### 2) API Keys

#### Arquivos alvo (API Keys - Service/Router)

- `src/modules/rbac/api-key.service.ts`
- `src/modules/rbac/api-key.router.ts` (depois)

#### Cenários (unit) (API Keys)

- `createApiKey`:
  - Retorna `plainKey` e não expõe `keyHash`.
  - Persiste `keyPrefix`, `scopes`, `isActive`.
- `validateApiKey`:
  - Key inválida.
  - Key inativa.
  - Key expirada.
  - Atualiza `lastUsedAt` quando válida.
  - `ipWhitelist`: sem whitelist passa; com whitelist falha/passa.
- `hasScope`:
  - `ADMIN` permite tudo.

---

### 3) Workflow Ownership & Sharing

#### Arquivos alvo (Workflow Ownership)

- `src/modules/workflows/workflow-ownership.service.ts`
- `src/modules/workflows/workflow-ownership.router.ts` (depois)

#### Cenários (unit) (Workflow Ownership)

- `createOwnership` idempotente.
- `transferOwnership`:
  - Apenas owner transfere.
  - Workflow inexistente.
- `shareWorkflow`:
  - Exige `userId` ou `userGroupId`.
  - Exige permissão `MANAGE` para compartilhar.
- `hasPermission`:
  - Owner sempre true.
  - Hierarquia VIEW < EXECUTE < EDIT < MANAGE.
  - Permissão via grupo.

---

## Prioridade 2 (Alta) — Integration tests (DB real)

### Objetivo

Validar comportamento real de queries, constraints e migrations.

### Candidatos

- RBAC: grant/revoke/check com `UserGroupMember`.
- API keys: create/list/revoke/validate e `lastUsedAt`.
- Workflow sharing: owner + shares (user e group).

### Infra sugerida

- Postgres em `testcontainers` (ideal) **ou** DB dedicado `flowforge_test`.

---

## Prioridade 3 (Média) — E2E (HTTP)

### Mínimo viável

- `POST /auth/register` → cria tenant default.
- `POST /auth/login` → lockout após N falhas.
- 1 rota protegida via tRPC (prova do pipeline auth/tenant).
- (Opcional) 1 fluxo RBAC / API key.

---

## Entregáveis

- Unit specs:
  - `src/modules/rbac/rbac.service.spec.ts`
  - `src/modules/rbac/api-key.service.spec.ts`
  - `src/modules/workflows/workflow-ownership.service.spec.ts`
- Próximo passo (não iniciado aqui): base de integration/e2e.
