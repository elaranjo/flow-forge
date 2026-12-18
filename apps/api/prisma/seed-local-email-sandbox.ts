import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import * as bcrypt from 'bcrypt';
import { validateLocalEmailSandboxFixtureEnvironment } from '../src/modules/email-mailbox/local-email-sandbox-fixture-guard';

const workingDirectory = process.cwd();
const repositoryRoot = path.basename(workingDirectory) === 'api' && path.basename(path.dirname(workingDirectory)) === 'apps'
  ? path.resolve(workingDirectory, '../..')
  : workingDirectory;
const apiEnvironment = path.resolve(repositoryRoot, 'apps/api/.env');
const rootEnvironment = path.resolve(repositoryRoot, '.env');
if (existsSync(apiEnvironment)) dotenv.config({ path: apiEnvironment });
if (existsSync(rootEnvironment)) dotenv.config({ path: rootEnvironment });

async function main(): Promise<void> {
  const { connectionString, password } = validateLocalEmailSandboxFixtureEnvironment(process.env);

  const client = new Client({ connectionString, ssl: false });
  await client.connect();
  try {
    await client.query('BEGIN');
    const tenant = await client.query(
      `INSERT INTO "Tenant" (id, name, slug, plan, "sales_workflow_settings", "createdAt")
       VALUES ($1, 'FlowForge Local Email Sandbox', 'local-email-sandbox', 'PRO', '{"emailSyncEnabled":true,"emailSendingEnabled":true}'::jsonb, NOW())
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, plan = 'PRO', "sales_workflow_settings" = EXCLUDED."sales_workflow_settings"
       RETURNING id`,
      [randomUUID()],
    );
    const tenantId = tenant.rows[0].id as string;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await client.query(
      `INSERT INTO "User" (id, email, name, "passwordHash", role, "tenantId", "createdAt", "updatedAt")
       VALUES ($1, 'sandbox-admin@local.flowforge.test', 'Local Email Sandbox Admin', $2, 'ADMIN', $3, NOW(), NOW())
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, "passwordHash" = EXCLUDED."passwordHash", role = 'ADMIN', "tenantId" = EXCLUDED."tenantId", "updatedAt" = NOW()
       RETURNING id`,
      [randomUUID(), passwordHash, tenantId],
    );
    const userId = user.rows[0].id as string;
    const owner = await client.query(
      `INSERT INTO "User" (id, email, name, "passwordHash", role, "tenantId", "createdAt", "updatedAt")
       VALUES ($1, 'sandbox-owner@local.flowforge.test', 'Local Sandbox Owner', $2, 'MEMBER', $3, NOW(), NOW())
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, "passwordHash" = EXCLUDED."passwordHash", role = 'MEMBER', "tenantId" = EXCLUDED."tenantId", "updatedAt" = NOW()
       RETURNING id`,
      [randomUUID(), passwordHash, tenantId],
    );
    const ownerId = owner.rows[0].id as string;
    await client.query(
      `INSERT INTO "Contact" (id, name, email, type, "tenantId", "createdAt", "updatedAt")
       SELECT $1, 'Local Sandbox Contact', 'contact@local.flowforge.test', 'B2B', $2, NOW(), NOW()
       WHERE NOT EXISTS (SELECT 1 FROM "Contact" WHERE "tenantId" = $2 AND lower(email) = 'contact@local.flowforge.test')`,
      [randomUUID(), tenantId],
    );
    await client.query(
      `INSERT INTO "Lead" (id, name, email, company, status, score, "tenantId", "ownerId", "createdAt", "updatedAt")
       SELECT $1, 'Local Sandbox Lead', 'lead@local.flowforge.test', 'FlowForge Local', 'NEW', 0, $2, $3, NOW(), NOW()
       WHERE NOT EXISTS (SELECT 1 FROM "Lead" WHERE "tenantId" = $2 AND lower(email) = 'lead@local.flowforge.test')`,
      [randomUUID(), tenantId, userId],
    );
    const primaryLead = await client.query(
      `SELECT id FROM "Lead" WHERE "tenantId" = $1 AND lower(email) = 'lead@local.flowforge.test'`,
      [tenantId],
    );
    const primaryLeadId = primaryLead.rows[0].id as string;
    await client.query(
      `INSERT INTO "Lead" (id, name, email, company, status, score, "tenantId", "ownerId", "createdAt", "updatedAt")
       SELECT $1, 'Local Sandbox Legacy Lead', 'legacy@local.flowforge.test', 'FlowForge Local', 'IN_PROGRESS', 25, $2, $3, NOW(), NOW()
       WHERE NOT EXISTS (SELECT 1 FROM "Lead" WHERE "tenantId" = $2 AND lower(email) = 'legacy@local.flowforge.test')`,
      [randomUUID(), tenantId, ownerId],
    );
    const legacyLead = await client.query(
      `SELECT id FROM "Lead" WHERE "tenantId" = $1 AND lower(email) = 'legacy@local.flowforge.test'`,
      [tenantId],
    );
    const legacyLeadId = legacyLead.rows[0].id as string;
    const customField = await client.query(
      `INSERT INTO "CustomFieldDefinition" (id, name, label, type, "entityType", "tenantId", "createdAt", "updatedAt")
       VALUES ($1, 'localSandboxSegment', 'Segmento de migração (local)', 'TEXT', 'LEAD', $2, NOW(), NOW())
       ON CONFLICT ("tenantId", name, "entityType") DO UPDATE SET label = EXCLUDED.label, "updatedAt" = NOW()
       RETURNING id`,
      [randomUUID(), tenantId],
    );
    const customFieldId = customField.rows[0].id as string;
    await client.query(
      `INSERT INTO "CustomFieldValue" (id, value, "customFieldDefinitionId", "leadId", "createdAt", "updatedAt")
       VALUES ($1, 'Segmento principal', $2, $3, NOW(), NOW())
       ON CONFLICT ("customFieldDefinitionId", "leadId") DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`,
      [randomUUID(), customFieldId, primaryLeadId],
    );
    await client.query(
      `INSERT INTO "CustomFieldValue" (id, value, "customFieldDefinitionId", "leadId", "createdAt", "updatedAt")
       VALUES ($1, 'Segmento legado', $2, $3, NOW(), NOW())
       ON CONFLICT ("customFieldDefinitionId", "leadId") DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`,
      [randomUUID(), customFieldId, legacyLeadId],
    );
    const assignmentPolicy = await client.query(
      `INSERT INTO "LeadAssignmentPolicy" (id, "tenantId", enabled, cursor, "createdAt", "updatedAt")
       VALUES ($1, $2, true, 0, NOW(), NOW())
       ON CONFLICT ("tenantId") DO UPDATE SET enabled = true, "updatedAt" = NOW()
       RETURNING id`,
      [randomUUID(), tenantId],
    );
    const policyId = assignmentPolicy.rows[0].id as string;
    await client.query(
      `INSERT INTO "LeadAssignmentMember" (id, "policyId", "userId", position, "createdAt")
       VALUES ($1, $2, $3, 0, NOW()), ($4, $2, $5, 1, NOW())
       ON CONFLICT ("policyId", "userId") DO UPDATE SET position = EXCLUDED.position`,
      [randomUUID(), policyId, userId, randomUUID(), ownerId],
    );
    await client.query(
      `INSERT INTO "EmailMailbox" (id, "tenantId", "userId", provider, email, "accessToken", scopes, "syncStatus", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, 'LOCAL', $4, 'local-sandbox-no-token', ARRAY[]::text[], 'ACTIVE', NOW(), NOW())
       ON CONFLICT ("tenantId", provider, email) DO UPDATE SET "userId" = EXCLUDED."userId", "syncStatus" = 'ACTIVE', "disconnectedAt" = NULL, "lastSyncError" = NULL`,
      [randomUUID(), tenantId, userId, `${userId}@local.flowforge.test`],
    );
    await client.query('COMMIT');
    process.stdout.write(`Local email sandbox ready\nTenant: ${tenantId}\nUser: sandbox-admin@local.flowforge.test\nContact: contact@local.flowforge.test\nLead: lead@local.flowforge.test\n`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Local email sandbox fixture failed'}\n`);
  process.exitCode = 1;
});
