import { Test, TestingModule } from '@nestjs/testing';
import { AutomationsService } from './automations.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AutomationsService', () => {
  let service: AutomationsService;
  let prisma: any;

  const mockWorkflow = {
    id: 'auto-1',
    name: 'Auto move to WON',
    description: 'When deal converted, move stage',
    definition: {
      trigger: 'DEAL_STATUS_CHANGED',
      conditions: {},
      action: 'MOVE_TO_STAGE',
      actionData: { stageId: 'stage-won' },
    },
    status: 'ACTIVE',
    tenantId: 'tenant-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }),
      },
      workflow: {
        findMany: jest.fn(),
        findFirstOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutomationsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AutomationsService>(AutomationsService);
  });

  it('should list automations for tenant', async () => {
    prisma.workflow.findMany.mockResolvedValue([mockWorkflow]);

    const result = await service.list('tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('auto-1');
    expect(result[0].action).toBe('MOVE_TO_STAGE');
  });

  it('should create an automation with valid trigger and action', async () => {
    prisma.workflow.create.mockResolvedValue(mockWorkflow);

    const input = {
      name: 'Auto move to WON',
      trigger: 'DEAL_STATUS_CHANGED' as const,
      action: 'MOVE_TO_STAGE' as const,
      actionData: { stageId: 'stage-won' },
      enabled: true,
    };

    const result = await service.create(input, 'tenant-1');
    expect(result.id).toBe('auto-1');
    expect(prisma.workflow.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Auto move to WON',
        tenantId: 'tenant-1',
        createdBy: 'user-1',
      }),
    });
  });

  it('should throw if tenantId is missing', async () => {
    const input = {
      name: 'Auto',
      trigger: 'DEAL_CREATED' as const,
      action: 'MOVE_TO_STAGE' as const,
      actionData: {},
      enabled: true,
    };
    await expect(service.create(input, null)).rejects.toThrow('Tenant id is required');
  });
});
