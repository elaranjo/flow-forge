import { createTRPCRouter, crmProtectedProcedure } from '../../trpc/trpc';
import { z } from 'zod';
import type { WorkflowsService } from './workflows.service';
import { WorkflowDefinitionSchema, WorkflowExecutionInputSchema } from './workflow-dsl.schema';

export const createWorkflowsRouter = (workflowsService: WorkflowsService) =>
  createTRPCRouter({
    // Legacy Temporal endpoints
    startLeadWorkflow: crmProtectedProcedure
      .input(z.object({ leadId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const result = await workflowsService.startLeadWorkflow(
          input.leadId,
          ctx.tenant?.id ?? null,
        );
        return result;
      }),
    getWorkflowStatus: crmProtectedProcedure
      .input(z.object({ workflowId: z.string() }))
      .query(async ({ input, ctx }) => {
        const result = await workflowsService.getWorkflowStatus(
          input.workflowId,
          ctx.tenant?.id ?? null,
        );
        return result;
      }),

    // CRUD Operations
    create: crmProtectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          description: z.string().optional(),
          definition: WorkflowDefinitionSchema,
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) {
          throw new Error('Tenant and user required');
        }
        return workflowsService.createWorkflow({
          name: input.name,
          description: input.description,
          definition: input.definition,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
        });
      }),

    update: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
          name: z.string().min(1).optional(),
          description: z.string().optional(),
          definition: WorkflowDefinitionSchema.optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.updateWorkflow({
          id: input.id,
          name: input.name,
          description: input.description,
          definition: input.definition,
          tenantId: ctx.tenant.id,
        });
      }),

    clone: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
          name: z.string().min(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) {
          throw new Error('Tenant and user required');
        }
        return workflowsService.cloneWorkflow({
          id: input.id,
          name: input.name,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
        });
      }),

    list: crmProtectedProcedure
      .input(
        z.object({
          status: z.string().optional(),
          page: z.number().optional(),
          limit: z.number().optional(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.listWorkflows({
          tenantId: ctx.tenant.id,
          status: input.status,
          page: input.page,
          limit: input.limit,
        });
      }),

    get: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getWorkflow({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    delete: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.deleteWorkflow({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    activate: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.activateWorkflow({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    deactivate: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.deactivateWorkflow({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    // Execution Operations
    execute: crmProtectedProcedure
      .input(WorkflowExecutionInputSchema)
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.executeWorkflow({
          ...input,
          context: {
            ...input.context,
            tenantId: ctx.tenant.id,
            userId: ctx.user?.id,
          },
        });
      }),

    getExecutionHistory: crmProtectedProcedure
      .input(
        z.object({
          workflowId: z.string().optional(),
          page: z.number().optional(),
          limit: z.number().optional(),
          status: z.string().optional(),
          startDate: z.date().optional(),
          endDate: z.date().optional(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getExecutionHistory({
          workflowId: input.workflowId,
          status: input.status,
          startDate: input.startDate,
          endDate: input.endDate,
          tenantId: ctx.tenant.id,
          page: input.page,
          limit: input.limit,
        });
      }),

    getExecutionDetails: crmProtectedProcedure
      .input(
        z.object({
          executionId: z.string(),
          workflowId: z.string(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getExecutionDetails({
          executionId: input.executionId,
          workflowId: input.workflowId,
          tenantId: ctx.tenant.id,
        });
      }),

    retryExecution: crmProtectedProcedure
      .input(
        z.object({
          executionId: z.string(),
          workflowId: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.retryExecution({
          executionId: input.executionId,
          workflowId: input.workflowId,
          tenantId: ctx.tenant.id,
          userId: ctx.user?.id,
        });
      }),

    cancelExecution: crmProtectedProcedure
      .input(
        z.object({
          executionId: z.string(),
          workflowId: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.cancelExecution({
          executionId: input.executionId,
          workflowId: input.workflowId,
          tenantId: ctx.tenant.id,
          userId: ctx.user?.id,
        });
      }),

    // Marketplace Operations
    listTemplates: crmProtectedProcedure.query(async () => {
      return workflowsService.listTemplates();
    }),

    installTemplate: crmProtectedProcedure
      .input(
        z.object({
          templateId: z.string(),
          name: z.string(),
          code: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) {
          throw new Error('Tenant and user required');
        }
        return workflowsService.installTemplate({
          templateId: input.templateId,
          name: input.name,
          code: input.code,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
        });
      }),

    // Epic 6: Observability - Timeline
    getExecutionTimeline: crmProtectedProcedure
      .input(
        z.object({
          executionId: z.string(),
          workflowId: z.string(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getExecutionTimeline({
          executionId: input.executionId,
          workflowId: input.workflowId,
          tenantId: ctx.tenant.id,
        });
      }),

    // Epic 6: Observability - Metrics
    getWorkflowMetrics: crmProtectedProcedure
      .input(
        z.object({
          workflowId: z.string(),
          from: z.date(),
          to: z.date(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getWorkflowMetrics({
          workflowId: input.workflowId,
          from: input.from,
          to: input.to,
          tenantId: ctx.tenant.id,
        });
      }),

    // Epic 5: Human-in-the-Loop - User Tasks
    listUserTasks: crmProtectedProcedure
      .input(
        z.object({
          status: z.string().optional(),
          assignedTo: z.string().optional(),
          page: z.number().optional(),
          limit: z.number().optional(),
        }).optional()
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.listUserTasks({
          tenantId: ctx.tenant.id,
          status: input?.status,
          assignedTo: input?.assignedTo,
          page: input?.page,
          limit: input?.limit,
        });
      }),

    getUserTask: crmProtectedProcedure
      .input(
        z.object({
          taskId: z.string(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getUserTask({
          taskId: input.taskId,
          tenantId: ctx.tenant.id,
        });
      }),

    completeUserTask: crmProtectedProcedure
      .input(
        z.object({
          taskId: z.string(),
          result: z.record(z.string(), z.any()),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) {
          throw new Error('Tenant and user required');
        }
        return workflowsService.completeUserTask({
          taskId: input.taskId,
          result: input.result,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
        });
      }),

    // Epic 6.3: Alerting System
    createAlert: crmProtectedProcedure
      .input(
        z.object({
          workflowId: z.string(),
          name: z.string(),
          description: z.string().optional(),
          type: z.enum(['ERROR_RATE', 'SUCCESS_RATE', 'EXECUTION_DURATION', 'EXECUTION_FAILED', 'EXECUTION_COUNT']),
          severity: z.enum(['INFO', 'WARNING', 'CRITICAL']),
          threshold: z.number(),
          timeWindow: z.number(),
          channels: z.array(z.enum(['EMAIL', 'SLACK', 'WEBHOOK'])),
          emailTo: z.array(z.string()).optional(),
          slackWebhook: z.string().optional(),
          webhookUrl: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.createAlert({
          ...input,
          tenantId: ctx.tenant.id,
        });
      }),

    listAlerts: crmProtectedProcedure
      .input(
        z.object({
          workflowId: z.string().optional(),
          enabled: z.boolean().optional(),
        }).optional()
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.listAlerts({
          workflowId: input?.workflowId,
          enabled: input?.enabled,
          tenantId: ctx.tenant.id,
        });
      }),

    getAlert: crmProtectedProcedure
      .input(
        z.object({
          alertId: z.string(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.getAlert({
          alertId: input.alertId,
          tenantId: ctx.tenant.id,
        });
      }),

    updateAlert: crmProtectedProcedure
      .input(
        z.object({
          alertId: z.string(),
          name: z.string().optional(),
          description: z.string().optional(),
          threshold: z.number().optional(),
          timeWindow: z.number().optional(),
          enabled: z.boolean().optional(),
          channels: z.array(z.enum(['EMAIL', 'SLACK', 'WEBHOOK'])).optional(),
          emailTo: z.array(z.string()).optional(),
          slackWebhook: z.string().optional(),
          webhookUrl: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.updateAlert({
          ...input,
          tenantId: ctx.tenant.id,
        });
      }),

    deleteAlert: crmProtectedProcedure
      .input(
        z.object({
          alertId: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.deleteAlert({
          alertId: input.alertId,
          tenantId: ctx.tenant.id,
        });
      }),

    checkAlerts: crmProtectedProcedure
      .input(
        z.object({
          workflowId: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }
        return workflowsService.checkAlerts({
          workflowId: input.workflowId,
          tenantId: ctx.tenant.id,
        });
      }),
  });
