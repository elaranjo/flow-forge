import { Prisma } from '@prisma/client';

const sensitiveName = /(password|token|secret|credential|accesskey|privatekey|keyhash|certificate|clientsecret|ipaddress|useragent)/i;
const models = Prisma.dmmf.datamodel.models.map((model) => {
  const fields = model.fields.filter((field) => field.kind !== 'object');
  const tenantIdField = fields.find((field) => field.name === 'tenantId');
  const relations = model.fields.filter((field) => field.kind === 'object').map((field) => ({
    name: field.name,
    model: field.type,
    foreignKeyFields: field.relationFromFields ?? [],
  }));
  const scope = tenantIdField ? 'DIRECT_TENANT_KEY' : relations.length ? 'INHERITED_SCOPE_REVIEW' : 'GLOBAL_SCOPE_REVIEW';
  return {
    model: model.name,
    scope,
    relations,
    credentialLikeFields: fields.filter((field) => sensitiveName.test(field.name)).map((field) => field.name),
    jsonFields: fields.filter((field) => field.type === 'Json').map((field) => field.name),
  };
});

const summary = {
  generatedAt: new Date().toISOString(),
  modelCount: models.length,
  scopeCounts: Object.fromEntries(['DIRECT_TENANT_KEY', 'INHERITED_SCOPE_REVIEW', 'GLOBAL_SCOPE_REVIEW'].map((scope) => [
    scope,
    models.filter((model) => model.scope === scope).length,
  ])),
  models,
};

process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
