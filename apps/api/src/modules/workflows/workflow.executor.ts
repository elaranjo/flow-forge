import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationEmailService } from '../notifications/notification-email.service';
import { PluginRegistryService } from '../plugins/plugin-registry.service';
import { TelegramConnector } from '../telegram/telegram.connector';
import { WhatsAppConnector } from '../whatsapp/whatsapp.connector';
import { CalendarService } from '../calendar/calendar.service';
import { ResendProvider } from '../email/resend.provider';
import { ScriptSandboxService } from './script-sandbox.service';
import type {
  WorkflowDefinition,
  WorkflowNode,
  WorkflowEdge,
  WorkflowExecutionInput,
  WorkflowExecutionOutput,
} from './workflow-dsl.schema';
import { WorkflowValidator } from './workflow.validator';
import { normalizeDefinitionForBackend } from './workflow-type-mapper';
import { WORKFLOW_EXECUTOR_ERRORS } from './workflow-executor.errors';
import { updateDealWithHistory } from '../deals/deal-lifecycle';
import axios from 'axios';
import type { AxiosRequestConfig } from 'axios';
import { recordWorkflowDuration, workflowExecutionsTotal } from '../../metrics/business-metrics';

interface ExecutionContext {
  executionId: string;
  workflowId: string;
  tenantId: string;
  userId?: string;
  input: Record<string, any>;
  variables: Record<string, any>; // Runtime variables
}

interface NodeExecutionResult {
  success: boolean;
  output?: any;
  error?: string;
  errorCode?: string;
  nextNodeIds: string[];
}

// Map full DSL node types to the limited enum used in Prisma logs
function mapNodeTypeToLogType(type: WorkflowNode['type']):
  | 'TRIGGER'
  | 'ACTION'
  | 'CONDITION'
  | 'DELAY'
  | 'WEBHOOK'
  | 'EMAIL'
  | 'NOTIFICATION' {
  switch (type) {
    case 'TRIGGER':
      return 'TRIGGER';

    // Task-like nodes
    case 'ACTION':
    case 'USER_TASK':
    case 'SCRIPT_TASK':
    case 'BUSINESS_RULE_TASK':
    case 'MANUAL_TASK':
    case 'RECEIVE_TASK':
    case 'SUB_PROCESS':
      return 'ACTION';

    // Gateways and conditions
    case 'CONDITION':
    case 'EXCLUSIVE_GATEWAY':
    case 'PARALLEL_GATEWAY':
    case 'INCLUSIVE_GATEWAY':
    case 'EVENT_BASED_GATEWAY':
      return 'CONDITION';

    // Time-related
    case 'DELAY':
    case 'TIMER_INTERMEDIATE':
      return 'DELAY';

    case 'WEBHOOK':
      return 'WEBHOOK';

    case 'EMAIL':
      return 'EMAIL';

    // Notification / misc events and data
    case 'NOTIFICATION':
    case 'MESSAGE_INTERMEDIATE':
    case 'ERROR_INTERMEDIATE':
    case 'END':
    case 'ERROR_END':
    case 'TERMINATE_END':
    case 'DATA_OBJECT':
    case 'DATA_STORE':
    case 'ANNOTATION':
    default:
      return 'NOTIFICATION';
  }
}

@Injectable()
export class WorkflowExecutor {
  private readonly logger = new Logger(WorkflowExecutor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validator: WorkflowValidator,
    private readonly emailService: NotificationEmailService,
    private readonly pluginRegistry: PluginRegistryService,
    private readonly resendProvider: ResendProvider,
    private readonly sandbox: ScriptSandboxService,
    @Optional() private readonly telegramConnector?: TelegramConnector,
    @Optional() private readonly whatsAppConnector?: WhatsAppConnector,
    @Optional() private readonly calendarService?: CalendarService,
  ) {}

  /**
   * Executes a workflow synchronously
   */
  async execute(input: WorkflowExecutionInput): Promise<WorkflowExecutionOutput> {
    const startedAt = performance.now();
    let status: 'success' | 'error' = 'error';
    try {
      const result = await this.executeWithoutMetrics(input);
      status = result.success ? 'success' : 'error';
      return result;
    } finally {
      workflowExecutionsTotal.add(1, { status, workflow_type: 'api_sync' });
      recordWorkflowDuration(performance.now() - startedAt, { status, workflow_type: 'api_sync' });
    }
  }

  private async executeWithoutMetrics(input: WorkflowExecutionInput): Promise<WorkflowExecutionOutput> {
    // 1. Load workflow
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: input.workflowId },
    });

    if (!workflow) {
      throw new Error(`Workflow not found: ${input.workflowId}`);
    }

    if (workflow.status !== 'ACTIVE') {
      throw new Error(`Workflow is not active: ${workflow.status}`);
    }

    // 2. Normalize camelCase types to UPPERCASE and validate
    const definition = normalizeDefinitionForBackend(workflow.definition) as WorkflowDefinition;
    const validationResult = this.validator.validate(definition);
    if (!validationResult.valid) {
      throw new Error(
        `Workflow validation failed: ${validationResult.errors.map((e) => e.message).join(', ')}`
      );
    }

    // 3. Create execution record
    const execution = await this.prisma.workflowExecution.create({
      data: {
        workflowId: workflow.id,
        status: 'RUNNING',
        input: input.input || {},
        startedAt: new Date(),
      },
    });

    const context: ExecutionContext = {
      executionId: execution.id,
      workflowId: workflow.id,
      tenantId: input.context.tenantId,
      userId: input.context.userId,
      input: input.input || {},
      variables: {},
    };

    try {
      // 4. Execute workflow
      const result = await this.executeWorkflow(definition, context);

      // 5. Update execution record
      await this.prisma.workflowExecution.update({
        where: { id: execution.id },
        data: {
          status: result.success ? 'COMPLETED' : 'FAILED',
          output: result.output,
          error: result.error,
          completedAt: new Date(),
        },
      });

      return result;
    } catch (error) {
      // Handle unexpected errors
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      await this.prisma.workflowExecution.update({
        where: { id: execution.id },
        data: {
          status: 'FAILED',
          error: errorMessage,
          completedAt: new Date(),
        },
      });

      return {
        success: false,
        error: errorMessage,
        executedNodes: [],
      };
    }
  }

  /**
   * Executes the workflow definition
   */
  private async executeWorkflow(
    definition: WorkflowDefinition,
    context: ExecutionContext,
  ): Promise<WorkflowExecutionOutput> {
    const executedNodes: string[] = [];
    const nodeMap = new Map<string, WorkflowNode>();
    const edgeMap = new Map<string, WorkflowEdge[]>();

    // Build node and edge maps
    definition.nodes.forEach((node) => {
      nodeMap.set(node.id, node);
    });

    definition.edges.forEach((edge) => {
      const edges = edgeMap.get(edge.source) || [];
      edges.push(edge);
      edgeMap.set(edge.source, edges);
    });

    // Find trigger nodes
    const triggerNodes = definition.nodes.filter((n) => n.type === 'TRIGGER');
    if (triggerNodes.length === 0) {
      return {
        success: false,
        error: 'No trigger nodes found',
        executedNodes: [],
      };
    }

    // Start execution from the first trigger node
    const startNode = triggerNodes[0];
    const queue: string[] = [startNode.id];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      
      // Prevent infinite loops
      if (visited.has(nodeId)) {
        continue;
      }
      visited.add(nodeId);

      const node = nodeMap.get(nodeId);
      if (!node) {
        continue;
      }

      // Execute node
      const result = await this.executeNode(node, context);
      executedNodes.push(nodeId);

      if (!result.success) {
        return {
          success: false,
          error: result.error,
          errorCode: result.errorCode,
          executedNodes,
        };
      }

      // Store node output in context variables
      context.variables[nodeId] = result.output;

      // Determine next nodes
      const nextNodeIds = result.nextNodeIds.length > 0
        ? result.nextNodeIds
        : this.getNextNodeIds(nodeId, edgeMap, result.output);

      queue.push(...nextNodeIds);
    }

    return {
      success: true,
      output: context.variables,
      executedNodes,
    };
  }

  /**
   * Executes a single node
   */
  private async executeNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    try {
      // Log node start
      await this.prisma.workflowExecutionLog.create({
        data: {
          executionId: context.executionId,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: mapNodeTypeToLogType(node.type),
          status: 'started',
          input: context.variables,
          timestamp: new Date(),
        },
      });

      let result: NodeExecutionResult;

      // Check if this is a platform integration node (preserved in data.originalType by the type-mapper)
      const originalType = (node as any).data?.originalType as string | undefined;
      const integrationTypes = ['whatsappMessage', 'telegramMessage', 'googleCalendar', 'platformEmail', 'instagramMessage'];
      if (originalType && integrationTypes.includes(originalType)) {
        const integrationResult = await this.executeIntegrationNode(node, context, originalType);
        const duration = Date.now() - startTime;
        await this.prisma.workflowExecutionLog.create({
          data: {
            executionId: context.executionId,
            nodeId: node.id,
            nodeName: node.name,
            nodeType: mapNodeTypeToLogType(node.type),
            status: integrationResult.success ? 'completed' : 'failed',
            input: context.variables,
            output: integrationResult.output,
            error: integrationResult.error,
            duration,
            timestamp: new Date(),
          },
        });
        return integrationResult;
      }

      // Execute based on node type
      const nodeType = node.type as string;
      switch (nodeType) {
        case 'TRIGGER':
          result = await this.executeTriggerNode(node, context);
          break;
        case 'ACTION':
          result = await this.executeActionNode(node, context);
          break;
        case 'SCRIPT_TASK':
          result = await this.executeScriptNode(node, context);
          break;
        case 'USER_TASK':
          result = await this.executeUserTaskNode(node, context);
          break;
        case 'CONDITION':
          result = await this.executeConditionNode(node, context);
          break;
        case 'DELAY':
          result = await this.executeDelayNode(node, context);
          break;
        case 'WEBHOOK':
          result = await this.executeWebhookNode(node, context);
          break;
        case 'EMAIL':
          result = await this.executeEmailNode(node, context);
          break;
        case 'NOTIFICATION':
          result = await this.executeNotificationNode(node, context);
          break;
        case 'PLUGIN':
          result = await this.executePluginNode(node, context);
          break;
        case 'END':
        case 'ERROR_END':
        case 'TERMINATE_END':
          result = await this.executeEndNode(node, context);
          break;
        default:
          result = {
            success: false,
            error: `Unknown node type: ${(node as any).type}`,
            nextNodeIds: [],
          };
      }

      const duration = Date.now() - startTime;

      // Log node completion
      await this.prisma.workflowExecutionLog.create({
        data: {
          executionId: context.executionId,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: mapNodeTypeToLogType(node.type),
          status: result.success ? 'completed' : 'failed',
          input: context.variables,
          output: result.output,
          error: result.errorCode
            ? `${result.error} [${result.errorCode}]`
            : result.error,
          duration,
          timestamp: new Date(),
        },
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Log node failure
      await this.prisma.workflowExecutionLog.create({
        data: {
          executionId: context.executionId,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: mapNodeTypeToLogType(node.type),
          status: 'failed',
          input: context.variables,
          error: errorMessage,
          duration,
          timestamp: new Date(),
        },
      });

      return {
        success: false,
        error: errorMessage,
        nextNodeIds: [],
      };
    }
  }

  /**
   * Node execution implementations
   */
  private async executeTriggerNode(
    node: WorkflowNode,
    _context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    // Trigger nodes just pass through
    return {
      success: true,
      output: { triggered: true },
      nextNodeIds: [],
    };
  }

  private async executeEndNode(
    node: WorkflowNode,
    _context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'END' && node.type !== 'ERROR_END' && node.type !== 'TERMINATE_END') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const endedWithError = node.type === 'ERROR_END';

    return {
      success: !endedWithError,
      output: {
        endType: node.type,
      },
      nextNodeIds: [],
    };
  }

  private async executeActionNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'ACTION') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;

    try {
      // Implement action logic based on actionType
      switch (config.actionType) {
        case 'CREATE_TASK':
          return await this.createTask(config, context);
        
        case 'UPDATE_LEAD':
          return await this.updateLead(config, context);
        
        case 'UPDATE_DEAL':
          return await this.updateDeal(config, context);
        
        case 'SEND_WEBHOOK':
          // Reuse webhook logic
          return await this.sendWebhook(config, context);
        
        case 'CUSTOM':
          // Execute custom script (sandboxed)
          return await this.executeCustomScript(config, context);
        
        default:
          return {
            success: false,
            error: `Unsupported action type: ${config.actionType}`,
            nextNodeIds: [],
          };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Action execution failed',
        nextNodeIds: [],
      };
    }
  }

  /**
   * Action implementations
   */
  private async createTask(config: any, context: ExecutionContext): Promise<NodeExecutionResult> {
    const fields = this.replaceVariables(config.fields || {}, context);
    
    const task = await this.prisma.task.create({
      data: {
        title: fields.title || 'New Task',
        description: fields.description,
        status: fields.status || 'TODO',
        priority: fields.priority || 'MEDIUM',
        dueDate: fields.dueDate ? new Date(fields.dueDate) : undefined,
        // Prisma Task model uses assigneeId (optional)
        assigneeId: fields.assigneeId || fields.assignedToId || context.userId,
        tenantId: context.tenantId,
        // Allow linking to other entities if provided
        leadId: fields.leadId,
        dealId: fields.dealId,
        pipelineStageId: fields.pipelineStageId,
        slaHours: fields.slaHours,
      },
    });

    return {
      success: true,
      output: { taskId: task.id, task },
      nextNodeIds: [],
    };
  }

  private async updateLead(config: any, context: ExecutionContext): Promise<NodeExecutionResult> {
    const fields = this.replaceVariables(config.fields || {}, context);
    const leadId = fields.leadId || context.input.leadId;

    if (!leadId) {
      return {
        success: false,
        error: 'Lead ID is required',
        nextNodeIds: [],
      };
    }

    const lead = await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        ...fields,
        updatedAt: new Date(),
      },
    });

    return {
      success: true,
      output: { leadId: lead.id, lead },
      nextNodeIds: [],
    };
  }

  private async updateDeal(config: any, context: ExecutionContext): Promise<NodeExecutionResult> {
    const fields = this.replaceVariables(config.fields || {}, context);
    const dealId = fields.dealId || context.input.dealId;

    if (!dealId) {
      return {
        success: false,
        error: 'Deal ID is required',
        nextNodeIds: [],
      };
    }

    await updateDealWithHistory(this.prisma, dealId, {
      ...fields,
      updatedAt: new Date(),
    }, context.userId);
    const dealRecord = await this.prisma.deal.findUniqueOrThrow({ where: { id: dealId } });
    const deal = { ...dealRecord, value: dealRecord.value.toString() };

    return {
      success: true,
      output: { dealId: deal.id, deal },
      nextNodeIds: [],
    };
  }

  private async sendWebhook(config: any, context: ExecutionContext): Promise<NodeExecutionResult> {
    try {
      const url = this.replaceVariables(config.url, context);
      const method = config.method || 'POST';
      const body = this.replaceVariables(config.body || {}, context);

      const response = await axios({
        method,
        url,
        data: body,
        headers: {
          'Content-Type': 'application/json',
          ...config.headers,
        },
        timeout: config.timeout || 30000,
      });

      return {
        success: true,
        output: {
          statusCode: response.status,
          responseData: response.data,
        },
        nextNodeIds: [],
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Webhook failed',
        nextNodeIds: [],
      };
    }
  }

  private async executeCustomScript(config: any, context: ExecutionContext): Promise<NodeExecutionResult> {
    // For security, custom scripts should be sandboxed
    // This is a simplified implementation
    try {
      const script = config.customScript;
      if (!script) {
        return {
          success: false,
          error: 'No custom script provided',
          nextNodeIds: [],
        };
      }

      // TODO: Implement proper sandboxing (e.g., using vm2 or isolated-vm)
      // For now, return a warning
      return {
        success: false,
        error: 'Custom scripts are not yet supported for security reasons',
        errorCode: WORKFLOW_EXECUTOR_ERRORS.CUSTOM_SCRIPT_UNSUPPORTED,
        nextNodeIds: [],
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Script execution failed',
        nextNodeIds: [],
      };
    }
  }

  private async executeConditionNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'CONDITION') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;
    const { conditions, logic } = config;

    // Evaluate conditions
    const results = conditions.map((condition) => {
      const value = this.resolveValue(condition.field, context);
      return this.evaluateCondition(value, condition.operator, condition.value);
    });

    // Apply logic
    const conditionMet = logic === 'AND'
      ? results.every((r) => r)
      : results.some((r) => r);

    return {
      success: true,
      output: { conditionMet },
      nextNodeIds: [], // Will be determined by edge conditions
    };
  }

  private async executeDelayNode(
    node: WorkflowNode,
    _context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'DELAY') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;

    if (config.delayType === 'FIXED' && config.duration) {
      // Convert to milliseconds based on unit
      const multipliers = {
        SECONDS: 1000,
        MINUTES: 60000,
        HOURS: 3600000,
        DAYS: 86400000,
      };
      const ms = config.duration * (multipliers[config.unit || 'SECONDS'] || 1000);
      await new Promise((resolve) => setTimeout(resolve, ms));
    }

    return {
      success: true,
      output: { delayed: true },
      nextNodeIds: [],
    };
  }

  private async executeScriptNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'SCRIPT_TASK') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const config = node.config || {};
    const code = (config.code || config.script || '').trim();

    if (!code) {
      return {
        success: false,
        error: 'Script node has no executable code',
        nextNodeIds: [],
      };
    }

    const scriptResult = await this.sandbox.runScript(
      code,
      context.input,
      context.variables,
      { timeoutMs: config.timeoutMs || 1500 },
    );

    if (!scriptResult.success) {
      return {
        success: false,
        error: scriptResult.error || 'Script execution failed',
        output: { logs: scriptResult.logs },
        nextNodeIds: [],
      };
    }

    if (scriptResult.result && typeof scriptResult.result === 'object') {
      Object.assign(context.variables, scriptResult.result);
    }

    return {
      success: true,
      output: scriptResult.result,
      nextNodeIds: [],
    };
  }

  private async executeWebhookNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'WEBHOOK') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;

    try {
      // Prepare request configuration
      const requestConfig: AxiosRequestConfig = {
        method: config.method,
        url: config.url,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Ciberforge-Workflow/1.0',
          ...config.headers,
        },
        timeout: config.timeout || 30000, // Default 30s timeout
      };

      // Add body for methods that support it
      if (['POST', 'PUT', 'PATCH'].includes(config.method)) {
        // Replace variables in body
        requestConfig.data = this.replaceVariables(config.body || {}, context);
      }

      // Make HTTP request
      const response = await axios(requestConfig);

      return {
        success: true,
        output: {
          webhookSent: true,
          url: config.url,
          method: config.method,
          statusCode: response.status,
          statusText: response.statusText,
          responseData: response.data,
          responseHeaders: response.headers,
        },
        nextNodeIds: [],
      };
    } catch (error: any) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status || 'no response';
        return {
          success: false,
          error: `Webhook failed: ${error.message} (${status})`,
          nextNodeIds: [],
        };
      }
      const errorMessage = error instanceof Error ? error.message : 'Webhook failed';
      return {
        success: false,
        error: errorMessage,
        nextNodeIds: [],
      };
    }
  }

  private async executeEmailNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'EMAIL') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;

    try {
      // Replace variables in email fields
      const to = this.replaceVariables(config.to, context);
      const subject = this.replaceVariables(config.subject, context);
      const body = this.replaceVariables(config.body, context);
      const cc = config.cc ? this.replaceVariables(config.cc, context) : undefined;
      const bcc = config.bcc ? this.replaceVariables(config.bcc, context) : undefined;

      // Normalize recipients to arrays
      const toArray = Array.isArray(to) ? to : [to];
      const ccArray = cc ? (Array.isArray(cc) ? cc : [cc]) : [];
      const bccArray = bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : [];

      const result = await this.resendProvider.send({
        to: toArray,
        subject,
        html: body,
        cc: ccArray.length > 0 ? ccArray : undefined,
        bcc: bccArray.length > 0 ? bccArray : undefined,
      });

      return {
        success: result.success,
        output: {
          emailSent: result.success,
          emailId: result.messageId || `email-${Date.now()}`,
          to: toArray,
          cc: ccArray,
          bcc: bccArray,
          subject,
          sentAt: new Date().toISOString(),
        },
        nextNodeIds: [],
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Email sending failed',
        nextNodeIds: [],
      };
    }
  }

  private async executeNotificationNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    if (node.type !== 'NOTIFICATION') {
      return { success: false, error: 'Invalid node type', nextNodeIds: [] };
    }

    const { config } = node;

    try {
      // Replace variables in notification fields
      const message = this.replaceVariables(config.message, context);
      const title = config.title ? this.replaceVariables(config.title, context) : undefined;

      // Determine recipient
      let recipientId: string | undefined;
      if (config.recipientType === 'USER') {
        recipientId = config.recipientId || context.userId;
      } else if (config.recipientType === 'CUSTOM') {
        recipientId = config.recipientId;
      }

      if (!recipientId && config.recipientType !== 'ROLE') {
        return {
          success: false,
          error: 'Recipient ID is required for USER or CUSTOM notification types',
          nextNodeIds: [],
        };
      }

      // Only IN_APP is currently supported. PUSH/SMS delivery is out of scope.
      if (config.notificationType !== 'IN_APP') {
        return {
          success: false,
          error: `Notification channel ${config.notificationType} is not yet supported`,
          errorCode: WORKFLOW_EXECUTOR_ERRORS.NOTIFICATION_CHANNEL_UNSUPPORTED,
          nextNodeIds: [],
        };
      }

      if (!recipientId) {
        return {
          success: false,
          error: 'Recipient ID is required to persist an IN_APP notification',
          nextNodeIds: [],
        };
      }

      // The Notification model has no executionId/nodeId natural key, so
      // idempotency relies on the executor's node-once semantics: each node
      // executes at most once per run (guarded by the `visited` set).
      const notification = await this.prisma.notification.create({
        data: {
          tenantId: context.tenantId,
          userId: recipientId,
          type: 'JOB_FAILED',
          title: title || 'Workflow notification',
          message,
          metadata: {
            workflowId: context.workflowId,
            executionId: context.executionId,
            nodeId: node.id,
            notificationType: config.notificationType,
            recipientType: config.recipientType,
            ...(config.metadata || {}),
          },
        },
      });

      return {
        success: true,
        output: {
          notificationSent: true,
          notificationId: notification.id,
          type: config.notificationType,
          recipientType: config.recipientType,
          recipientId,
          message,
          title,
          sentAt: new Date().toISOString(),
        },
        nextNodeIds: [],
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Notification sending failed',
        nextNodeIds: [],
      };
    }
  }

  /**
   * Helper methods
   */
  private getNextNodeIds(
    nodeId: string,
    edgeMap: Map<string, WorkflowEdge[]>,
    nodeOutput: any,
  ): string[] {
    const edges = edgeMap.get(nodeId) || [];
    
    // For condition nodes, filter by condition
    if (nodeOutput?.conditionMet !== undefined) {
      const conditionValue = nodeOutput.conditionMet ? 'true' : 'false';
      return edges
        .filter((e) => !e.condition || e.condition === conditionValue)
        .map((e) => e.target);
    }

    return edges.map((e) => e.target);
  }

  private resolveValue(field: string, context: ExecutionContext): any {
    // Support dot notation for nested values
    const parts = field.split('.');
    let value: any = context.variables;

    for (const part of parts) {
      if (value && typeof value === 'object') {
        value = value[part];
      } else {
        return undefined;
      }
    }

    return value;
  }

  private evaluateCondition(value: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'equals':
        return value === expected;
      case 'notEquals':
        return value !== expected;
      case 'contains':
        return String(value).includes(String(expected));
      case 'greaterThan':
        return Number(value) > Number(expected);
      case 'lessThan':
        return Number(value) < Number(expected);
      case 'in':
        return Array.isArray(expected) && expected.includes(value);
      case 'notIn':
        return Array.isArray(expected) && !expected.includes(value);
      default:
        return false;
    }
  }

  /**
   * Replaces variables in a string or object with values from context
   * Supports {{variable.path}} syntax
   */
  private replaceVariables(data: any, context: ExecutionContext): any {
    if (typeof data === 'string') {
      // Replace {{variable}} patterns
      return data.replace(/\{\{([^}]+)\}\}/g, (_, path) => {
        const value = this.resolveValue(path.trim(), context);
        return value !== undefined ? String(value) : '';
      });
    }

    if (Array.isArray(data)) {
      return data.map((item) => this.replaceVariables(item, context));
    }

    if (data && typeof data === 'object') {
      const result: Record<string, any> = {};
      for (const [key, value] of Object.entries(data)) {
        result[key] = this.replaceVariables(value, context);
      }
      return result;
    }

    return data;
  }

  /**
   * Epic 5: Human-in-the-Loop - Execute USER_TASK node
   * Pauses workflow execution and creates a user task
   */
  private async executeUserTaskNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    const config = node.config as any;

    try {
      // Create user task with assignee and workflow info
      const userTask = await this.prisma.workflowUserTask.create({
        data: {
          executionId: context.executionId,
          nodeId: node.id,
          nodeName: node.name,
          status: 'PENDING',
          assignedTo: config.assignedTo || null,
          title: this.replaceVariables(config.title || node.name, context),
          description: this.replaceVariables(config.description || '', context),
          formData: config.formData || null,
          dueDate: config.dueDate ? new Date(config.dueDate) : null,
        },
        include: {
          assignee: {
            select: {
              email: true,
            },
          },
          execution: {
            include: {
              workflow: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });

      // Send email notification to assignee
      if (userTask.assignedTo && userTask.assignee?.email) {
        try {
          const baseUrl = process.env.APP_URL || 'http://localhost:3000';
          await this.emailService.sendTaskAssignedEmail(
            {
              title: userTask.title,
              description: userTask.description || undefined,
              workflowName: userTask.execution.workflow.name,
              dueDate: userTask.dueDate || undefined,
              taskUrl: `${baseUrl}/workflows/tasks/${userTask.id}`,
            },
            userTask.assignee.email,
          );
        } catch (emailError: unknown) {
          const message = emailError instanceof Error ? emailError.message : 'Unknown error';
          this.logger.error('Failed to send task assignment email', message);
          // Don't fail the task creation if email fails
        }
      }

      // Pause workflow execution
      await this.prisma.workflowExecution.update({
        where: { id: context.executionId },
        data: { status: 'PAUSED' },
      });

      return {
        success: true,
        output: {
          userTaskId: userTask.id,
          status: 'PAUSED',
          message: 'Workflow paused waiting for user task completion',
        },
        nextNodeIds: [], // No next nodes until task is completed
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create user task',
        nextNodeIds: [],
      };
    }
  }

  private async executePluginNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<NodeExecutionResult> {
    const config = node.config as any;
    const pluginId = config.pluginId;

    if (!pluginId) {
      return {
        success: false,
        error: 'Plugin ID not specified in node configuration',
        nextNodeIds: [],
      };
    }

    try {
      const result = await this.pluginRegistry.executePlugin(pluginId, {
        nodeId: node.id,
        executionId: context.executionId,
        workflowId: context.workflowId,
        tenantId: context.tenantId,
        userId: context.userId,
        input: config.input || {},
        variables: context.variables,
        config: config.pluginConfig || {},
      });

      return {
        success: result.success,
        output: result.output,
        error: result.error,
        nextNodeIds: [],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: `Plugin execution failed: ${message}`,
        nextNodeIds: [],
      };
    }
  }

  /**
   * Executes a platform integration node (WhatsApp, Telegram, Calendar, Email)
   */
  private async executeIntegrationNode(
    node: WorkflowNode,
    context: ExecutionContext,
    originalType: string,
  ): Promise<NodeExecutionResult> {
    const config = node.config as any;

    try {
      switch (originalType) {
        case 'whatsappMessage': {
          if (!this.whatsAppConnector) {
            return { success: false, error: 'WhatsApp integration not configured', nextNodeIds: [] };
          }
          const result = await this.whatsAppConnector.sendMessage({
            tenantId: context.tenantId,
            to: config.to || '',
            text: config.message || '',
          });
          return {
            success: result.success,
            output: { messageId: result.messageId, sent: result.success },
            error: result.error,
            nextNodeIds: [],
          };
        }

        case 'telegramMessage': {
          if (!this.telegramConnector) {
            return { success: false, error: 'Telegram integration not configured', nextNodeIds: [] };
          }
          const result = await this.telegramConnector.sendMessage({
            tenantId: context.tenantId,
            chatId: config.chatId || '',
            text: config.message || '',
            parseMode: config.parseMode || undefined,
          });
          return {
            success: result.success,
            output: { messageId: result.messageId, sent: result.success },
            error: result.error,
            nextNodeIds: [],
          };
        }

        case 'googleCalendar': {
          if (!this.calendarService) {
            return { success: false, error: 'Calendar integration not configured', nextNodeIds: [] };
          }
          const action = config.action || 'checkAvailability';
          switch (action) {
            case 'checkAvailability': {
              const slots = await this.calendarService.getAvailableSlotsForBot({
                tenantId: context.tenantId,
                serviceId: config.serviceId,
                fromDate: config.fromDate ? new Date(config.fromDate) : undefined,
                days: config.days ? Number(config.days) : undefined,
              });
              return { success: true, output: slots, nextNodeIds: [] };
            }
            case 'createBooking': {
              const booking = await this.calendarService.createBookingFromBot({
                tenantId: context.tenantId,
                serviceId: config.serviceId,
                resourceId: config.resourceId || '',
                slotStart: config.date ? new Date(config.date) : new Date(),
                customerName: config.customerName,
                customerEmail: config.customerEmail,
                customerPhone: config.customerPhone,
              });
              return { success: true, output: booking, nextNodeIds: [] };
            }
            case 'cancelBooking': {
              await this.calendarService.cancelBooking({
                tenantId: context.tenantId,
                bookingId: config.bookingId || '',
              });
              return { success: true, output: { cancelled: true }, nextNodeIds: [] };
            }
            default:
              return { success: false, error: `Unknown calendar action: ${action}`, nextNodeIds: [] };
          }
        }

        case 'platformEmail': {
          const sent = await this.emailService.sendEmail({
            to: [config.to || ''],
            subject: config.subject || '',
            html: config.body || '',
          });
          return { success: sent, output: { sent }, nextNodeIds: [] };
        }

        case 'instagramMessage':
          return {
            success: false,
            error: 'Instagram integration not yet available',
            errorCode: WORKFLOW_EXECUTOR_ERRORS.CHANNEL_INSTAGRAM_UNSUPPORTED,
            nextNodeIds: [],
          };

        default:
          return { success: false, error: `Unknown integration type: ${originalType}`, nextNodeIds: [] };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Integration execution failed',
        nextNodeIds: [],
      };
    }
  }
}
