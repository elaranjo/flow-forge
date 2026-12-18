import type {
  Workflow,
  WorkflowConfig,
  WorkflowContext,
  WorkflowExecuteOptions,
} from './types';
import { createStepHelpers } from './step-helpers';

export function createWorkflow<TEvent = any>(
  config: WorkflowConfig<TEvent>
): Workflow<TEvent> {
  if (!config.id) {
    throw new Error('Workflow id is required');
  }

  if (!config.trigger) {
    throw new Error('Workflow trigger is required');
  }

  if (!config.steps) {
    throw new Error('Workflow steps function is required');
  }

  const workflow: Workflow<TEvent> = {
    id: config.id,
    name: config.name || config.id,
    trigger: config.trigger,

    async execute(context, options?: WorkflowExecuteOptions) {
      console.log(`\n🚀 Executing workflow: ${workflow.name}`);
      console.log(`   Execution ID: ${context.executionId}`);
      console.log(`   Workflow ID: ${context.workflowId}`);

      const apiUrl = options?.apiUrl ?? process.env.FLOWFORGE_API_URL;
      const apiKey = options?.apiKey ?? process.env.FLOWFORGE_API_KEY;

      const stepHelpers = createStepHelpers({
        executionId: context.executionId,
        workflowId: context.workflowId,
        tenantId: context.tenantId,
        userId: context.userId,
        apiUrl,
        apiKey,
        event: context.event,
      });

      const fullContext: WorkflowContext<TEvent> = {
        ...context,
        step: stepHelpers,
      };

      try {
        const startTime = Date.now();
        const result = await config.steps(fullContext);
        const duration = Date.now() - startTime;

        console.log(`\n✅ Workflow completed successfully in ${duration}ms`);

        return {
          success: true,
          result,
          duration,
        };
      } catch (error) {
        console.error(`\n❌ Workflow failed:`, error);

        throw error;
      }
    },
  };

  return workflow;
}
