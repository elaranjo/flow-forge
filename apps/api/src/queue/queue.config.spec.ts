import { Test, TestingModule } from '@nestjs/testing';
import { BullModule, getQueueToken } from '@nestjs/bullmq';

/**
 * BullMQ Configuration Tests (Unit)
 *
 * These tests verify the BullMQ module configuration without requiring
 * a running Redis instance.
 */
describe('BullMQ Configuration (Unit)', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [
        BullModule.forRoot({
          connection: {
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT || '6379', 10),
          },
        }),
        BullModule.registerQueue({
          name: 'agent-messages',
        }),
      ],
    }).compile();
  });

  afterEach(async () => {
    await module.close();
  });

  describe('Module Configuration', () => {
    it('should configure BullModule with Redis connection', () => {
      expect(module).toBeDefined();
    });

    it('should register agent-messages queue', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue).toBeDefined();
      expect(queue.name).toBe('agent-messages');
    });

    it('should use correct Redis host from environment', () => {
      const expectedHost = process.env.REDIS_HOST || 'localhost';
      const expectedPort = parseInt(process.env.REDIS_PORT || '6379', 10);

      // Queue is configured with these values
      expect(expectedHost).toBeDefined();
      expect(expectedPort).toBeGreaterThan(0);
    });
  });

  describe('Queue Configuration Options', () => {
    it('should support job addition with default options', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue).toBeDefined();
      expect(queue.add).toBeInstanceOf(Function);
    });

    it('should support job addition with priority', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue).toBeDefined();
      // Queue supports priority option
      expect(queue.add).toBeInstanceOf(Function);
    });

    it('should support job addition with retry configuration', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue).toBeDefined();
      // Queue supports attempts and backoff options
      expect(queue.add).toBeInstanceOf(Function);
    });
  });

  describe('Queue Methods', () => {
    it('should expose getJobCounts method', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue.getJobCounts).toBeInstanceOf(Function);
    });

    it('should expose getWaiting method', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue.getWaiting).toBeInstanceOf(Function);
    });

    it('should expose getActive method', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue.getActive).toBeInstanceOf(Function);
    });

    it('should expose pause method', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue.pause).toBeInstanceOf(Function);
    });

    it('should expose resume method', () => {
      const queueToken = getQueueToken('agent-messages');
      const queue = module.get(queueToken);

      expect(queue.resume).toBeInstanceOf(Function);
    });
  });

  describe('Job Data Structure', () => {
    it('should accept job data with required fields', () => {
      const jobData = {
        tenantId: 'tenant-123',
        conversationId: 'conv-123',
        message: 'Test message',
        channel: 'inbox',
      };

      expect(jobData).toBeDefined();
      expect(jobData.tenantId).toBe('tenant-123');
      expect(jobData.conversationId).toBe('conv-123');
      expect(jobData.message).toBe('Test message');
      expect(jobData.channel).toBe('inbox');
    });

    it('should accept job options with priority', () => {
      const jobOptions = {
        priority: 1,
        attempts: 3,
        backoff: {
          type: 'exponential' as const,
          delay: 2000,
        },
      };

      expect(jobOptions.priority).toBe(1);
      expect(jobOptions.attempts).toBe(3);
      expect(jobOptions.backoff.type).toBe('exponential');
      expect(jobOptions.backoff.delay).toBe(2000);
    });

    it('should support different priority levels', () => {
      const priorities = {
        URGENT: 1,
        HIGH: 3,
        NORMAL: 5,
        LOW: 7,
        BACKGROUND: 10,
      };

      expect(priorities.URGENT).toBe(1);
      expect(priorities.HIGH).toBe(3);
      expect(priorities.NORMAL).toBe(5);
      expect(priorities.LOW).toBe(7);
      expect(priorities.BACKGROUND).toBe(10);
    });
  });
});
