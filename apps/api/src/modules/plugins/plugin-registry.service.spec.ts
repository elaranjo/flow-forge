import { Test, TestingModule } from '@nestjs/testing';
import { PluginRegistryService } from './plugin-registry.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PluginCategory, type Plugin } from './plugin.types';

describe('PluginRegistryService', () => {
  let service: PluginRegistryService;
  let prisma: any;

  const samplePlugin: Plugin = {
    metadata: {
      id: 'slack-notifier',
      name: 'Slack Notifier',
      version: '1.0.0',
      description: 'Sends notifications to Slack',
      author: 'FlowForge',
      category: PluginCategory.NOTIFICATION,
    },
    config: {
      schema: {
        webhookUrl: { type: 'string', label: 'Webhook URL' },
      },
    },
    validate: (config: any) => {
      if (!config.webhookUrl) return 'webhookUrl is required';
      return true;
    },
    execute: jest.fn().mockResolvedValue({ success: true, data: { delivered: true } }),
  };

  beforeEach(async () => {
    const mockPrisma = {
      workflowPlugin: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PluginRegistryService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<PluginRegistryService>(PluginRegistryService);
    prisma = module.get(PrismaService);
  });

  describe('Plugin lifecycle & registration', () => {
    it('should register and retrieve a plugin', () => {
      service.registerPlugin(samplePlugin);
      const plugin = service.getPlugin('slack-notifier');
      expect(plugin?.metadata.name).toBe('Slack Notifier');
    });

    it('should throw error when registering duplicate plugin id', () => {
      service.registerPlugin(samplePlugin);
      expect(() => service.registerPlugin(samplePlugin)).toThrow(
        'Plugin slack-notifier is already registered',
      );
    });

    it('should unregister a plugin', () => {
      service.registerPlugin(samplePlugin);
      service.unregisterPlugin('slack-notifier');
      expect(service.getPlugin('slack-notifier')).toBeUndefined();
    });
  });

  describe('installPlugin', () => {
    it('should validate configuration and create installed record in database', async () => {
      service.registerPlugin(samplePlugin);
      prisma.workflowPlugin.create.mockResolvedValue({
        id: 'inst-1',
        pluginId: 'slack-notifier',
        tenantId: 'tenant-1',
        config: { webhookUrl: 'https://hooks.example.com/services/abc' },
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const installed = await service.installPlugin({
        pluginId: 'slack-notifier',
        tenantId: 'tenant-1',
        config: { webhookUrl: 'https://hooks.example.com/services/abc' },
      });

      expect(installed.id).toBe('inst-1');
      expect(prisma.workflowPlugin.create).toHaveBeenCalled();
    });

    it('should reject installation when configuration validation fails', async () => {
      service.registerPlugin(samplePlugin);

      await expect(
        service.installPlugin({
          pluginId: 'slack-notifier',
          tenantId: 'tenant-1',
          config: {}, // missing webhookUrl
        }),
      ).rejects.toThrow('Plugin configuration validation failed: webhookUrl is required');
    });
  });

  describe('executePlugin', () => {
    it('should execute installed enabled plugin', async () => {
      service.registerPlugin(samplePlugin);
      prisma.workflowPlugin.findFirst.mockResolvedValue({
        id: 'inst-1',
        pluginId: 'slack-notifier',
        tenantId: 'tenant-1',
        config: { webhookUrl: 'https://hooks.example.com/services/abc' },
        enabled: true,
      });

      const result = await service.executePlugin('slack-notifier', {
        nodeId: 'node-1',
        executionId: 'exec-1',
        workflowId: 'wf-1',
        tenantId: 'tenant-1',
        input: { message: 'Deal closed!' },
        variables: {},
        config: { webhookUrl: 'https://hooks.example.com/services/abc' },
      });

      expect(result.success).toBe(true);
      expect(samplePlugin.execute).toHaveBeenCalled();
    });
  });
});
