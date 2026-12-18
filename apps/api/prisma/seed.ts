
import * as dotenv from 'dotenv';
import * as path from 'path';
import { Client } from 'pg';
import * as bcrypt from 'bcrypt';

// Carregar variáveis de ambiente do .env da api e da raiz
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'apps/api/.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// NOTE: Using raw 'pg' client for seeding to bypass Prisma Client Adapter issues 
// regarding 'pooler' vs 'direct' connection strings and environment compatibility.
const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/flowforge';

async function main() {
    console.log('🌱 Starting seed with raw PG client...');

    const client = new Client({
        connectionString,
        ssl: connectionString.includes('neon.tech') ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();

        // 1. Create Default Tenant
        console.log('Creating Tenant...');
        const tenantRes = await client.query(`
            INSERT INTO "Tenant" (id, name, slug, plan, "createdAt")
            VALUES (gen_random_uuid(), 'FlowForge Default', 'default', 'ENTERPRISE', NOW())
            ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
            RETURNING id, name;
        `);
        const tenantId = tenantRes.rows[0].id;
        console.log(`✅ Tenant: ${tenantRes.rows[0].name} (${tenantId})`);

        // 2. Create Root User
        console.log('Creating Root User...');
        const hashedPassword = await bcrypt.hash('FlowForge!2024', 10);
        const userRes = await client.query(`
            INSERT INTO "User" (id, email, name, "passwordHash", role, "tenantId", "createdAt", "updatedAt")
            VALUES (gen_random_uuid(), 'root@flowforge.com', 'Root User', $1, 'ROOT', $2, NOW(), NOW())
            ON CONFLICT (email) DO UPDATE SET 
                "passwordHash" = $1,
                role = 'ROOT',
                "tenantId" = $2,
                "updatedAt" = NOW()
            RETURNING id, email;
        `, [hashedPassword, tenantId]);
        console.log(`✅ User: ${userRes.rows[0].email} (${userRes.rows[0].id})`);

        // 3. Create Default Sales Pipeline
        console.log('Creating Pipeline...');
        // First check or insert the pipeline
        const pipelineRes = await client.query(`
            INSERT INTO "Pipeline" (id, name, "tenantId", "isDefault", "createdAt", "updatedAt")
            VALUES (gen_random_uuid(), 'Sales Pipeline', $1, true, NOW(), NOW())
            ON CONFLICT ("tenantId", name) DO UPDATE SET "updatedAt" = NOW()
            RETURNING id, name;
        `, [tenantId]);
        const pipelineId = pipelineRes.rows[0].id;
        console.log(`✅ Pipeline: ${pipelineRes.rows[0].name} (${pipelineId})`);

        // 4. Create Stages
        const stages = [
            { name: 'New', order: 1 },
            { name: 'Qualified', order: 2 },
            { name: 'Proposal', order: 3 },
            { name: 'Negotiation', order: 4 },
            { name: 'Won', order: 5 },
            { name: 'Lost', order: 6 },
        ];

        for (const stage of stages) {
            await client.query(`
                INSERT INTO "PipelineStage" (id, name, "order", "pipelineId", "createdAt", "updatedAt")
                VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())
                ON CONFLICT ("pipelineId", name) DO NOTHING;
            `, [stage.name, stage.order, pipelineId]);
        }
        console.log('✅ Pipeline Stages created.');

        // 5. Seed Default Model Mappings
        console.log('Creating Model Mappings...');
        const modelMappings = [
            { modelType: 'GENERAL_PURPOSE', modelSize: 'XS', provider: 'OPENAI', model: 'gpt-4o-mini', label: 'GPT-4o Mini (XS)', isDefault: true },
            { modelType: 'GENERAL_PURPOSE', modelSize: 'S', provider: 'OPENAI', model: 'gpt-4o-mini', label: 'GPT-4o Mini (S)', isDefault: true },
            { modelType: 'GENERAL_PURPOSE', modelSize: 'M', provider: 'OPENAI', model: 'gpt-4o', label: 'GPT-4o (M)', isDefault: true },
            { modelType: 'GENERAL_PURPOSE', modelSize: 'L', provider: 'ANTHROPIC', model: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5 (L)', isDefault: true },
            { modelType: 'GENERAL_PURPOSE', modelSize: 'XL', provider: 'ANTHROPIC', model: 'claude-opus-4-20250514', label: 'Claude Opus 4 (XL)', isDefault: true },
            { modelType: 'CONDENSED', modelSize: 'XS', provider: 'OPENAI', model: 'gpt-4o-mini', label: 'GPT-4o Mini (XS)', isDefault: true },
            { modelType: 'CONDENSED', modelSize: 'S', provider: 'OPENAI', model: 'gpt-4o-mini', label: 'GPT-4o Mini (S)', isDefault: true },
            { modelType: 'CONDENSED', modelSize: 'M', provider: 'OPENAI', model: 'gpt-4o-mini', label: 'GPT-4o Mini (M)', isDefault: true },
            { modelType: 'CODE_SPECIALIST', modelSize: 'M', provider: 'ANTHROPIC', model: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5 (M)', isDefault: true },
            { modelType: 'CODE_SPECIALIST', modelSize: 'L', provider: 'ANTHROPIC', model: 'claude-opus-4-20250514', label: 'Claude Opus 4 (L)', isDefault: true },
            { modelType: 'VISION', modelSize: 'M', provider: 'OPENAI', model: 'gpt-4o', label: 'GPT-4o Vision (M)', isDefault: true },
            { modelType: 'REASONING', modelSize: 'L', provider: 'OPENAI', model: 'o1', label: 'O1 (L)', isDefault: true },
            { modelType: 'REASONING', modelSize: 'XL', provider: 'OPENAI', model: 'o3-mini', label: 'O3 Mini (XL)', isDefault: true },
        ];

        for (const mapping of modelMappings) {
            await client.query(`
                INSERT INTO "ModelMapping" (id, "modelType", "modelSize", provider, model, label, "isDefault", enabled, "createdAt", "updatedAt")
                VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, true, NOW(), NOW())
                ON CONFLICT ("modelType", "modelSize", provider) DO UPDATE SET
                    model = EXCLUDED.model,
                    label = EXCLUDED.label,
                    "isDefault" = EXCLUDED."isDefault",
                    "updatedAt" = NOW();
            `, [mapping.modelType, mapping.modelSize, mapping.provider, mapping.model, mapping.label, mapping.isDefault]);
        }
        console.log('✅ Model Mappings created.');

        console.log('🌱 Seed completed successfully.');

    } catch (err) {
        console.error('❌ Seed failed:', err);
        process.exit(1);
    } finally {
        await client.end();
    }
}

main();
