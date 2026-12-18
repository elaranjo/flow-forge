import { Prisma } from '@prisma/client';

export const TENANT_SCOPED_MODELS = new Set([
  'Lead',
  'Company',
  'Contact',
  'Deal',
  'Pipeline',
  'Stage',
  'Workflow',
  'WorkflowExecution',
  'Agent',
  'Conversation',
  'Message',
  'CalendarConnection',
  'CustomField',
  'Tag',
  'Note',
  'Notification',
  'AuditLog',
  'SmartTrigger',
  'AutomationRule',
]);

/**
 * Creates a Prisma client extension that automatically enforces tenant isolation
 * on all read and write queries for tenant-scoped models.
 */
export function createTenantIsolationExtension(tenantId: string) {
  if (!tenantId) {
    throw new Error('tenantId is required to create a tenant-isolated Prisma client');
  }

  return Prisma.defineExtension({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !TENANT_SCOPED_MODELS.has(model)) {
            return query(args);
          }

          const currentArgs = (args || {}) as Record<string, any>;

          if (['findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy'].includes(operation)) {
            currentArgs.where = {
              ...(currentArgs.where || {}),
              tenantId,
            };
          } else if (['update', 'updateMany', 'delete', 'deleteMany'].includes(operation)) {
            currentArgs.where = {
              ...(currentArgs.where || {}),
              tenantId,
            };
          } else if (operation === 'create') {
            if (currentArgs.data && typeof currentArgs.data === 'object') {
              currentArgs.data = {
                ...currentArgs.data,
                tenantId,
              };
            }
          } else if (operation === 'createMany') {
            if (Array.isArray(currentArgs.data)) {
              currentArgs.data = currentArgs.data.map((item: any) => ({
                ...item,
                tenantId,
              }));
            }
          }

          return query(currentArgs);
        },
      },
    },
  });
}
