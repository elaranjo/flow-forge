import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import prismaClient from '@prisma/client';
const { Prisma } = prismaClient;

const root = resolve('../..');
const schemaPath = resolve(root, 'apps/api/prisma/schema.prisma');
const outputPath = resolve(root, 'docs/customer-readiness/privacy-export-scope-catalog-2026-10-22.json');
const apiOutputPath = resolve(root, 'apps/api/src/modules/privacy/privacy-export-scope-catalog.generated.json');
const schema = readFileSync(schemaPath, 'utf8');
const blocks = [...schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)];
const enumNames = new Set([...schema.matchAll(/^enum\s+(\w+)\s*\{/gm)].map((match) => match[1]));
const modelNames = new Set(blocks.map((match) => match[1]));
const sensitiveName = /(password|token|secret|credential|accesskey|privatekey|keyhash|certificate|clientsecret|ipaddress|useragent|ciphertext|sha256|artifact)/i;

const models = blocks.map(([, modelName, body]) => {
  const fields = [];
  const modelId = body.match(/^\s*@@id\(\[([^\]]+)\]\)/m);
  const compoundId = modelId ? modelId[1].split(',').map((field) => field.trim()) : null;
  const tableName = body.match(/^\s*@@map\("([^"]+)"\)/m)?.[1] ?? null;

  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) continue;
    const match = trimmed.match(/^(\w+)\s+([A-Za-z_]\w*)(\[\])?(\?)?(.*)$/);
    if (!match) continue;
    const [, name, type, listMarker, optionalMarker, attributes] = match;
    const isRelation = modelNames.has(type);
    const isEnum = enumNames.has(type);
    const relationFields = attributes.match(/@relation\([^)]*fields:\s*\[([^\]]*)\]/)?.[1]
      ?.split(',').map((field) => field.trim()).filter(Boolean) ?? [];
    fields.push({
      name,
      type,
      kind: isRelation ? 'relation' : isEnum ? 'enum' : 'scalar',
      isList: Boolean(listMarker),
      isOptional: Boolean(optionalMarker),
      isId: attributes.includes('@id') || Boolean(compoundId?.includes(name)),
      isJson: type === 'Json',
      credentialLike: sensitiveName.test(name),
      relationFields,
    });
  }

  const relations = fields.filter((field) => field.kind === 'relation').map((field) => ({
    name: field.name,
    model: field.type,
    kind: 'relation',
    isList: field.isList,
    isOptional: field.isOptional,
    foreignKeyFields: field.relationFields,
  }));
  const unsupportedFields = fields.filter((field) => field.type === 'Unsupported').map(({ name, type }) => ({ name, type }));
  const scalarFields = fields.filter((field) => field.kind !== 'relation' && field.type !== 'Unsupported');
  const hasTenantKey = scalarFields.some((field) => field.name === 'tenantId');
  const scope = modelName === 'Tenant'
    ? 'TENANT_ROW'
    : hasTenantKey
      ? 'DIRECT_TENANT_KEY'
      : relations.length > 0
        ? 'INHERITED_SCOPE_REVIEW'
        : 'GLOBAL_SCOPE_REVIEW';
  const tenantScopeCandidates = relations
    .filter((relation) => !relation.isList && relation.foreignKeyFields.length > 0)
    .filter((relation) => blocks.some(([, name, targetBody]) => name === relation.model
      && /^\s*tenantId\s+/m.test(targetBody)))
    .map(({ name, model, foreignKeyFields }) => ({ name, model, foreignKeyFields }));
  const userScopeCandidates = relations
    .filter((relation) => relation.model === 'User' && !relation.isList && relation.foreignKeyFields.length > 0)
    .map(({ name, foreignKeyFields }) => ({ name, foreignKeyFields }));

  return {
    model: modelName,
    tableName,
    scope,
    primaryKeyFields: compoundId ?? fields.filter((field) => field.isId).map((field) => field.name),
    tenantScopeCandidates,
    userScopeCandidates,
    relations,
    unsupportedFields,
    scalarFields: scalarFields.map(({ name, type, kind, isList, isOptional, isId, isJson, credentialLike }) => ({
      name, type, kind, isList, isOptional, isId, isJson, credentialLike,
    })),
  };
});

const runtimeModelNames = new Set(Prisma.dmmf.datamodel.models.map((model) => model.name));
const runtimeModelsByName = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));
const schemaModelNames = new Set(models.map((model) => model.model));
const missingRuntimeModels = [...schemaModelNames].filter((name) => !runtimeModelNames.has(name));
const missingSchemaModels = [...runtimeModelNames].filter((name) => !schemaModelNames.has(name));
if (missingRuntimeModels.length || missingSchemaModels.length) {
  throw new Error(`Schema/runtime model mismatch. Missing from runtime: ${missingRuntimeModels.join(', ')}; missing from schema parser: ${missingSchemaModels.join(', ')}`);
}

for (const model of models) {
  const scalarNames = new Set(model.scalarFields.map((field) => field.name));
  const runtimeModel = runtimeModelsByName.get(model.model);
  const runtimeFields = new Map(runtimeModel.fields.map((field) => [field.name, field]));
  if (runtimeFields.size !== model.scalarFields.length + model.relations.length) {
    throw new Error(`${model.model} field count mismatch: parser=${model.scalarFields.length + model.relations.length}, runtime=${runtimeFields.size}`);
  }
  for (const field of [...model.scalarFields, ...model.relations]) {
    const runtimeField = runtimeFields.get(field.name);
    const expectedKind = field.kind === 'relation' ? 'object' : field.kind;
    const expectedType = field.type ?? field.model;
    if (!runtimeField || runtimeField.type !== expectedType || runtimeField.kind !== expectedKind) {
      throw new Error(`${model.model}.${field.name} differs from the generated Prisma Client DMMF`);
    }
  }
  for (const relation of model.relations) {
    for (const foreignKey of relation.foreignKeyFields) {
      if (!scalarNames.has(foreignKey)) throw new Error(`${model.model}.${relation.name} references missing scalar ${foreignKey}`);
    }
  }
}

const catalog = {
  generatedAt: new Date().toISOString(),
  source: 'apps/api/prisma/schema.prisma',
  modelCount: models.length,
  scopeCounts: Object.fromEntries(['TENANT_ROW', 'DIRECT_TENANT_KEY', 'INHERITED_SCOPE_REVIEW', 'GLOBAL_SCOPE_REVIEW'].map((scope) => [
    scope,
    models.filter((model) => model.scope === scope).length,
  ])),
  warning: 'Schema structure only; no database rows were read. Relation candidates do not imply export approval or verified tenant integrity.',
  models,
};

const serializedCatalog = `${JSON.stringify(catalog, null, 2)}\n`;
writeFileSync(outputPath, serializedCatalog);
writeFileSync(apiOutputPath, serializedCatalog);
process.stdout.write(`Generated privacy export scope catalog: ${catalog.modelCount} models; ${JSON.stringify(catalog.scopeCounts)}\n`);
