# Fluxo local de migração do CRM e sandbox de e-mail

Este guia cobre a change `safe-crm-data-migration-and-email-sandbox`: importação CSV revisável, mesclagem com histórico, exportação, atribuição automática e teste local de e-mail.

## Pré-requisitos locais

1. Use Node.js 20 e pnpm 9 (`pnpm install`).
2. Copie `.env.example` para `.env` e `apps/api/.env.example` para `apps/api/.env`. Configure `DATABASE_URL` e `JWT_SECRET` em `apps/api/.env`, além das variáveis locais já exigidas pelo projeto.
3. Inicie os serviços locais com `make db.up` e gere o Prisma Client:

   ```sh
   pnpm --filter @flowforge/api exec prisma migrate dev
   pnpm db:generate
   ```

4. Inicie a API e a Web (`pnpm dev:api` e `pnpm dev:web`). A API fica em `http://localhost:3006` e a Web em `http://localhost:3007`.

Os limites de importação podem ser ajustados antes de iniciar a API:

- `LEAD_IMPORT_MAX_FILE_BYTES`: bytes do arquivo; padrão 10 MiB.
- `LEAD_IMPORT_MAX_ROWS`: linhas de dados por arquivo; padrão 25.000.
- `LEAD_IMPORT_STAGING_TTL_HOURS`: retenção do staging; padrão 24 horas, máximo 720.

Arquivos temporários e lotes expirados são eliminados sem excluir leads. Linhas são isoladas pelo tenant e o staging não escreve no CRM antes da confirmação.

`docs/examples/lead-import-sample.csv` é um fixture sintético para conferir mapeamento, duas linhas novas válidas, uma duplicata do lead local e uma linha rejeitada. O seed também prepara um segundo lead com conflitos de campos padrão e personalizado, dois responsáveis e uma política round-robin habilitada. Os limites padrão são conservadores e configuráveis; devem ser recalibrados com uma base real representativa antes de recomendar importações grandes a clientes.

## Importar, reconciliar e mesclar

1. Entre com um usuário do tenant e abra **CRM → Leads → Importar CSV**.
2. Envie um CSV com cabeçalho. Mapeie ao menos uma coluna para Nome e associe as demais aos campos disponíveis.
3. Confira as linhas normalizadas, os erros e os candidatos duplicados. E-mail é comparado sem diferenciar maiúsculas e espaços externos; nome/empresa apenas sugere candidatos.
4. Escolha por linha **Criar**, **Ignorar**, **Atualizar** ou **Mesclar**. Para mesclar, selecione a origem, o lead principal e as escolhas de cada campo conflitante.
5. Confirme e confira o estado/resultados por linha. Uma repetição da confirmação retorna o resultado existente.

Para uma mesclagem manual, abra **CRM → Leads → Mesclar duplicados**, revise origem e destino lado a lado e escolha os valores conflitantes antes de confirmar. A origem fica tombstoned, ligada ao principal; atividades e relações suportadas permanecem consultáveis no histórico do principal.

O endpoint legado de importação por URL está desativado. `replaceExisting=true` recebe erro antes de qualquer escrita ou exclusão.

## Exportar leads

Na lista de leads, selecione **Exportar CSV**, filtros atuais e campos a incluir. O servidor filtra pelo tenant, exclui leads mesclados, transmite CSV UTF-8 e neutraliza valores que poderiam virar fórmulas. Auditoria guarda ator, tenant, filtros e nomes dos campos, nunca as linhas exportadas. Apenas ROOT, ADMIN e MANAGER podem exportar.

## Atribuição automática

Abra **CRM → Leads → Atribuição**. ADMIN, MANAGER e ROOT podem escolher usuários elegíveis e habilitar/desabilitar o rodízio. A elegibilidade exige usuário do mesmo tenant, papel MEMBER/MANAGER/ADMIN e conta não bloqueada. Criações manuais e importações sem responsável recebem o próximo usuário elegível; atribuições fornecidas e atualizações sem nova escolha são preservadas. Se não houver elegíveis, o lead fica sem responsável e aparece na contagem de revisão.

## Simular envio e recebimento de e-mail

1. No ambiente local, configure `EMAIL_LOCAL_SANDBOX_ENABLED=true` e `NODE_ENV=development` (ou `test`). A flag fica `false` por padrão e a aplicação recusa habilitá-la em produção.
2. Defina `LOCAL_EMAIL_SANDBOX_PASSWORD` com uma senha descartável de ao menos 12 caracteres.
3. Crie o banco local e aplique migrations. Rode `pnpm --filter @flowforge/api db:seed:local-email-sandbox`. O seed exige um `DATABASE_URL` com host loopback (`localhost`, `127.0.0.1` ou `::1`) e se recusa a rodar em ambiente não local.
4. Entre como `sandbox-admin@local.flowforge.test` usando a mesma senha descartável configurada em `LOCAL_EMAIL_SANDBOX_PASSWORD`, abra **Configurações → Caixas de e-mail** e use a mailbox `LOCAL` criada para o tenant de sandbox. O fixture `sandbox-owner@local.flowforge.test` serve como segundo responsável elegível para revisar o rodízio.
5. Envie um e-mail pelo CRM ao lead `lead@local.flowforge.test`; abra a caixa local para conferir a mensagem capturada.
6. Na tela da caixa, injete uma mensagem de `contact@local.flowforge.test`, sincronize e confira o thread associado ao contato local. Repetir a mesma chave de idempotência não cria outra mensagem.

As rotas e adapters locais persistem mensagem/thread sem chamar Gmail, Microsoft Graph, Resend ou outro provedor. Envio transacional de autenticação permanece fora deste sandbox.

## Rollback seguro

Desabilite `EMAIL_LOCAL_SANDBOX_ENABLED` e retire os controles locais da configuração se precisar voltar ao fluxo normal de desenvolvimento. Isso não remove mensagens ou threads. Para interromper o novo importador, desabilite a UI/rotas sem restaurar o importador antigo por URL; o parâmetro destrutivo continua rejeitado. Não reverta migrations aditivas nem remova tombstones durante um rollback de aplicação: lotes podem expirar e registros mesclados devem continuar rastreáveis. A política de atribuição pode ser desabilitada pela interface sem apagar seus usuários configurados ou reatribuir leads existentes.
