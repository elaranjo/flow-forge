/**
 * Maps camelCase frontend node types to UPPERCASE backend DSL types.
 * Used when workflows stored with frontend types need backend validation/execution.
 */
const FRONTEND_TO_BACKEND: Record<string, string> = {
  trigger: 'TRIGGER',
  end: 'END',
  sendEmail: 'EMAIL',
  sendNotification: 'NOTIFICATION',
  delay: 'DELAY',
  webhook: 'WEBHOOK',
  waitForEvent: 'WEBHOOK',
  ifElse: 'CONDITION',
  switch: 'CONDITION',
  loop: 'ACTION',
  createLead: 'ACTION',
  updateLead: 'ACTION',
  createDeal: 'ACTION',
  updateDeal: 'ACTION',
  createTask: 'ACTION',
  slack: 'WEBHOOK',
  aiDecision: 'ACTION',
  aiWriter: 'ACTION',
  aiDataExtractor: 'ACTION',
  knowledgeBase: 'ACTION',
  // Platform integrations
  whatsappMessage: 'NOTIFICATION',
  telegramMessage: 'NOTIFICATION',
  googleCalendar: 'WEBHOOK',
  platformEmail: 'EMAIL',
  instagramMessage: 'NOTIFICATION',
};

/**
 * Normalizes a workflow definition's node types from camelCase to UPPERCASE.
 * Returns a deep copy with all node types converted to backend-compatible format.
 * Preserves the original camelCase type in node.data.originalType for round-tripping.
 */
export function normalizeDefinitionForBackend(definition: any): any {
  if (!definition?.nodes) return definition;

  return {
    ...definition,
    nodes: definition.nodes.map((node: any) => {
      const backendType = FRONTEND_TO_BACKEND[node.type];
      if (backendType) {
        return {
          ...node,
          type: backendType,
          data: {
            ...node.data,
            originalType: node.type,
          },
        };
      }
      return node;
    }),
  };
}
