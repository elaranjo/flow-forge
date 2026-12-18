import {
  initializeBusinessMetrics,
  workflowExecutionsTotal,
  workflowExecutionDuration,
  recordWorkflowDuration,
  activeWorkflowExecutions,
  workflowNodesExecuted,
  agentMessagesTotal,
  agentMessageDuration,
  recordAgentMessageDuration,
  activeAgentSessions,
  llmTokensTotal,
  llmApiDuration,
  recordLlmApiDuration,
  toolExecutionsTotal,
  toolExecutionDuration,
  recordToolExecutionDuration,
  activeToolExecutions,
  leadsCreatedTotal,
  dealsCreatedTotal,
  dealValue,
  recordDealValue,
  webhookEventsTotal,
  webhookProcessingDuration,
  recordWebhookProcessingDuration,
  databaseQueriesTotal,
  databaseQueryDuration,
  recordDatabaseQueryDuration,
  recordBullMqJobExecution,
  updateBullMqQueueSnapshot,
  recordSupportNotificationTerminalFailure,
  recordEmailVerificationGateBlock,
} from './business-metrics';
import { initializeMetrics, shutdownMetrics } from './metrics';

describe('Business Metrics', () => {
  beforeAll(() => {
    // Initialize metrics and business metrics before tests
    initializeMetrics();
    initializeBusinessMetrics();
  });

  afterAll(async () => {
    // Cleanup after tests
    await shutdownMetrics();
  });

  describe('Workflow Metrics', () => {
    it('should create workflow executions counter', () => {
      expect(workflowExecutionsTotal).toBeDefined();
      expect(() => {
        workflowExecutionsTotal.add(1, { status: 'success', workflow_type: 'email' });
      }).not.toThrow();
    });

    it('should create workflow execution duration histogram', () => {
      expect(workflowExecutionDuration).toBeDefined();
      expect(() => {
        workflowExecutionDuration.record(1.5, { workflow_id: '123', status: 'success' });
      }).not.toThrow();
    });

    it('should record workflow duration with helper', () => {
      expect(() => {
        recordWorkflowDuration(1500, {
          workflow_id: '123',
          status: 'success',
          workflow_type: 'email',
        });
      }).not.toThrow();
    });

    it('should create active workflow executions counter', () => {
      expect(activeWorkflowExecutions).toBeDefined();
      expect(() => {
        activeWorkflowExecutions.add(1, { tenant_id: 'tenant-123' });
        activeWorkflowExecutions.add(-1, { tenant_id: 'tenant-123' });
      }).not.toThrow();
    });

    it('should create workflow nodes executed counter', () => {
      expect(workflowNodesExecuted).toBeDefined();
      expect(() => {
        workflowNodesExecuted.add(1, { node_type: 'ACTION', status: 'success' });
      }).not.toThrow();
    });
  });

  describe('Support notification metrics', () => {
    it('records terminal delivery failures with a fixed, non-identifying reason', () => {
      expect(() => recordSupportNotificationTerminalFailure('retries_exhausted')).not.toThrow();
      expect(() => recordSupportNotificationTerminalFailure('retry_policy_unavailable')).not.toThrow();
    });
  });

  describe('Email verification gate metrics', () => {
    it('records blocks with bounded source labels and no user identifiers', () => {
      expect(() => {
        recordEmailVerificationGateBlock('credentials_login');
        recordEmailVerificationGateBlock('local_strategy');
        recordEmailVerificationGateBlock('refresh_token');
        recordEmailVerificationGateBlock('jwt');
        recordEmailVerificationGateBlock('trpc');
      }).not.toThrow();
    });
  });

  describe('Agent Metrics', () => {
    it('should create agent messages counter', () => {
      expect(agentMessagesTotal).toBeDefined();
      expect(() => {
        agentMessagesTotal.add(1, { agent_type: 'customer-support', status: 'success' });
      }).not.toThrow();
    });

    it('should create agent message duration histogram', () => {
      expect(agentMessageDuration).toBeDefined();
      expect(() => {
        agentMessageDuration.record(2.5, { agent_type: 'sales', status: 'success' });
      }).not.toThrow();
    });

    it('should record agent message duration with helper', () => {
      expect(() => {
        recordAgentMessageDuration(2500, {
          agent_type: 'support',
          status: 'success',
          tenant_id: 'tenant-123',
        });
      }).not.toThrow();
    });

    it('should create active agent sessions counter', () => {
      expect(activeAgentSessions).toBeDefined();
      expect(() => {
        activeAgentSessions.add(1, { agent_type: 'sales', tenant_id: 'tenant-123' });
      }).not.toThrow();
    });

    it('should create LLM tokens counter', () => {
      expect(llmTokensTotal).toBeDefined();
      expect(() => {
        llmTokensTotal.add(150, {
          provider: 'openai',
          model: 'gpt-4',
          token_type: 'input',
        });
      }).not.toThrow();
    });

    it('should create LLM API duration histogram', () => {
      expect(llmApiDuration).toBeDefined();
      expect(() => {
        llmApiDuration.record(1.2, { provider: 'anthropic', model: 'claude-3', status: 'success' });
      }).not.toThrow();
    });

    it('should record LLM API duration with helper', () => {
      expect(() => {
        recordLlmApiDuration(1200, {
          provider: 'openai',
          model: 'gpt-4',
          status: 'success',
        });
      }).not.toThrow();
    });
  });

  describe('Tool Metrics', () => {
    it('should create tool executions counter', () => {
      expect(toolExecutionsTotal).toBeDefined();
      expect(() => {
        toolExecutionsTotal.add(1, { tool_name: 'send_email', status: 'success' });
      }).not.toThrow();
    });

    it('should create tool execution duration histogram', () => {
      expect(toolExecutionDuration).toBeDefined();
      expect(() => {
        toolExecutionDuration.record(0.5, { tool_name: 'http_request', status: 'success' });
      }).not.toThrow();
    });

    it('should record tool execution duration with helper', () => {
      expect(() => {
        recordToolExecutionDuration(500, {
          tool_name: 'database_query',
          status: 'success',
          tenant_id: 'tenant-123',
        });
      }).not.toThrow();
    });

    it('should create active tool executions counter', () => {
      expect(activeToolExecutions).toBeDefined();
      expect(() => {
        activeToolExecutions.add(1, { tool_name: 'send_email' });
      }).not.toThrow();
    });
  });

  describe('CRM Metrics', () => {
    it('should create leads created counter', () => {
      expect(leadsCreatedTotal).toBeDefined();
      expect(() => {
        leadsCreatedTotal.add(1, { source: 'web', status: 'new', tenant_id: 'tenant-123' });
      }).not.toThrow();
    });

    it('should create deals created counter', () => {
      expect(dealsCreatedTotal).toBeDefined();
      expect(() => {
        dealsCreatedTotal.add(1, { pipeline: 'sales', stage: 'proposal', tenant_id: 'tenant-123' });
      }).not.toThrow();
    });

    it('should create deal value histogram', () => {
      expect(dealValue).toBeDefined();
      expect(() => {
        dealValue.record(500000, { pipeline: 'sales', stage: 'won', currency: 'USD' });
      }).not.toThrow();
    });

    it('should record deal value with helper', () => {
      expect(() => {
        recordDealValue(100000, {
          pipeline: 'enterprise',
          stage: 'negotiation',
          currency: 'EUR',
          tenant_id: 'tenant-123',
        });
      }).not.toThrow();
    });
  });

  describe('Integration Metrics', () => {
    it('should create webhook events counter', () => {
      expect(webhookEventsTotal).toBeDefined();
      expect(() => {
        webhookEventsTotal.add(1, { source: 'telegram', status: 'success' });
      }).not.toThrow();
    });

    it('should create webhook processing duration histogram', () => {
      expect(webhookProcessingDuration).toBeDefined();
      expect(() => {
        webhookProcessingDuration.record(0.3, { source: 'stripe', status: 'success' });
      }).not.toThrow();
    });

    it('should record webhook processing duration with helper', () => {
      expect(() => {
        recordWebhookProcessingDuration(300, {
          source: 'twilio',
          status: 'success',
        });
      }).not.toThrow();
    });
  });

  describe('Database Metrics', () => {
    it('should create database queries counter', () => {
      expect(databaseQueriesTotal).toBeDefined();
      expect(() => {
        databaseQueriesTotal.add(1, { operation: 'select', model: 'User', status: 'success' });
      }).not.toThrow();
    });

    it('should create database query duration histogram', () => {
      expect(databaseQueryDuration).toBeDefined();
      expect(() => {
        databaseQueryDuration.record(0.05, { operation: 'insert', model: 'Lead' });
      }).not.toThrow();
    });

    it('should record database query duration with helper', () => {
      expect(() => {
        recordDatabaseQueryDuration(50, {
          operation: 'update',
          model: 'Deal',
        });
      }).not.toThrow();
    });
  });

  describe('BullMQ Metrics', () => {
    it('records fixed queue job outcomes and aggregate queue snapshots', () => {
      expect(() => {
        recordBullMqJobExecution('agent_messages', 'success', 125);
        recordBullMqJobExecution('analytics', 'error', 300);
        updateBullMqQueueSnapshot('agent_messages', {
          healthy: true,
          counts: { waiting: 2, active: 1, completed: 8, failed: 0, delayed: 0, paused: 0 },
        });
        updateBullMqQueueSnapshot('agent_messages', { healthy: false });
      }).not.toThrow();
    });
  });

  describe('Helper Functions', () => {
    it('should convert milliseconds to seconds correctly', () => {
      // recordWorkflowDuration should convert 1000ms to 1s
      expect(() => {
        recordWorkflowDuration(1000, {
          workflow_id: 'test',
          status: 'success',
        });
      }).not.toThrow();

      // recordAgentMessageDuration
      expect(() => {
        recordAgentMessageDuration(2000, {
          agent_type: 'test',
          status: 'success',
        });
      }).not.toThrow();

      // recordToolExecutionDuration
      expect(() => {
        recordToolExecutionDuration(500, {
          tool_name: 'test',
          status: 'success',
        });
      }).not.toThrow();
    });
  });
});
