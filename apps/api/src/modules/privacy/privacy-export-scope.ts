import catalogJson from './privacy-export-scope-catalog.generated.json';

type CatalogField = {
  name: string;
  type: string;
  kind: 'scalar' | 'enum';
  isList: boolean;
  isOptional: boolean;
  isId: boolean;
  isJson: boolean;
  credentialLike: boolean;
};

type CatalogRelation = {
  name: string;
  model: string;
  isList: boolean;
  isOptional: boolean;
  foreignKeyFields: string[];
};

type CatalogModel = {
  model: string;
  scope: 'TENANT_ROW' | 'DIRECT_TENANT_KEY' | 'INHERITED_SCOPE_REVIEW' | 'GLOBAL_SCOPE_REVIEW';
  primaryKeyFields: string[];
  relations: CatalogRelation[];
  scalarFields: CatalogField[];
};

type Catalog = { models: CatalogModel[] };

const catalog = catalogJson as Catalog;
const modelByName = new Map(catalog.models.map((model) => [model.model, model]));
const excludedFieldPattern = /(url|uri|path|content|body|payload|metadata|context|prompt|result|error|stack|notes?|description|definition|config|input|output|headers|variables|html|text|(^|_)value($|_))/i;

export interface PrivacyExportScopeRequest {
  scope: 'SELF' | 'TENANT';
  tenantId: string;
  subjectUserId: string | null;
}

export interface PrivacyExportModelPlan {
  model: string;
  included: boolean;
  where?: Record<string, unknown>;
  select?: Record<string, true>;
  includedFields: string[];
  excludedFields: Array<{ name: string; reason: 'CREDENTIAL_OR_IDENTIFIER' | 'JSON' | 'FREEFORM_OR_URL' | 'BINARY' }>;
  excludedReason?: 'GLOBAL_SCOPE' | 'NO_TENANT_SCOPE_PATH' | 'NO_SUBJECT_USER_SCOPE_PATH' | 'AMBIGUOUS_SCOPE_PATH';
}

export interface PrivacyDeletionDependentPlan {
  model: string;
  where: Record<string, unknown>;
}

type RelationPath = CatalogRelation[];

interface TenantRelationPath {
  path: RelationPath;
  terminalModel: string;
}

function findTenantRelationPaths(modelName: string, path: RelationPath = [], visited: Set<string> = new Set(), depth = 0): TenantRelationPath[] {
  const model = modelByName.get(modelName);
  if (!model || depth >= 8 || visited.has(modelName)) return [];
  if (model.scope === 'DIRECT_TENANT_KEY' || model.scope === 'TENANT_ROW') {
    return [{ path, terminalModel: modelName }];
  }
  const nextVisited = new Set(visited).add(modelName);
  const paths: TenantRelationPath[] = [];
  for (const relation of model.relations) {
    if (relation.isList || relation.foreignKeyFields.length === 0) continue;
    paths.push(...findTenantRelationPaths(relation.model, [...path, relation], nextVisited, depth + 1));
    if (paths.length > 64) return paths;
  }
  return paths;
}

function relationPathWhere(path: RelationPath, terminalWhere: Record<string, unknown>): Record<string, unknown> {
  return path.reduceRight<Record<string, unknown>>((where, relation) => {
    // Nullable parent links cannot prove tenant ownership when null; fail closed.
    return { [relation.name]: { is: where } };
  }, terminalWhere);
}

function combineAnd(filters: Record<string, unknown>[]): Record<string, unknown> {
  const flattened = filters.flatMap((filter) => Array.isArray(filter.AND) ? filter.AND as Record<string, unknown>[] : [filter]);
  return flattened.length === 1 ? flattened[0] : { AND: flattened };
}

function tenantWhere(model: CatalogModel, tenantId: string): Record<string, unknown> | null {
  if (model.scope === 'TENANT_ROW') return { id: tenantId };
  if (model.scope === 'DIRECT_TENANT_KEY') return { tenantId };
  if (model.scope !== 'INHERITED_SCOPE_REVIEW') return null;

  const paths = findTenantRelationPaths(model.model);
  if (paths.length === 0) return null;
  if (paths.length > 64) return null;
  const shortestLength = Math.min(...paths.map(({ path }) => path.length));
  const shortestPaths = paths.filter(({ path }) => path.length === shortestLength);
  return combineAnd(shortestPaths.map(({ path, terminalModel }) => relationPathWhere(path, terminalModel === 'Tenant' ? { id: tenantId } : { tenantId })));
}

function subjectWhere(model: CatalogModel, subjectUserId: string): Record<string, unknown> | null {
  if (model.model === 'User') return { id: subjectUserId };
  const paths = model.relations.filter((relation) => relation.model === 'User' && !relation.isList && relation.foreignKeyFields.length > 0).map((relation) => [relation]);
  if (paths.length === 0 || paths.length > 16) return null;
  const filters = paths.map((path) => relationPathWhere(path, { id: subjectUserId }));
  return filters.length === 1 ? filters[0] : { OR: filters };
}

export function buildPrivacyExportModelPlan(modelName: string, request: PrivacyExportScopeRequest): PrivacyExportModelPlan {
  const model = modelByName.get(modelName);
  if (!model) {
    return { model: modelName, included: false, includedFields: [], excludedFields: [], excludedReason: 'GLOBAL_SCOPE' };
  }
  if (model.scope === 'GLOBAL_SCOPE_REVIEW') {
    return { model: model.model, included: false, includedFields: [], excludedFields: [], excludedReason: 'GLOBAL_SCOPE' };
  }

  const tenantFilter = tenantWhere(model, request.tenantId);
  if (!tenantFilter) {
    return { model: model.model, included: false, includedFields: [], excludedFields: [], excludedReason: 'NO_TENANT_SCOPE_PATH' };
  }

  let where = tenantFilter;
  if (request.scope === 'SELF') {
    if (!request.subjectUserId) {
      return { model: model.model, included: false, includedFields: [], excludedFields: [], excludedReason: 'NO_SUBJECT_USER_SCOPE_PATH' };
    }
    const userFilter = subjectWhere(model, request.subjectUserId);
    if (!userFilter) {
      return { model: model.model, included: false, includedFields: [], excludedFields: [], excludedReason: 'NO_SUBJECT_USER_SCOPE_PATH' };
    }
    where = combineAnd([tenantFilter, userFilter]);
  }

  const includedFields: string[] = [];
  const excludedFields: PrivacyExportModelPlan['excludedFields'] = [];
  for (const field of model.scalarFields) {
    if (field.credentialLike) excludedFields.push({ name: field.name, reason: 'CREDENTIAL_OR_IDENTIFIER' });
    else if (field.isJson) excludedFields.push({ name: field.name, reason: 'JSON' });
    else if (field.type === 'Bytes') excludedFields.push({ name: field.name, reason: 'BINARY' });
    else if (excludedFieldPattern.test(field.name)) excludedFields.push({ name: field.name, reason: 'FREEFORM_OR_URL' });
    else includedFields.push(field.name);
  }

  const requiredFields = new Set([...model.primaryKeyFields, ...(model.scope === 'DIRECT_TENANT_KEY' ? ['tenantId'] : [])]);
  for (const requiredField of requiredFields) {
    const field = model.scalarFields.find((candidate) => candidate.name === requiredField);
    if (field && !field.credentialLike && !field.isJson && field.type !== 'Bytes') includedFields.push(requiredField);
  }

  const uniqueFields = [...new Set(includedFields)];
  return {
    model: model.model,
    included: true,
    where,
    select: Object.fromEntries(uniqueFields.map((field) => [field, true])),
    includedFields: uniqueFields,
    excludedFields,
  };
}

export function getPrivacyExportModelNames(): string[] {
  return catalog.models.map((model) => model.model);
}

export function getPrivacyDeletionDependentPlans(modelName: string, targetWhere: Record<string, unknown>): PrivacyDeletionDependentPlan[] {
  const target = modelByName.get(modelName);
  if (!target) return [];
  const dependents: PrivacyDeletionDependentPlan[] = [];
  for (const listRelation of target.relations.filter((relation) => relation.isList)) {
    const child = modelByName.get(listRelation.model);
    if (!child) continue;
    for (const relation of child.relations) {
      if (relation.model !== modelName || relation.isList || relation.foreignKeyFields.length === 0) continue;
      dependents.push({ model: child.model, where: { [relation.name]: { is: targetWhere } } });
    }
  }
  return dependents;
}
