/**
 * Test Helper Utilities
 *
 * Common utilities and fixtures for testing.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { prismaMock } from './prisma-mock';

/**
 * Create a test module with mocked PrismaService
 *
 * @example
 * ```typescript
 * const module = await createTestModule({
 *   providers: [MyService],
 * });
 * const service = module.get(MyService);
 * ```
 */
export async function createTestModule(config: {
  providers?: any[];
  imports?: any[];
  controllers?: any[];
}): Promise<TestingModule> {
  const module = await Test.createTestingModule({
    ...config,
    providers: [
      ...(config.providers || []),
      {
        provide: PrismaService,
        useValue: prismaMock,
      },
    ],
  }).compile();

  return module;
}

/**
 * Mock tenant ID for tests
 */
export const MOCK_TENANT_ID = 'tenant-test-123';

/**
 * Mock user ID for tests
 */
export const MOCK_USER_ID = 'user-test-123';

/**
 * Mock organization ID for tests
 */
export const MOCK_ORG_ID = 'org-test-123';

/**
 * Create mock date (2024-01-01 00:00:00)
 */
export const MOCK_DATE = new Date('2024-01-01T00:00:00.000Z');

/**
 * Create a mock Agent entity
 */
export function createMockAgent(overrides = {}) {
  return {
    id: 'agent-test-123',
    tenantId: MOCK_TENANT_ID,
    name: 'Test Agent',
    description: 'A test agent',
    status: 'DRAFT' as const,
    isDefault: false,
    systemPrompt: 'You are a helpful assistant',
    modelProvider: 'anthropic' as const,
    modelName: 'claude-3-opus-20240229',
    temperature: 0.7,
    maxTokens: 4096,
    createdAt: MOCK_DATE,
    updatedAt: MOCK_DATE,
    createdBy: MOCK_USER_ID,
    ...overrides,
  };
}

/**
 * Create a mock Lead entity
 */
export function createMockLead(overrides = {}) {
  return {
    id: 'lead-test-123',
    tenantId: MOCK_TENANT_ID,
    name: 'John Doe',
    email: 'john@example.com',
    phone: '+1234567890',
    status: 'NEW' as const,
    createdAt: MOCK_DATE,
    updatedAt: MOCK_DATE,
    ...overrides,
  };
}

/**
 * Create a mock Conversation entity
 */
export function createMockConversation(overrides = {}) {
  return {
    id: 'conv-test-123',
    tenantId: MOCK_TENANT_ID,
    leadId: 'lead-test-123',
    channel: 'inbox' as const,
    status: 'OPEN' as const,
    createdAt: MOCK_DATE,
    updatedAt: MOCK_DATE,
    ...overrides,
  };
}

/**
 * Create a mock Message entity
 */
export function createMockMessage(overrides = {}) {
  return {
    id: 'msg-test-123',
    conversationId: 'conv-test-123',
    content: 'Hello, how can I help?',
    role: 'user' as const,
    createdAt: MOCK_DATE,
    ...overrides,
  };
}

/**
 * Create a mock AgentExecution entity
 */
export function createMockAgentExecution(overrides = {}) {
  return {
    id: 'exec-test-123',
    agentId: 'agent-test-123',
    tenantId: MOCK_TENANT_ID,
    conversationId: 'conv-test-123',
    status: 'SUCCESS' as const,
    startedAt: MOCK_DATE,
    completedAt: MOCK_DATE,
    durationMs: 1000,
    tokenUsage: 500,
    cost: 0.01,
    ...overrides,
  };
}
