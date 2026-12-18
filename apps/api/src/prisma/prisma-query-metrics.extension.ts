import { Prisma } from '@prisma/client';
import { databaseQueriesTotal, recordDatabaseQueryDuration } from '../metrics/business-metrics';

type PrismaQueryContext = {
  model?: string;
  operation: string;
  args: unknown;
  query: (args: unknown) => Promise<unknown>;
};

type DatabaseOperation = 'select' | 'insert' | 'update' | 'delete' | 'other';

function classifyOperation(operation: string): DatabaseOperation {
  if (['findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy'].includes(operation)) {
    return 'select';
  }
  if (['create', 'createMany', 'createManyAndReturn'].includes(operation)) return 'insert';
  if (['update', 'updateMany', 'updateManyAndReturn', 'upsert'].includes(operation)) return 'update';
  if (['delete', 'deleteMany'].includes(operation)) return 'delete';
  return 'other';
}

function safeModelLabel(model: string | undefined): string {
  return model && /^[A-Z][A-Za-z0-9]{0,63}$/.test(model) ? model : 'raw';
}

export async function instrumentPrismaQuery<T>(context: PrismaQueryContext): Promise<T> {
  const operation = classifyOperation(context.operation);
  const model = safeModelLabel(context.model);
  const startedAt = performance.now();

  try {
    const result = await context.query(context.args);
    databaseQueriesTotal.add(1, { operation, model, status: 'success' });
    return result as T;
  } catch (error) {
    databaseQueriesTotal.add(1, { operation, model, status: 'error' });
    throw error;
  } finally {
    recordDatabaseQueryDuration(performance.now() - startedAt, { operation, model });
  }
}

export const prismaQueryMetricsExtension = Prisma.defineExtension({
  name: 'flowforge-prisma-query-metrics',
  query: {
    $allOperations: instrumentPrismaQuery,
  },
});
